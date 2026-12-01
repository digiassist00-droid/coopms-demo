// Someone who is not a member yet applies to join, from the public About us page.
// There is no sign-in, so everything is checked here and the database rules stay closed to visitors:
// this function is the only way an application gets in. Admins read, approve or decline it inside the app.
const crypto = require('crypto');
const { admin, fail, endpoint, read, sendPush } = require('./_lib');

const MAX_WAITING = 40;        // unread applications the coop is asked to deal with at one time
const PER_DAY = 3;             // from one connection
const PIC_MAX = 420000;        // characters of a requirement photo (the app makes it small before sending)
const FACE_MAX = 60000;        // characters of the applicant's own profile picture (small, square)
const DOC_TYPES = ['Valid ID', 'Proof of billing', 'Birth certificate', 'Other'];
const MAX_DOCS = 4;
const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const isISO = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
const phToday = (now) => new Date((now || Date.now()) + 8 * 3600000).toISOString().slice(0, 10);
function ageOn(birth, today) { let a = +today.slice(0, 4) - +birth.slice(0, 4); if (today.slice(5) < birth.slice(5)) a--; return a; }

/* -> { f, pic, face, docs }: only the fields of the membership contract, each cut to size; throws what the applicant should fix.
   face = the applicant's profile picture (it becomes their picture once they are a member); docs = [{ t, img }] the requirement documents, each with which document it is. */
function check(body, today) {
  const x = body.f && typeof body.f === 'object' ? body.f : {}, f = {};
  f.name = str(x.name, 80); f.birthdate = str(x.birthdate, 10); f.email = str(x.email, 120); f.contact = str(x.contact, 40); f.address = str(x.address, 200);
  f.mtype = x.mtype === 'premium' ? 'premium' : x.mtype === 'non' ? 'non' : ''; f.osf = x.osf === 'deduct' ? 'deduct' : x.osf === 'separate' ? 'separate' : '';
  f.basis = x.basis === 'monthly' || x.basis === 'weekly' || x.basis === 'other' ? x.basis : ''; f.sig = str(x.sig, 80);
  if (f.mtype === 'premium' && Number(x.premium) > 0 && Number(x.premium) <= 10000000) f.premium = Math.round(Number(x.premium) * 100) / 100;
  if (f.basis === 'other') f.stip = str(x.stip, 80);
  if (f.name.length < 3) throw fail(400, 'Enter your full name.');
  if (!isISO(f.birthdate) || f.birthdate > today) throw fail(400, 'Enter your birthdate.');
  if (ageOn(f.birthdate, today) < 18) throw fail(400, 'Members must be 18 years old or older.');
  if (f.contact.replace(/\D/g, '').length < 7) throw fail(400, 'Enter an active contact number.');
  if (f.address.length < 5) throw fail(400, 'Enter your address.');
  if (f.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) throw fail(400, 'That e-mail address does not look right.');
  if (!f.mtype || !f.osf || !f.basis) throw fail(400, 'Answer every question on the form.');
  if (body.agree !== true) throw fail(400, 'Tick the box to agree to the terms before sending.');
  if (f.sig.length < 3) throw fail(400, 'Type your full name as your signature.');
  Object.keys(f).forEach((k) => { if (f[k] === '') delete f[k]; });
  const JPG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  let pic = '', face = '', docs = [];
  if (body.pic != null && body.pic !== '') {                       // the older single "photo of the ID": kept working, counted as a Valid ID
    pic = String(body.pic);
    if (pic.length > PIC_MAX || !JPG.test(pic)) throw fail(400, 'The photo of the ID could not be read. Send the form without it and bring a photocopy instead.');
  }
  if (body.face != null && body.face !== '') {
    face = String(body.face);
    if (face.length > FACE_MAX || !JPG.test(face)) throw fail(400, 'Your profile picture could not be read. Choose another photo, or send the form without it.');
  }
  if (Array.isArray(body.docs)) {
    if (body.docs.length > MAX_DOCS) throw fail(400, 'Send at most ' + MAX_DOCS + ' documents.');
    body.docs.forEach((d) => {
      const img = d && d.img != null ? String(d.img) : '', t = DOC_TYPES.includes(d && d.t) ? d.t : 'Other';
      if (!img) return;
      if (img.length > PIC_MAX || !JPG.test(img)) throw fail(400, 'A document photo (' + t + ') could not be read. Remove it or choose another photo.');
      docs.push({ t, img });
    });
  }
  if (pic && !docs.some((d) => d.t === 'Valid ID')) docs.unshift({ t: 'Valid ID', img: pic });
  return { f, pic: (docs.find((d) => d.t === 'Valid ID') || {}).img || '', face, docs };
}

module.exports = endpoint(async (body, req) => {
  const { db, messaging } = admin(), action = String(body.action || ''), now = Date.now(), today = phToday(now);
  const s = (await read(db, 'settings')) || {}, open = s.joinOpen !== false;
  if (action === 'status') return { open, coop: str(s.coopName, 80) };
  if (action !== 'apply') throw fail(400, 'Unknown action.');
  if (!open) throw fail(403, 'The coop is not taking applications right now. Message the coop to ask when it opens.');
  if (str(body.hp, 20)) return { ok: true };                       // a box people never see was filled in: a robot. Accepted, and dropped.
  const { f, pic, face, docs } = check(body, today);
  const ip = String((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim() || 'unknown';
  const who = crypto.createHash('sha256').update('coop-apply|' + ip).digest('hex').slice(0, 32);      // the connection, never stored as an address
  const rate = (await read(db, 'applyRate/' + who)) || {}, fresh = rate.t && now - rate.t < 86400000, n = fresh ? Number(rate.n) || 0 : 0;
  if (n >= PER_DAY) throw fail(429, 'Too many applications were sent from this connection today. Try again tomorrow, or message the coop.');
  const all = (await read(db, 'applications')) || {};
  if (Object.values(all).filter((a) => a && a.st === 'new').length >= MAX_WAITING) throw fail(429, 'Many applications are still waiting to be read. Please message the coop directly.');
  const id = db.ref('applications').push().key, up = {};
  up['applications/' + id] = { t: now, name: f.name, f: JSON.stringify(f), st: 'new' };
  if (pic) up['applications/' + id].pic = true;                     // pic = a Valid ID is among the documents (the older flag, still what the app looks for)
  if (face) up['applications/' + id].face = true;
  if (docs.length) up['applications/' + id].docs = docs.length;
  if (pic || face || docs.length) {
    const pics = { t: now }; if (pic) pics.img = pic; if (face) pics.face = face;
    const others = docs.filter((d) => d.img !== pic); if (others.length) { pics.docs = {}; others.forEach((d, i) => { pics.docs['d' + (i + 1)] = { t: d.t, img: d.img }; }); }
    up['applyPics/' + id] = pics;
  }
  up['applyRate/' + who] = { n: n + 1, t: fresh ? rate.t : now };
  await db.ref().update(up);
  try {                                                             // the admins' phones; an application never fails because a phone could not be reached
    const users = (await read(db, 'users')) || {}, uids = Object.keys(users).filter((u) => users[u] && users[u].role === 'admin');
    if (uids.length) await sendPush(db, messaging, uids, { title: 'New application to join', body: f.name + ' filled out the membership contract.', link: 'about' });
  } catch (e) { console.warn('push failed', e && e.message); }
  return { ok: true };
});
module.exports.check = check; module.exports.ageOn = ageOn; module.exports.DOC_TYPES = DOC_TYPES;
