// Three things the app does by itself, without anyone pressing anything — grouped in this one file because all
// three run off the same Vercel Cron (see vercel.json: once a day, about 8 AM Philippine time). Each is its own
// plan feature, switched on or off independently (see FEATS in the app), so a coop without one still gets the others.
//   GET                           -> the daily run: publishes any scheduled announcement that has come due, sends
//                                     today's reminders (once a day), and — on a Monday — the weekly arrears digest
//   POST { action: 'run' }        -> admin only: send today's reminders right now
//   POST { action: 'status' }     -> admin only: when reminders last ran and what was sent
//   POST { action: 'digestRun' }  -> admin only: send the arrears digest right now
//   POST { action: 'digestStatus' } -> admin only: the last digest sent
// Automatic reminders (license/feats/reminders). What it sends (each one only once, to members who have a sign-in):
//   loan   3 days before the due date, 1 day before, on the due date, the day after, then every 7 days while unpaid
//   OSF    once a week while a member is 2 or more weeks behind
//   plan   a voucher of the yearly plan that is not done: 7 days before its due date and 1 day before
// Each reminder goes into the member's notifications in the app and, if they turned phone notifications on, to their phone.
// Scheduled announcements (license/feats/scheduledAnnounce) — see scheduled/ann/<id> (written by the "Post
// announcement" dialog when the admin picks "Schedule for later"). Checked on every run of this file, not just
// once a day, so pressing "Send reminders now" also publishes anything already due. Because the automatic
// (Vercel Cron) run only happens once a day, a scheduled time is never jumped ahead of, but it can land a little
// late — it goes out at this job's next run on or after that time, not at the exact minute.
// Weekly arrears digest (license/feats/arrearsDigest) — one summary to the admin(s) every Monday morning of every
// member behind on a loan or on OSF, instead of each member's own banner. See meta/digest for the last one sent.
const { admin, caller, isAdmin, fail, read, explain, memberUid, sendPush } = require('./_lib');
const E = require('./_engine');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = (iso) => MON[+iso.slice(5, 7) - 1] + ' ' + (+iso.slice(8, 10)) + ', ' + iso.slice(0, 4);
const peso = (v) => '₱' + (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: Math.abs(v % 1) > 0.004 ? 2 : 0, maximumFractionDigits: 2 });
const days = (n) => n + ' day' + (n === 1 ? '' : 's');
const phToday = (now) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);      // the Philippines is UTC+8 all year
const OSF_WEEKS_BEHIND = 2;

/* Everything that deserves a reminder today. `key` names the reminder so it is never sent twice. Pure: easy to test. */
function due(c, today) {
  // every reminder is written twice: in English (kept in the app, which shows it in each member's own language) and in Taglish (for the phone when that is the coop's language)
  const out = [], add = (m, key, kind, title, body, tl) => out.push({ m, key, kind, title, body, tl: { title: tl[0], body: tl[1] } });
  c.loans.forEach((L) => {
    if (L.isPaid || !L.due || L.daysToDue == null || !c.byId[L.memberId]) return;
    const left = L.daysToDue, bal = 'Balance ' + peso(L.outstanding) + (L.penalty ? ' + penalty ' + peso(L.penalty) : '') + '.', balT = 'Balance ' + peso(L.outstanding) + (L.penalty ? ' + penalty na ' + peso(L.penalty) : '') + '.';
    if (left > 3) return;
    const on = 'Your loan ' + L.id + ' is due on ' + day(L.due) + '. ' + bal, onT = 'Due ang loan mong ' + L.id + ' sa ' + day(L.due) + '. ' + balT;
    if (left >= 2) add(L.memberId, 'loan:' + L.id + ':d3', 'loan', 'Loan due in ' + days(left), on, ['Due ang loan sa loob ng ' + left + ' araw', onT]);
    else if (left === 1) add(L.memberId, 'loan:' + L.id + ':d1', 'loan', 'Loan due tomorrow', on, ['Due bukas ang loan', onT]);
    else if (left === 0) add(L.memberId, 'loan:' + L.id + ':d0', 'loan', 'Loan due today', 'Your loan ' + L.id + ' is due today. ' + bal, ['Due ngayon ang loan', 'Due ngayon ang loan mong ' + L.id + '. ' + balT]);
    else add(L.memberId, 'loan:' + L.id + ':late' + Math.floor((-left - 1) / 7), 'loan', 'Loan overdue', 'Your loan ' + L.id + ' was due on ' + day(L.due) + ', ' + days(-left) + ' ago. ' + bal, ['Overdue na ang loan', 'Due ang loan mong ' + L.id + ' noong ' + day(L.due) + ', ' + (-left) + ' araw na ang nakalipas. ' + balT]);
  });
  const weeks = c.osfWeeks.filter((w) => w <= today), wk = weeks[weeks.length - 1];
  if (wk) c.members.forEach((M) => {
    if (M.osfBehind >= OSF_WEEKS_BEHIND) add(M.id, 'osf:' + wk, 'osf', 'OSF: ' + M.osfBehind + ' weeks to pay', peso(M.osfBehind * c.settings.osfAmount) + ' of OSF is due so far (' + M.osfBehind + ' weeks at ' + peso(c.settings.osfAmount) + ').',
      ['OSF: ' + M.osfBehind + ' linggo ang babayaran', peso(M.osfBehind * c.settings.osfAmount) + ' na OSF ang due sa ngayon (' + M.osfBehind + ' linggo, ' + peso(c.settings.osfAmount) + ' bawat isa).']);
  });
  c.members.forEach((M) => (M.vouchers || []).forEach((v) => {
    if (v.done || !v.due) return;
    const left = E.dayDiff(v.due, today); if (left < 0 || left > 7) return;
    const prog = v.target > 1 ? ' Done so far: ' + v.progress + ' of ' + v.target + '.' : '';
    // a required voucher says what not completing it means: no share of what it earns, nothing taken away
    const rule = v.req ? (v.kind === 'program' ? ' It is required: members who do not complete it earn nothing from this program.' : ' It is required.') : (v.ps > 0 ? ' ' + v.ps + '% of the profit from what you avail goes to you.' : '');
    add(M.id, 'plan:' + v.id + ':' + (left <= 1 ? 'd1' : 'd7'), 'plan', (v.req ? 'Required voucher' : 'Voucher') + (left === 0 ? ' due today' : left === 1 ? ' due tomorrow' : ' due in ' + days(left)), '“' + v.name + '” is due on ' + day(v.due) + '.' + prog + rule,
      ['Due ' + (left === 0 ? 'ngayon ' : left === 1 ? 'bukas ' : '') + 'ang ' + (v.req ? 'required na ' : '') + 'voucher' + (left > 1 ? ' sa loob ng ' + left + ' araw' : ''),
        'Due ang “' + v.name + '” sa ' + day(v.due) + '.' + (v.target > 1 ? ' Tapos na: ' + v.progress + ' sa ' + v.target + '.' : '') + (v.req ? (v.kind === 'program' ? ' Required ito: ang hindi makatapos ay walang kikitain mula sa programang ito.' : ' Required ito.') : (v.ps > 0 ? ' ' + v.ps + '% ng tubo mula sa kinuha mo ay mapupunta sa iyo.' : ''))]);
  }));
  return out;
}

async function run(force) {
  const { db, messaging } = admin(), now = Date.now(), today = phToday(now);
  const meta = (await read(db, 'meta/remind')) || {};
  if (!force && meta.day === today) return { ran: false, why: 'already ran today', day: today };
  // reminders are their own plan feature (see FEATS 'reminders' in the app) — a coop with no feats set at all
  // (devAllOn / an older license) is treated as having every feature, same as hasFeat() in the app.
  const feats = await read(db, 'license/feats');
  if (feats && feats.reminders !== true) return { ran: false, why: 'not part of this plan', day: today };
  const settings = (await read(db, 'settings')) || {};
  if (!force && settings.reminders === false) return { ran: false, why: 'switched off in Settings', day: today };
  const names = ['members', 'coll', 'loanTrans', 'expenses', 'programs', 'programTrans', 'plans', 'planDone', 'users', 'reminders'];
  const got = await Promise.all(names.map((k) => read(db, k))), data = { settings };
  names.forEach((k, i) => { data[k] = got[i] || {}; });
  const hasLogin = {};
  Object.keys(data.users).forEach((u) => { const x = data.users[u] || {}; if (x.role === 'viewer' && x.memberId) hasLogin[x.memberId] = true; });
  const c = E.compute(data, today), sentBefore = data.reminders;
  const list = due(c, today).filter((r) => hasLogin[r.m] && !(sentBefore[r.m] && sentBefore[r.m][r.key]));
  const up = {}, count = { loan: 0, osf: 0, plan: 0 };
  list.forEach((r) => {
    up['notifs/' + r.m + '/' + db.ref('notifs/' + r.m).push().key] = { t: now, title: r.title.slice(0, 120), body: r.body.slice(0, 300), link: 'account' };
    up['reminders/' + r.m + '/' + r.key] = now; count[r.kind]++;
  });
  // marks older than 400 days are no longer needed
  Object.keys(sentBefore).forEach((m) => Object.keys(sentBefore[m] || {}).forEach((k) => { if (now - Number(sentBefore[m][k]) > 400 * 86400000) up['reminders/' + m + '/' + k] = null; }));
  up['meta/remind'] = { day: today, t: now, sent: list.length, loan: count.loan, osf: count.osf, plan: count.plan };
  if (list.length) up['audit/' + db.ref('audit').push().key] = { t: now, u: 'system', n: 'Automatic reminders', a: 'reminders', k: 'other', s: 'sent ' + list.length + ' reminder' + (list.length === 1 ? '' : 's') + ' (loans ' + count.loan + ', OSF ' + count.osf + ', vouchers ' + count.plan + ')' };
  await db.ref('/').update(up);
  let pushed = 0;
  for (const r of list) {                       // phones: one at a time is plenty for a coop, and a failure here must not undo the reminders already saved
    const say = settings.lang === 'tl' ? r.tl : r;
    try { pushed += (await sendPush(db, messaging, [memberUid(r.m)], { title: say.title, body: say.body, link: 'account' })).sent; } catch (e) { console.error('push failed', e && e.message); }
  }
  return { ran: true, day: today, sent: list.length, loan: count.loan, osf: count.osf, plan: count.plan, pushed };
}

/* -------------------------------------------------------------- scheduled announcements */
function maxNum(ids, prefix) { const re = new RegExp('^' + prefix + '-(\\d+)'); let mx = 0; ids.forEach((id) => { const m = re.exec(id); if (m && +m[1] > mx) mx = +m[1]; }); return mx; }
// the same A-### numbering the app itself uses (allocIds('ann',...) client-side) — a transaction so two publishes in
// the same run (or one of these racing a client's own new post) can never land on the same number.
async function nextAnnId(db, floor) {
  const r = await db.ref('counters/ann').transaction((cur) => Math.max(Number(cur) || 0, floor) + 1);
  return 'A-' + String(r.snapshot.val()).padStart(3, '0');
}
/* Publishes whatever in scheduled/ann has come due. Checked on every call to this file (not just the once-a-day
   cron), so "Send reminders now" also publishes anything already waiting. Returns how many went out. */
async function publishScheduled(now) {
  const { db, messaging } = admin();
  const feats = await read(db, 'license/feats');
  if (feats && feats.scheduledAnnounce !== true) return { published: 0 };     // not part of this plan: leave it queued, same fallback as hasFeat() in the app
  const sched = (await read(db, 'scheduled/ann')) || {};
  const dueKeys = Object.keys(sched).filter((k) => sched[k] && Number(sched[k].publishAt) <= now).sort((a, b) => Number(sched[a].publishAt) - Number(sched[b].publishAt));
  if (!dueKeys.length) return { published: 0 };
  const anns = (await read(db, 'announcements')) || {};
  let order = Object.keys(anns).reduce((mx, k) => Math.max(mx, Number((anns[k] || {}).order) || 0), 0);
  let floor = maxNum(Object.keys(anns), 'A');
  const users = (await read(db, 'users')) || {};
  const memberUids = Object.keys(users).filter((u) => users[u] && users[u].role === 'viewer' && !users[u].mustChange);
  let published = 0;
  for (const k of dueKeys) {
    const a = sched[k];
    const id = await nextAnnId(db, floor); floor = +id.slice(2); order += 1;
    const rec = { text: a.text, order, pinned: !!a.pinned, updatedAt: now };
    if (a.title) rec.title = a.title; if (a.kind) rec.kind = a.kind; if (a.due) rec.due = a.due;
    const body = String(a.text || '').replace(/\*\*/g, '').slice(0, 200);
    const up = {};
    up['announcements/' + id] = rec; up['scheduled/ann/' + k] = null;
    up['notifs/all/' + db.ref('notifs/all').push().key] = { t: now, title: 'New announcement', body, link: 'dashboard' };
    up['audit/' + db.ref('audit').push().key] = { t: now, u: 'system', n: 'Scheduled announcement', a: 'schedule-announcement', k: 'add', s: 'posted a scheduled announcement: “' + String(a.text || '').slice(0, 80) + (String(a.text || '').length > 80 ? '…' : '') + '”' };
    await db.ref('/').update(up);
    published++;
    if (memberUids.length) { try { await sendPush(db, messaging, memberUids, { title: 'New announcement', body, link: 'dashboard' }); } catch (e) { console.error('push failed', e && e.message); } }
  }
  return { published };
}

/* -------------------------------------------------------------- weekly arrears digest */
// Who is actually behind right now: a loan already past its due date (not merely coming due), or 2+ weeks behind on
// OSF — the same threshold the per-member OSF reminder uses above. One entry per member, loan balance and OSF combined.
function arrears(c) {
  const byMember = {};
  const get = (M) => byMember[M.id] || (byMember[M.id] = { id: M.id, name: M.name, loan: 0, osfWeeks: 0 });
  c.loans.forEach((L) => {
    if (L.isPaid || L.daysToDue == null || L.daysToDue >= 0 || !c.byId[L.memberId]) return;
    get(c.byId[L.memberId]).loan += L.outstanding + (L.penalty || 0);
  });
  c.members.forEach((M) => { if (M.osfBehind >= OSF_WEEKS_BEHIND) get(M).osfWeeks = M.osfBehind; });
  return Object.keys(byMember).map((k) => byMember[k]).sort((a, b) => b.loan - a.loan || b.osfWeeks - a.osfWeeks);
}
async function runDigest(force) {
  const { db, messaging } = admin(), now = Date.now(), today = phToday(now);
  const dow = new Date(today + 'T00:00:00Z').getUTCDay();                    // 0=Sun..6=Sat, by the Philippine calendar date
  const meta = (await read(db, 'meta/digest')) || {};
  if (!force && (dow !== 1 || meta.day === today)) return { ran: false, why: dow !== 1 ? 'not Monday' : 'already sent this week', day: today };
  const feats = await read(db, 'license/feats');
  if (feats && feats.arrearsDigest !== true) return { ran: false, why: 'not part of this plan', day: today };
  const settings = (await read(db, 'settings')) || {};
  if (!force && settings.arrearsDigest === false) return { ran: false, why: 'switched off in Settings', day: today };
  const names = ['members', 'coll', 'loanTrans', 'expenses', 'programs', 'programTrans', 'plans', 'planDone', 'users'];
  const got = await Promise.all(names.map((k) => read(db, k))), data = { settings };
  names.forEach((k, i) => { data[k] = got[i] || {}; });
  const c = E.compute(data, today), list = arrears(c), total = Math.round(list.reduce((a, x) => a + x.loan, 0) * 100) / 100;
  const up = {};
  up['meta/digest'] = { day: today, t: now, count: list.length, total, list: list.slice(0, 20).map((x) => ({ name: x.name, loan: Math.round(x.loan * 100) / 100, osfWeeks: x.osfWeeks })) };
  if (list.length) up['audit/' + db.ref('audit').push().key] = { t: now, u: 'system', n: 'Weekly arrears digest', a: 'arrears-digest', k: 'other', s: 'weekly digest: ' + list.length + ' member' + (list.length === 1 ? '' : 's') + ' behind, ' + peso(total) + ' total' };
  await db.ref('/').update(up);
  let pushed = 0;
  if (list.length) {
    const adminUids = Object.keys(data.users).filter((u) => data.users[u] && data.users[u].role === 'admin');
    if (adminUids.length) {
      const top = list.slice(0, 5).map((x) => x.name).join(', ');
      try { pushed = (await sendPush(db, messaging, adminUids, { title: list.length + ' member' + (list.length === 1 ? '' : 's') + ' behind this week', body: top + (list.length > 5 ? ', and ' + (list.length - 5) + ' more' : '') + '. ' + peso(total) + ' total.', link: 'automation' })).sent;
      } catch (e) { console.error('push failed', e && e.message); }
    }
  }
  return { ran: true, day: today, count: list.length, total, pushed };
}

/* -------------------------------------------------------------- fleet beat (version 9.1) */
// Once a day, tell the developer's Control Plane how this coop is doing — counts only, never member data.
// The address and key come from meta/fleet (mirrored there by the admin's app from the page config).
// Any failure is swallowed: the reminders above must never depend on the Control Plane being up.
async function fleetBeat(db) {
  const fl = await read(db, 'meta/fleet');
  if (!fl || !fl.url || !fl.key || !/^https:\/\//.test(String(fl.url))) return { sent: false };
  const members = Object.keys((await read(db, 'members')) || {}).length;
  const presence = (await read(db, 'presence')) || {}, cut = Date.now() - 10 * 60 * 1000;
  const online = Object.keys(presence).filter((k) => presence[k] && Number(presence[k].t) > cut).length;
  const license = (await read(db, 'license')) || {};
  const saasCfg = (await read(db, 'saas/cfg')) || {};
  // Storage estimate: the whole database as JSON, in bytes. The admin SDK can
  // read the root; a coop's book is small (a few MB at most), so this is safe.
  // It is an ESTIMATE of the 1 GB free limit, labeled as such in the panel.
  let dbBytes = 0;
  try { dbBytes = Buffer.byteLength(JSON.stringify((await read(db, '/')) || {}), 'utf8'); } catch (e) { dbBytes = 0; }
  // The Firebase project id, read from the database URL this server is wired to.
  const m = String(process.env.FIREBASE_DATABASE_URL || '').match(/^https:\/\/([^./]+)\./);
  const projectId = m ? m[1].replace(/-default-rtdb$/, '') : '';
  const payload = {
    name: String(((await read(db, 'settings')) || {}).coopName || '').slice(0, 80), version: '9.2.0',
    plan: String(license.plan || '').slice(0, 40),
    locked: license.lock === true || (typeof license.until === 'number' && license.until < Date.now()),
    members, online, peak: online,
    project_id: projectId, db_bytes: dbBytes, src: 'server',
    until: Number(license.until) || 0,
    price: (function () { const t = (((saasCfg || {}).tiers) || {})[license.pid]; const p = t && Number(t.price); return p > 0 ? String(p) : ''; })()
  };
  const r = await fetch(fl.url, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json', apikey: String(fl.anon || '') },
      String(fl.anon || '').startsWith('eyJ') ? { Authorization: 'Bearer ' + String(fl.anon) } : {}),
    body: JSON.stringify({ p_id: String(fl.id || ''), p_key: String(fl.key), p_payload: payload })
  });
  return { sent: r.ok };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      // Vercel Cron calls this address. If CRON_SECRET is set in Vercel, only a call that carries it is accepted.
      const secret = process.env.CRON_SECRET;
      if (secret && String(req.headers.authorization || '') !== 'Bearer ' + secret) throw fail(401, 'Not allowed.');
      let wiped = { wiped: false }; try { wiped = await require('./trial').auto(Date.now()); } catch (e) { console.error('trial check failed', e && e.message); }      // a trial that ended unpaid deletes what was tried
      if (wiped.wiped) return res.status(200).json({ ran: false, trial: 'ended' });
      let sched = { published: 0 }; try { sched = await publishScheduled(Date.now()); } catch (e) { console.error('publishing scheduled announcements failed', e && e.message); }
      const r = await run(false);
      let digest = { ran: false }; try { digest = await runDigest(false); } catch (e) { console.error('arrears digest failed', e && e.message); }
      try { await fleetBeat(admin().db); } catch (e) { console.error('fleet beat failed', e && e.message); }
      return res.status(200).json(secret ? Object.assign({}, r, { scheduled: sched.published, digest: digest.ran }) : { ran: r.ran });             // without the secret anyone could call this, so the reply says nothing about the coop
    }
    if (req.method !== 'POST') throw fail(405, 'Use GET or POST.');
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
    if (!body || typeof body !== 'object') throw fail(400, 'Send a JSON body.');
    const me = await caller(req);
    if (!isAdmin(me)) throw fail(403, 'Only admins can do this.');
    if (body.action === 'status') return res.status(200).json({ last: (await read(admin().db, 'meta/remind')) || null });
    if (body.action === 'run') {
      try { await publishScheduled(Date.now()); } catch (e) { console.error('publishing scheduled announcements failed', e && e.message); }
      const rr = await run(true);
      // v9.1.2: "Send reminders now" also sends a fresh fleet report (with the
      // storage measurement), so the developer need not wait for tomorrow's cron.
      try { await fleetBeat(admin().db); } catch (e) { console.error('fleet beat failed', e && e.message); }
      return res.status(200).json(rr);
    }
    if (body.action === 'fleetBeat') return res.status(200).json(await fleetBeat(admin().db));
    if (body.action === 'digestStatus') return res.status(200).json({ last: (await read(admin().db, 'meta/digest')) || null });
    if (body.action === 'digestRun') return res.status(200).json(await runDigest(true));
    throw fail(400, 'Unknown action.');
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(e);
    res.status(status).json({ error: e.status ? e.message : explain(e, req.gwAdmin === true) });
  }
};
module.exports.due = due;
module.exports.phToday = phToday;
module.exports.arrears = arrears;
module.exports.fleetBeat = fleetBeat;
