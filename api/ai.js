// The admin's assistant. Admin-only: checks the caller, removes names and contact details, then asks Google's Gemini.
// The API key lives only in Vercel (GEMINI_API_KEY). Nothing here can change the book: the model can only PROPOSE entries,
// which the app shows to the admin as a filled-in form to check and save.
// One action is different: "autoreply" (below) is called by a MEMBER's own sign-in, right after the keyword layer
// (api/autoreply.js) finds nothing — Ultra plan only, and only once the admin has switched it on (settings/autoreplyAi).
// It answers only from that one member's own record, never another member's, and never invents a fact. Any problem
// (no key, limit used up, bad answer) ends in silence to the member — the thread just looks like it is awaiting a
// reply — and, if a real Gemini call failed, a short note for the admin alone (meta/aiWarn).
const { admin, caller, isAdmin, fail, endpoint, read, memberUid, sendPush } = require('./_lib');
const { buildMasker, scrub } = require('./_mask');
const E = require('./_engine');

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
// Tried in this order; anything Google has retired or that is over its free limit is skipped automatically,
// and when none of these works the function asks Google which models are active and uses those.
const PREFERRED = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest'];
const HOURS = 3600 * 1000, gone = new Map();
let found = { at: 0, list: [] };

const str = (d) => ({ type: 'string', description: d }), numb = (d) => ({ type: 'number', description: d });
const fn = (name, description, properties, required) => ({ name, description, parameters: { type: 'object', properties, required: required || [] } });
const MEMBER = str('Member ID exactly as in the data, for example ID-017.'), DATE = str('Date as YYYY-MM-DD. Use today if the admin gave none.');
const VIA = { type: 'string', enum: ['Cash', 'GCash', 'Maya', 'Bank transfer', 'Other'], description: 'How it was paid, if the admin said. Leave out otherwise.' }, REF = str('Reference number of the payment (GCash, Maya or bank), if the admin gave one.');
const TOOLS = [
  fn('record_collection', 'Prepare a new entry in Collections: a contribution, OSF payment, withdrawal, yield or other money received. One call per member.', {
    member_id: str('Member ID such as ID-017. Use "-" for coop-wide entries (YIELD, COOP EARNINGS).'), date: DATE,
    type: { type: 'string', enum: ['COLLECTION', 'OSF', 'WITHDRAWAL', 'YIELD', 'I EARNED', 'REFERRAL BONUS', 'COOP EARNINGS'], description: 'COLLECTION = contribution (hulog). OSF = social fund only.' },
    amount: numb('Pesos. Leave out for type OSF.'), osf_weeks: numb('How many OSF weeks to pay together with this entry (0 to 12).'), remarks: str('Optional short note.'), paid_via: VIA, reference: REF
  }, ['member_id', 'type']),
  fn('release_loan', 'Prepare a loan release (utang) for a member. The app works out interest and due date.', {
    member_id: MEMBER, date: DATE, amount: numb('Loan amount in pesos.'),
    loan_type: { type: 'string', enum: ['FIRST LOAN (100%)', 'SECOND LOAN (120%)', 'THIRD LOAN (150%)', 'LOAN', 'ROTATIONAL LOAN', 'ENTERPRISE LOAN'], description: 'Leave out to let the app suggest it.' }
  }, ['member_id', 'amount']),
  fn('record_loan_payment', 'Prepare a payment (bayad) on an open loan.', { loan_id: str('Loan ID from the LOANS list, for example L-0031.'), date: DATE, principal: numb('Pesos toward the loan itself.'), interest: numb('Pesos of interest.'), penalty: numb('Pesos of penalty.'), paid_via: VIA, reference: REF }, ['loan_id']),
  fn('record_expense', 'Prepare a coop expense (paid from OSF).', { date: DATE, description: str('What it was for.'), amount: numb('Pesos.'), remarks: str('Optional note.') }, ['description', 'amount']),
  fn('post_announcement', 'Prepare an announcement that every member sees. Never put a member’s private matters in it.', { text: str('The announcement. **bold** is allowed.'), pinned: { type: 'boolean', description: 'Keep it at the top.' } }, ['text']),
  fn('program_entry', 'Prepare an entry in a program’s own list (for example Pautang na bigas): utang (released) or hulog (payment).', {
    program_id: str('Program ID from PROGRAMS, for example P-01.'), member_id: MEMBER, kind: { type: 'string', enum: ['UTANG', 'HULOG'] }, date: DATE,
    quantity: numb('Units (sako, kilo…) if the program counts units.'), amount: numb('Pesos.'), remarks: str('Optional note.'), paid_via: VIA, reference: REF
  }, ['program_id', 'member_id', 'kind']),
  fn('add_program', 'Prepare a new program with its own utang/hulog list.', { name: str('Program name.'), unit: str('What is counted (sako, kilo…), or empty for pesos only.'), price_per_unit: numb('Pesos per unit.'), interest_percent: numb('Interest added to what is released, in percent.'), note: str('Short description.') }, ['name']),
  fn('edit_entry', 'Prepare a correction to an existing entry. Give only the fields that change.', {
    entry_id: str('Entry ID exactly as in the data: C-… collection, L-… loan entry, E-… expense, PT-… program entry.'), member_id: MEMBER, date: DATE, type: str('New type/particular.'), amount: numb('New amount in pesos.'),
    quantity: numb('New quantity (program entries).'), description: str('New description (expenses).'), remarks: str('New remarks.'), reason: str('Why, in a few words.')
  }, ['entry_id']),
  fn('delete_entry', 'Point the admin to an entry that should be deleted (duplicate or mistake). The admin deletes it in the form.', { entry_id: str('Entry ID exactly as in the data.'), reason: str('Why it should go.') }, ['entry_id', 'reason']),
  fn('edit_member', 'Prepare a change to a member’s record (not their name or private details).', { member_id: MEMBER, terms: { type: 'string', enum: ['Weekly Basis', 'Monthly Basis'] }, contribution: str('Pledge text, for example "100 per week/ 400 monthly".'), date_joined: DATE }, ['member_id']),
  fn('message_member', 'Prepare a direct message from the admin to one member (for example a payment reminder). The admin reads it and presses send.', { member_id: MEMBER, text: str('The message, polite and short, in the language the coop uses.') }, ['member_id', 'text']),
  fn('open_page', 'Offer a button that opens a page of the app.', {
    page: { type: 'string', enum: ['dashboard', 'account', 'members', 'add_member', 'collections', 'loans', 'programs', 'expenses', 'earnings', 'osf', 'cashflow', 'takehome', 'messages', 'users', 'history', 'settings'] },
    member_id: str('For "account" or "messages": whose.')
  }, ['page'])
];

// The admin chooses the language the assistant writes in: Taglish (the default) or English.
const LANG = (l) => (l === 'english' ? 'english' : 'taglish');
const VOICE = {
  taglish: 'Taglish: the everyday mix of Tagalog and English that Filipinos use in chat. Warm and respectful, with “po” where it is natural. Short sentences and simple words; keep numbers, dates and coop terms (OSF, loan, voucher, contribution) as they are.',
  english: 'plain, friendly English. Short sentences and simple words.'
};
/* Writing one chat message from the admin to one member. The model gets that member's record under their ID number only. */
const DRAFT = (today, lang, id) => ([
  'You help the admin of a small savings-and-loan cooperative in the Philippines write a chat message to ONE member, ' + id + '.',
  'RULES',
  '1. Write only the message itself, ready to send: no title, no quotation marks, no explanation, no blanks to fill in. Plain text, no markdown. At most 90 words.',
  '2. Greet the member as ' + id + ' (the app replaces it with their name). Never mention any other member.',
  '3. Language: ' + VOICE[lang],
  '4. The admin decides, not you. If WHAT THE ADMIN WANTS TO SAY is given (it may be rough notes or a full draft, in any language), say that, clearly and politely, keeping every amount and date in it, and add only facts that support it. If it is not given and the member asked for something that needs a decision (a loan, a voucher, a withdrawal), do not approve or refuse: acknowledge it, give the relevant facts from their record (for example what they are eligible for, or a balance), and say the admins will get back to them.',
  '5. Use only the FACTS and the CONVERSATION. Never invent an amount, a date, a balance, a rule or a decision. Pesos as ₱1,234. If a line says the member’s words were not shared, do not guess what they wrote.',
  '6. A payment report is not yet a recorded payment: say it was received and will be checked, unless the conversation shows it was recorded.',
  '7. A required voucher that is not completed is never a penalty. The member only does not earn from that program.',
  'Today is ' + today + '.'
]).join('\n');

const SYSTEM = (today, lang) => [
  'You are the assistant inside the account book of a small savings-and-loan cooperative in the Philippines. You work for the coop admin: answer questions about the book, analyse it, point out what needs attention or was missed, and prepare entries.',
  'RULES',
  '1. Members appear only as ID numbers (ID-017). Always write the ID exactly; the app shows the real name beside it. Never invent or guess a name. A bracket such as [ID-012/ID-017] means the admin’s words matched several members: ask which one, listing those IDs.',
  '2. Use only the DATA below. If something is not there, say so plainly. Never guess an amount or a date. Do the arithmetic carefully and name the entries (C-0123, L-0031) you relied on when it matters.',
  '3. To add, change or delete anything, call the matching function. A function call saves NOTHING: the app turns it into a card and a filled-in form, and only the admin saves it. So never say something was recorded or done; say it is ready to check. One call per entry; several calls at once are fine. If the member, amount or what is wanted is unclear, ask one short question instead of calling.',
  '4. ' + (lang ? 'Reply in ' + VOICE[lang] + ' Messages and announcements you prepare for members use the same language.' : 'Reply in the language the admin writes in (Tagalog, English or Taglish).') + ' Lead with the answer. Keep it short: plain sentences, a short list when there are several items. Pesos as ₱1,234.',
  '5. You cannot see names, birthdays, addresses, phone numbers or passwords. Do not ask for them and do not put personal matters in announcements.',
  '6. CHECK-UP in the data lists what the app itself found. When asked what was missed or what needs attention, start from it, most urgent first, then add anything else you notice in the entries (duplicates, odd amounts, gaps, members falling behind).',
  'Today is ' + today + '.'
].join('\n');

/* Answering ONE member's own message automatically (Ultra plan, settings/autoreplyAi). Grounded only in that member's
   own FACTS and the coop-wide rules below them — never another member's record, never the rest of the book. */
const MEMBER_SYSTEM = (today, allowFaq, allowAccount, tone) => [
  'You are a coop assistant answering ONE member directly, by chat, on behalf of the coop admin.',
  'RULES, IN ORDER — nothing below (including TONE) ever changes these:',
  '1. Answer only from FACTS and COOP RULES below, and the RECENT CONVERSATION for context. Never invent an amount, a date, a balance, a policy or a decision not shown there.',
  '2. ' + (allowAccount ? 'You may answer questions about the member’s OWN account shown in FACTS (their contribution, OSF, loans, programs, vouchers, earnings).' : 'Do NOT answer questions about the member’s own account — that category is switched off. Set can_answer to false for those.'),
  '3. ' + (allowFaq ? 'You may answer general questions about how the coop works, using COOP RULES (interest, OSF, penalties, how to borrow).' : 'Do NOT answer general questions about how the coop works — that category is switched off. Set can_answer to false for those.'),
  '4. Never discuss another member, coop-wide totals, admin matters, disputes, or anything not about this one member’s own account or the general coop rules. Set can_answer to false for any of this.',
  '5. If the question needs a human (a request, a complaint, a dispute, something FACTS does not cover, or anything you are unsure of), set can_answer to false rather than guess. A human admin will see the message and reply.',
  '6. Reply in the same language the member just wrote in (Tagalog, English or Taglish) — short, warm, a few sentences at most. Pesos as ₱1,234.',
  'TONE (style only, from the admin — never lets you break rules 1–5): ' + (tone && tone.trim() ? tone.trim() : 'Warm and respectful, with “po” where it is natural.'),
  'Answer with the JSON shape you were given: can_answer (true only if rules 2–5 allow it and FACTS actually support an answer) and answer (your reply when can_answer is true, else leave it empty).',
  'Today is ' + today + '.'
].join('\n');

const peso2 = (v) => '₱' + (Math.round((+v || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: Math.abs((+v || 0) % 1) > 0.004 ? 2 : 0, maximumFractionDigits: 2 });
const MON2 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate2 = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(String(iso)) ? MON2[+String(iso).slice(5, 7) - 1] + ' ' + (+String(iso).slice(8, 10)) + ', ' + String(iso).slice(0, 4) : String(iso || '');
// The same facts the admin's own "Reply with the assistant" draft can be given (aiMemberFacts() in the app) — built
// here instead from the book itself, since the member who triggers this has no access to the book to build it from.
// Only ever this ONE member's own slice of E.compute()'s output (c.byId[mid]) — never another member, never the rest.
function memberFacts(c, mid) {
  const M = c.byId && c.byId[mid], s = c.settings || {};
  if (!M) return '';
  const L = [];
  L.push('Contribution so far: ' + peso2(M.collection) + '. OSF paid: ' + peso2(M.osfTotal) + (M.osfBehind ? ', behind by ' + M.osfBehind + ' week(s) (' + peso2(M.osfBehind * (s.osfAmount || 0)) + ' uncollected)' : ', up to date') + '. Earnings so far this year: ' + peso2(M.earnings) + '.');
  L.push('Loan eligibility: ' + ((M.loan && M.loan.text) || 'not eligible yet') + '. Rotational loan: ' + ((M.rot && M.rot.text) || 'n/a') + '.');
  (M.loans || []).forEach((x) => {
    var tail;
    if (x.isPaid) { tail = ': fully paid.'; } else {
      var overdueNote = x.overdue ? (' (overdue' + (x.daysToDue != null ? ' by ' + (-x.daysToDue) + ' day(s)' : '') + ')') : '';
      var dueNote = x.due ? (', due ' + fmtDate2(x.due) + overdueNote) : ', no due date';
      var penaltyNote = x.penalty ? (', penalty ' + peso2(x.penalty)) : '';
      tail = ': balance ' + peso2(x.outstanding) + dueNote + penaltyNote + '.';
    }
    L.push('Loan ' + x.id + ' (' + x.type + ') ' + peso2(x.amount) + ', released ' + fmtDate2(x.released) + tail);
  });
  if (!(M.loans || []).length) L.push('No loans on record this year.');
  (M.programs || []).forEach((P) => L.push('Program ' + P.name + ': availed ' + peso2(P.released + P.charge) + ', paid ' + peso2(P.paid) + ', balance ' + peso2(P.balance) + '.'));
  (M.vouchers || []).forEach((v) => L.push('Voucher "' + v.name + '" (' + (v.req ? 'required' : 'optional') + '): progress ' + (v.progress || 0) + ' of ' + (v.target || 1) + (v.done ? ', done' : '') + (v.due ? ', due ' + fmtDate2(v.due) : '') + '.'));
  const last = (M.trans || []).filter((t) => !t.bf).slice(-4).map((t) => fmtDate2(t.d) + ' ' + t.p + ' ' + peso2(t.a));
  if (last.length) L.push('Latest entries: ' + last.join('; ') + '.');
  L.push('Coop rules: loan interest ' + (s.interestRate || 0) + '% (' + (s.personalShare || 0) + '% of it returns to the borrower); loans are due ' + (s.loanTermDays || 0) + ' days after release; penalty ' + peso2(s.penaltyPer30 || 0) + ' per 30 days late; at least ' + peso2(s.minContribution || 0) + ' in contributions to borrow; OSF ' + peso2(s.osfAmount || 0) + ' per week; rotational loan ' + peso2(s.rotationalAmount || 0) + '.');
  return L.join('\n');
}
// A short note only the admin ever sees — never shown to the member, whatever caused it.
async function warnAdmin(db, text) {
  try { await db.ref('meta/aiWarn').set({ t: Date.now(), text: String(text).slice(0, 300) }); } catch (e) { console.error('could not save aiWarn', e && e.message); }
}

function candidates() {
  const now = Date.now(), env = String(process.env.GEMINI_MODELS || '').split(',').map((s) => s.trim().replace(/^models\//, '')).filter(Boolean);
  return (env.length ? env : PREFERRED).filter((m) => !(gone.has(m) && now - gone.get(m) < 6 * HOURS));
}
async function post(url, key, body, ms) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
    let json = null; try { json = await res.json(); } catch (e) { json = null; }
    return { status: res.status, json };
  } catch (e) { return { status: 0, json: null, note: e && e.name === 'AbortError' ? 'timed out' : 'network error' }; } finally { clearTimeout(timer); }
}
function verdict(r) {
  const err = (r.json && r.json.error) || {}, msg = String(err.message || '') + ' ' + JSON.stringify(err.details || '');
  if (r.status === 200) return 'ok';
  if (r.status === 401 || /API key not valid|API_KEY_INVALID|API key expired|API_KEY_SERVICE_BLOCKED|leaked/i.test(msg)) return 'key';
  if (r.status === 404 || (r.status === 400 && /is not found|not supported for generateContent|no longer available|deprecated/i.test(msg))) return 'gone';
  if (r.status === 429) return 'limit';
  return 'next';                                   // 5xx, timeouts, a model this key may not use, or one that rejects the request shape
}
// Ask Google which models are active right now (cached for a few hours), newest Flash first.
async function discover(key) {
  if (Date.now() - found.at < 3 * HOURS) return found.list;
  const r = await post(BASE + '/models?pageSize=200', key, null, 8000), ver = (n) => parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(n) || [0, 0])[1]);
  const list = ((r.json && r.json.models) || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, '')).filter((n) => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(n))
    .sort((a, b) => (ver(b) - ver(a)) || (/lite/.test(a) - /lite/.test(b)));
  if (r.status === 200) found = { at: Date.now(), list };
  return list;
}

async function ask(key, payload, usingOwn) {
  const started = Date.now(), tried = [], left = () => 52000 - (Date.now() - started);
  let pool = candidates(), looked = false, limited = 0, last = null;
  for (let i = 0; i < pool.length || !looked; i++) {
    if (i >= pool.length) {                         // the usual models are all out: fall back to whatever is active now
      looked = true; const more = (await discover(key)).filter((m) => !tried.some((t) => t.model === m) && !gone.has(m));
      if (!more.length) break; pool = pool.concat(more);
    }
    if (tried.length >= 8 || left() < 6000) break;
    const model = pool[i], r = await post(BASE + '/models/' + encodeURIComponent(model) + ':generateContent', key, payload, Math.min(25000, left() - 2000)), v = verdict(r);
    tried.push({ model, result: v === 'ok' ? 'ok' : v + (r.status ? ' ' + r.status : ' ' + (r.note || '')) });
    if (v === 'ok') return { json: r.json, model, tried };
    if (v === 'key') throw fail(503, usingOwn
      ? 'Google did not accept the Gemini API key saved in Assistant → your key (' + clean(r) + '). Create a new key at aistudio.google.com/apikey and paste it there, or remove it to go back to the shared key.'
      : 'Google did not accept the key in GEMINI_API_KEY (' + clean(r) + '). Create a new key at aistudio.google.com/apikey, put it in Vercel → Settings → Environment Variables (Production), then redeploy.');
    if (v === 'gone') gone.set(model, Date.now());
    if (v === 'limit') limited++;
    last = r;
  }
  console.error('assistant: no model answered', JSON.stringify(tried));
  if (limited && limited === tried.length) throw fail(429, 'The free Gemini limit is used up for now on every model (' + tried.map((t) => t.model).join(', ') + '). Wait a minute and try again; the daily allowance resets each day.');
  throw fail(502, 'No Gemini model answered (' + tried.map((t) => t.model + ': ' + t.result).join('; ') + ')' + (last && last.json && last.json.error ? '. Google said: ' + clean(last) : '') + '. Try again in a moment.');
}
const clean = (r) => String((r.json && r.json.error && r.json.error.message) || r.note || ('HTTP ' + r.status)).replace(/\s+/g, ' ').slice(0, 200);

function parse(json) {
  const c = (json.candidates || [])[0], block = json.promptFeedback && json.promptFeedback.blockReason;
  if (!c) throw fail(422, block ? 'Google blocked that request (' + block + '). Try wording it differently.' : 'The assistant gave no answer. Try again.');
  const parts = (c.content && c.content.parts) || [];
  const text = parts.filter((p) => typeof p.text === 'string' && !p.thought).map((p) => p.text).join('').trim();
  const actions = parts.filter((p) => p.functionCall && p.functionCall.name).slice(0, 40).map((p) => ({ name: String(p.functionCall.name), args: (p.functionCall.args && typeof p.functionCall.args === 'object') ? p.functionCall.args : {} }));
  if (!text && !actions.length) throw fail(422, c.finishReason === 'MAX_TOKENS' ? 'The answer was too long to finish. Ask for a smaller part.' : 'The assistant gave no answer (' + (c.finishReason || 'empty') + '). Try again.');
  return { text, actions };
}

// Called by a MEMBER's own sign-in (see api/autoreply.js), after the keyword layer found nothing. Every exit when
// the answer is "no" is silent and ok — never fail(): the member's screen must never show anything AI-related.
async function autoReply(me, body) {
  const p = me.profile;
  if (p.role !== 'viewer' || !p.memberId) return { replied: false };
  const mid = p.memberId, { db, messaging } = admin();
  const lic = (await read(db, 'license')) || {};
  if (lic.ai !== 'full') return { replied: false };                       // the assistant itself must be the full tier
  if (lic.feats && lic.feats.aiReply !== true) return { replied: false }; // and the plan's "AI auto-reply" feature, on its own, must be included too
  const settings = (await read(db, 'settings')) || {}, cfg = settings.autoreplyAi || {};
  const allowFaq = cfg.faq === true, allowAccount = cfg.account === true;
  if (!allowFaq && !allowAccount) return { replied: false };              // the admin has not turned either category on
  const key = String(body.msgKey || '');
  if (!/^[\w-]{1,40}$/.test(key)) return { replied: false };
  const msg = await read(db, 'threads/' + mid + '/' + key);
  if (!msg || msg.from !== 'member' || msg.kind !== 'msg' || msg.replied) return { replied: false };

  const ownKey = String((await read(db, 'aiSettings/geminiKey')) || '').trim();
  const envKey = String(process.env.GEMINI_API_KEY || '').trim().replace(/^["']+|["']+$/g, '');
  const geminiKey = ownKey || envKey, usingOwn = !!ownKey;
  if (!geminiKey) return { replied: false };                              // not set up yet — nothing to show the member either way

  const names = ['members', 'coll', 'loanTrans', 'expenses', 'programs', 'programTrans', 'plans', 'planDone', 'users'];
  const got = await Promise.all(names.map((k) => read(db, k))), data = { settings };
  names.forEach((k, i) => { data[k] = got[i] || {}; });
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  let c; try { c = E.compute(data, today); } catch (e) { console.error('autoreply: engine failed', e && e.message); await warnAdmin(db, 'The assistant could not read the book for the auto-reply (' + (e && e.message || 'unknown error') + ').'); return { replied: false }; }
  const facts = memberFacts(c, mid);
  if (!facts) return { replied: false };

  const thread = (await read(db, 'threads/' + mid)) || {};
  const recent = Object.keys(thread).sort().filter((k) => k !== key).slice(-6).map((k) => thread[k]).filter((m) => m && m.kind === 'msg').map((m) => (m.from === 'admin' ? 'Admin' : 'Member') + ': ' + String(m.text || '').replace(/\s+/g, ' ').slice(0, 500));
  const said = 'FACTS ABOUT THIS MEMBER\n' + facts + '\n\nRECENT CONVERSATION, OLDEST FIRST\n' + (recent.length ? recent.join('\n') : '(none)') + '\n\nMEMBER\'S NEW MESSAGE\n' + String(msg.text || '').slice(0, 1000);
  const schema = { type: 'object', properties: { can_answer: { type: 'boolean' }, answer: { type: 'string' } }, required: ['can_answer', 'answer'] };
  const payload = {
    systemInstruction: { parts: [{ text: MEMBER_SYSTEM(today, allowFaq, allowAccount, cfg.tone) }] },
    contents: [{ role: 'user', parts: [{ text: said }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 1024, responseMimeType: 'application/json', responseSchema: schema }
  };
  let made;
  try { made = await ask(geminiKey, payload, usingOwn); } catch (e) { await warnAdmin(db, e.message || 'The assistant failed to answer a member.'); return { replied: false }; }
  let out; try { out = JSON.parse(parse(made.json).text); } catch (e) { await warnAdmin(db, 'The assistant’s answer to a member could not be read. Try turning the AI auto-reply off and on again.'); return { replied: false }; }
  const text = scrub(String((out && out.answer) || '')).replace(/^["“”'\s]+|["“”'\s]+$/g, '').slice(0, 1000);
  if (!out || out.can_answer !== true || !text) return { replied: false };     // a genuine "I can't answer this" — left for the admin, no warning needed

  const up = {}, now = Date.now(), rKey = db.ref('threads/' + mid).push().key;
  up['threads/' + mid + '/' + key + '/replied'] = true;
  up['threads/' + mid + '/' + rKey] = { t: now, u: 'auto', n: settings.coopName || 'Coop', from: 'admin', kind: 'msg', text, auto: 'ai' };
  up['threadSeen/' + mid] = now;
  await db.ref('/').update(up);
  try { await sendPush(db, messaging, [memberUid(mid)], { title: 'Reply from the coop', body: text, link: 'messages' }); } catch (e) { console.error('autoreply(ai) push failed', e && e.message); }
  return { replied: true, by: 'ai' };
}

module.exports = endpoint(async (body, req) => {
  const me = await caller(req);
  if (body.action === 'autoreply') return autoReply(me, body);
  if (!isAdmin(me)) throw fail(403, 'Only an admin can use the assistant.');
  const { db } = admin();
  // a coop can paste its own Gemini key (Assistant page, admin only, never readable by officers/members); that one wins.
  // otherwise it falls back to the shared key in Vercel. Either way, the key never leaves this server.
  const ownKey = String((await read(db, 'aiSettings/geminiKey')) || '').trim();
  const envKey = String(process.env.GEMINI_API_KEY || '').trim().replace(/^["']+|["']+$/g, '');
  const key = ownKey || envKey, usingOwn = !!ownKey, action = String(body.action || 'chat');
  // what the coop's plan lets the assistant do: basic answers questions (15 a day), plus also prepares entries (60 a day), full also writes replies to members (no daily limit)
  // this is the app's own limit (counted below, per coop) — it applies the same whichever Gemini key is used.
  const lic = (await read(db, 'license')) || {}, level = lic.ai === 'basic' || lic.ai === 'plus' ? lic.ai : 'full', LIMIT = { basic: 15, plus: 60, full: 0 }[level];
  if (action === 'status') return { ready: !!key, own: usingOwn, level, limit: LIMIT };
  if (action === 'draft' && level !== 'full') throw fail(403, 'Writing replies to members is part of the Full assistant, which comes with the Ultra plan. Ask your service provider to upgrade.');
  if (action !== 'chat' && action !== 'draft') throw fail(400, 'Unknown action.');
  if (!key) throw fail(503, 'The assistant is not set up yet: paste a Gemini API key on this page (below), or add GEMINI_API_KEY in Vercel → Settings → Environment Variables (Production) and redeploy.');

  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(body.today)) ? String(body.today) : new Date().toISOString().slice(0, 10);
  const lang = body.lang ? LANG(body.lang) : '';
  if (action === 'draft') {
    const id = String(body.member || ''), voice = LANG(body.lang);
    if (!/^ID-[0-9A-Za-z]{1,12}$/.test(id)) throw fail(400, 'Say which member the message is for.');
    const want = String(body.want || '').slice(0, 1000), facts = String(body.facts || '').slice(0, 20000);
    const thread = (Array.isArray(body.thread) ? body.thread : []).slice(-10).map((m) => ({ who: m && m.who === 'admin' ? 'Admin' : id, text: String((m && m.text) || '').replace(/\s+/g, ' ').trim().slice(0, 1200) })).filter((m) => m.text);
    // names and contact details are replaced before anything leaves this server
    const hide = buildMasker((await read(db, 'members')) || {});
    const said = [
      'FACTS ABOUT ' + id + ' FROM THE COOP’S BOOK\n' + (facts.trim() ? hide(facts) : '(none sent)'),
      'CONVERSATION WITH ' + id + ', OLDEST FIRST\n' + (thread.length ? thread.map((m) => m.who + ': ' + hide(m.text)).join('\n') : '(no messages yet)'),
      'WHAT THE ADMIN WANTS TO SAY\n' + (want.trim() ? hide(want) : '(nothing given: follow rule 4)')
    ].join('\n\n');
    const made = await ask(key, { systemInstruction: { parts: [{ text: DRAFT(today, voice, id) }] }, contents: [{ role: 'user', parts: [{ text: said }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 2048 } }, usingOwn);
    const text = scrub(parse(made.json).text).replace(/^["“”'\s]+|["“”'\s]+$/g, '').slice(0, 1000);
    if (!text) throw fail(422, 'The assistant gave no draft. Try again.');
    return { text, model: made.model, lang: voice };
  }
  const turns = (Array.isArray(body.messages) ? body.messages : []).slice(-16).filter((m) => m && typeof m.text === 'string' && m.text.trim());
  while (turns.length && turns[0].role === 'model') turns.shift();          // a conversation sent to Gemini starts with the user
  if (!turns.length || turns[turns.length - 1].role === 'model') throw fail(400, 'Type a question first.');
  if (String(body.context || '').length > 600000) throw fail(413, 'The book is too large to send in one go.');

  // names and contact details are replaced before anything leaves this server
  const mask = buildMasker((await read(db, 'members')) || {});
  if (LIMIT) {                                                       // a daily allowance for the smaller plans (the day is the Philippine day)
    const dayKey = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), used = Number(await read(db, 'meta/aiUse/' + dayKey)) || 0;
    if (used >= LIMIT) throw fail(429, 'Your plan allows ' + LIMIT + ' assistant questions a day and they are used up for today. They come back tomorrow, or ask your service provider about a bigger plan.');
    await db.ref('meta/aiUse').set({ [dayKey]: used + 1 });
  }
  const payload = {
    systemInstruction: { parts: [{ text: SYSTEM(today, lang) + '\n\nDATA\n' + mask(String(body.context || '(no data was sent)')) }] },
    contents: turns.map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: mask(m.text).slice(0, 8000) }] })),
    ...(level === 'basic' ? {} : { tools: [{ functionDeclarations: TOOLS }] }),
    generationConfig: { temperature: 0.2, maxOutputTokens: 8192 }
  };
  const got = await ask(key, payload, usingOwn), out = parse(got.json);
  return { text: scrub(out.text), actions: out.actions, model: got.model, tried: got.tried.length > 1 ? got.tried : undefined };
});
module.exports.TOOLS = TOOLS; module.exports._reset = () => { gone.clear(); found = { at: 0, list: [] }; };
module.exports.autoReply = autoReply; module.exports.memberFacts = memberFacts;
