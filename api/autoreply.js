// Automatic replies to a member's own chat message, called right after they send one (see sendMsg() in the app).
// Two layers, tried in order, so the AI is only reached for what neither of these can answer:
//   1. Keyword — a handful of simple words (a greeting, "thank you", "bye", the coop's own name), wording the
//      admin can customize and switch off on its own (settings/keywordReplies). No AI, never wrong, free. Its own
//      plan feature (FEATS 'keywordReply', under the Automation group in the Developer console).
//   2. AI (api/ai.js's autoReply(), its own plan feature 'aiReply' on top of the Ultra assistant tier, plus
//      settings/autoreplyAi) — for a genuine question that isn't a simple keyword. Grounded only in this one
//      member's own record; silent to the member on any problem.
// A loan/voucher/payment request is never auto-replied to here — those need a person. Fails closed: any problem
// here is swallowed by the caller (the member's own screen never shows it), and nothing is ever sent twice for
// the same message (threads/<id>/<key>/replied marks it tried, whether or not a reply was actually sent).
const { admin, caller, read, fail, endpoint, memberUid, sendPush } = require('./_lib');
const { autoReply: aiAutoReply } = require('./ai');

const CATS = ['bye', 'thanks', 'greeting', 'coopName'];               // checked in this order: most specific first
const DEFAULT_TPL = {
  greeting: { en: 'Hello, {name}! How can we help you today?', tl: 'Kumusta, {name}! Paano namin kayo matutulungan ngayon?' },
  thanks: { en: 'You’re welcome, {name}! Let us know if you need anything else.', tl: 'Walang anuman, {name}! Sabihin lang kung may kailangan pa kayo.' },
  bye: { en: 'Take care, {name}! Message us again anytime.', tl: 'Ingat, {name}! Mag-message lang ulit anumang oras.' },
  coopName: { en: 'Yes, this is {coop}. How can we help you today?', tl: 'Opo, ito po ang {coop}. Paano namin kayo matutulungan ngayon?' }
};
// deliberately narrow: a false match only sends an extra friendly line, never a wrong fact, so these stay simple
const RE = {
  bye: /\b(bye+|goodbye|paalam|babay|see\s*you(\s*(na|po))?|take\s*care)\b/i,
  thanks: /\b(thanks?|thank\s*you|salamat|maraming\s*salamat|tnx|tysm)\b/i,
  greeting: /\b(hello+|hi+|hey+|yo+|magandang\s+(umaga|hapon|gabi|araw)|kumusta|musta|good\s*(morning|afternoon|evening|day))\b/i
};
function fill(tpl, vars) { return String(tpl).replace(/\{(\w+)\}/g, (m, k) => (k in vars && vars[k] != null ? String(vars[k]) : m)); }
function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function matchCategory(text, coopName) {
  for (const cat of CATS) {
    if (cat === 'coopName') continue;                  // checked last, below, since it needs the coop's own name
    if (RE[cat].test(text)) return cat;
  }
  const name = String(coopName || '').trim();
  if (name.length >= 3 && new RegExp('\\b' + escRe(name) + '\\b', 'i').test(text)) return 'coopName';
  return '';
}

// Philippine day (UTC+8 all year), so "once a day" matches the calendar day the member is actually in, same as remind.js.
const phDay = (now) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);

async function keywordReply(db, mid, text, settings, member) {
  const cat = matchCategory(text, settings.coopName);
  if (!cat) return null;
  const cfg = (settings.keywordReplies && settings.keywordReplies[cat]) || {};
  if (cfg.on === false) return null;                   // on by default; the admin can switch any one of these off
  const dedupPath = 'autoreplies/' + mid + '/' + phDay(Date.now()) + '/' + cat;
  if (await read(db, dedupPath)) return null;           // already sent this category to this member today
  const d = DEFAULT_TPL[cat], vars = { name: (member && member.name) || mid, coop: settings.coopName || 'the coop' };
  const text_en = fill(cfg.en || d.en, vars), text_tl = fill(cfg.tl || d.tl, vars);
  return { dedupPath, cat, text: settings.lang === 'tl' ? text_tl : text_en };
}

module.exports = endpoint(async (body, req) => {
  const me = await caller(req), p = me.profile;
  if (p.role !== 'viewer' || !p.memberId) throw fail(403, 'This is for member sign-ins only.');
  const mid = p.memberId, key = String(body.msgKey || '');
  if (!/^[\w-]{1,40}$/.test(key)) throw fail(400, 'Which message?');
  const { db, messaging } = admin();
  const [msg, settings, member, license] = await Promise.all([read(db, 'threads/' + mid + '/' + key), read(db, 'settings'), read(db, 'members/' + mid), read(db, 'license')]);
  // only a plain chat message, from this member, not already answered, is ever auto-replied to
  if (!msg || msg.from !== 'member' || msg.kind !== 'msg' || msg.replied) return { replied: false };
  if (!member) return { replied: false };
  const feats = license && license.feats;                    // same "missing = everything on" fallback as the client's hasFeat()
  const canKeyword = !feats || feats.keywordReply === true;

  const kw = canKeyword ? await keywordReply(db, mid, msg.text, settings || {}, member) : null;
  if (kw) {
    const now = Date.now(), rKey = db.ref('threads/' + mid).push().key, up = {};
    up['threads/' + mid + '/' + key + '/replied'] = true;
    up['threads/' + mid + '/' + rKey] = { t: now, u: 'auto', n: (settings && settings.coopName) || 'Coop', from: 'admin', kind: 'msg', text: kw.text, auto: 'keyword' };
    up['threadSeen/' + mid] = now; up[kw.dedupPath] = now;
    await db.ref('/').update(up);
    try { await sendPush(db, messaging, [memberUid(mid)], { title: 'Reply from the coop', body: kw.text, link: 'messages' }); } catch (e) { console.error('autoreply push failed', e && e.message); }
    return { replied: true, by: 'keyword', cat: kw.cat };
  }
  // nothing simple matched: try the AI layer. It marks the message "replied" itself, but only once it actually
  // answers — so if it declines (or fails, or isn't switched on), that is done here instead, as the final word.
  try {
    const r = await aiAutoReply(me, body);
    if (r && r.replied) return r;
  } catch (e) { console.error('ai autoreply failed', e && e.message); }
  try { await db.ref('threads/' + mid + '/' + key + '/replied').set(true); } catch (e) { console.error('could not mark message replied', e && e.message); }
  return { replied: false };
});
module.exports.matchCategory = matchCategory;
module.exports.phDay = phDay;
