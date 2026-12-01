// Shared helpers for the server functions (Vercel). They use the Firebase Admin SDK with a
// service-account key that lives ONLY in Vercel's environment variables, never in the repository.
const MEMBER_DOMAIN = 'member.example.com';          // must match MEMBER_DOMAIN in public/index.html
const memberUid = (id) => 'M_' + id;
const memberEmail = (id) => String(id).toLowerCase() + '@' + MEMBER_DOMAIN;

function fail(status, message) { const e = new Error(message); e.status = status; return e; }
const READ_MS = +process.env.GW_READ_MS || 12000;
const WHERE = ' Fix it in Vercel → Settings → Environment Variables (Production), then redeploy.';

let cached = null;
function admin() {
  if (globalThis.__GW_ADMIN_MOCK__) return globalThis.__GW_ADMIN_MOCK__;      // used by the automated tests only
  if (cached) return cached;
  const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  // forgiving about how the address was pasted: spaces, quotes, a trailing comma or slash
  const databaseURL = String(process.env.FIREBASE_DATABASE_URL || '').trim().replace(/^["'`]+|["'`,;]+$/g, '').trim().replace(/\/+$/, '');
  if (!raw || !databaseURL) throw fail(503, 'The server is not set up yet: add FIREBASE_SERVICE_ACCOUNT and FIREBASE_DATABASE_URL in Vercel → Settings → Environment Variables, then redeploy.');
  if (!/^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)$/i.test(databaseURL)) throw fail(503, 'FIREBASE_DATABASE_URL is not a Realtime Database address. It should look like https://your-project-default-rtdb.asia-southeast1.firebasedatabase.app.' + WHERE);
  let sa;
  try { sa = JSON.parse(raw); } catch (e) {
    try { sa = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); } catch (e2) { throw fail(503, 'FIREBASE_SERVICE_ACCOUNT is not valid JSON. Paste the whole service-account file, from the first { to the last }.' + WHERE); }
  }
  if (!sa || typeof sa !== 'object' || sa.type !== 'service_account' || !sa.private_key || !sa.client_email || !sa.project_id) {
    throw fail(503, 'FIREBASE_SERVICE_ACCOUNT is not a service-account key' + (sa && sa.apiKey ? ' (that looks like the web config instead)' : '') + '. Get the right file in Firebase → Project settings → Service accounts → Generate new private key.' + WHERE);
  }
  sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
  let sdk;
  try {       // loading the packages: a failure here is a fault in the deployed app, not in the Vercel settings
    sdk = { app: require('firebase-admin/app'), auth: require('firebase-admin/auth'), database: require('firebase-admin/database'), messaging: require('firebase-admin/messaging') };
  } catch (e) {
    console.error(e);
    throw fail(500, 'The server code could not load one of its packages (' + clean(e) + '). This is a fault in the deployed app, not in your settings: upload the latest version of the project (including package.json and package-lock.json) and let Vercel deploy it again.');
  }
  try {       // starting with the key: a failure here means the key itself is damaged
    const app = sdk.app.getApps().length ? sdk.app.getApps()[0] : sdk.app.initializeApp({ credential: sdk.app.cert(sa), databaseURL });
    cached = { auth: sdk.auth.getAuth(app), db: sdk.database.getDatabase(app), messaging: sdk.messaging.getMessaging(app), projectId: sa.project_id };
  } catch (e) {
    console.error(e);
    throw fail(503, 'The server could not start with the key in FIREBASE_SERVICE_ACCOUNT (' + clean(e) + '). Paste the whole service-account file again.' + WHERE);
  }
  return cached;
}
function clean(e) { return String((e && e.message) || e || 'unknown error').replace(/\s+/g, ' ').replace(/-----BEGIN[\s\S]*?-----END[^-]*-----/g, '[key]').trim().slice(0, 240); }

// A database read that cannot hang: without this, a wrong address or a rejected key only shows up as a timeout.
function read(db, path) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(fail(504, 'The server could not reach the database. Check that FIREBASE_DATABASE_URL is this project’s Realtime Database address and that FIREBASE_SERVICE_ACCOUNT is this project’s key.' + WHERE)), READ_MS); });
  return Promise.race([db.ref(path).get(), late]).then((s) => { clearTimeout(timer); return s.val(); }, (e) => { clearTimeout(timer); throw e; });
}

// Turns an unexpected error into something the admin can act on. Members only ever get the short form.
function explain(e, detailed) {
  const code = String((e && e.code) || ''), msg = clean(e);
  if (!detailed) return 'The server hit a problem' + (code ? ' (' + code + ')' : '') + '. Try again, or tell a coop admin.';
  if (code === 'app/invalid-credential' || /invalid_grant|invalid jwt|failed to fetch a valid Google OAuth2 access token/i.test(msg)) return 'Google rejected the service-account key saved in Vercel (' + msg + '). In Firebase open Project settings → Service accounts → Generate new private key, and paste the whole file into FIREBASE_SERVICE_ACCOUNT.' + WHERE;
  if (code === 'auth/insufficient-permission' || /permission[_ ]denied|insufficient permission/i.test(msg)) return 'The service-account key is not allowed to manage sign-ins for this Firebase project (' + msg + '). Use the key from Firebase → Project settings → Service accounts → Generate new private key, from the same project as the app.' + WHERE;
  if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed') return 'Email/Password sign-in is not switched on for this project. In Firebase open Authentication → Sign-in method → Email/Password → Enable, then try again.';
  if (code === 'auth/email-already-exists') return 'A sign-in with that email already exists in Firebase Authentication. Delete it there (Authentication → Users), then try again.';
  if (code === 'auth/too-many-requests' || /quota/i.test(msg)) return 'Firebase is limiting requests right now (' + msg + '). Wait a minute and try again.';
  return 'The server hit a problem: ' + (code ? code + ' · ' : '') + msg;
}

// Who is calling? Verifies the Firebase ID token sent by the app and loads the caller's access record.
async function caller(req) {
  const h = String(req.headers.authorization || req.headers.Authorization || ''), token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw fail(401, 'Sign in first.');
  const { auth, db, projectId } = admin();
  let decoded;
  try { decoded = await auth.verifyIdToken(token); } catch (e) {
    // a key from a different Firebase project fails here, and "sign in again" would send the admin in circles
    if (/incorrect "(aud|iss)"/i.test(String(e && e.message))) throw fail(503, 'The key in FIREBASE_SERVICE_ACCOUNT belongs to a different Firebase project (' + (projectId || 'unknown') + ') than the one the app signs in to. Use the key from the app’s own project.' + WHERE);
    throw fail(401, 'Your sign-in has expired. Sign in again.');
  }
  const profile = await read(db, 'users/' + decoded.uid);
  if (!profile) throw fail(403, 'This sign-in has no access.');
  req.gwAdmin = profile.role === 'admin';            // lets the error reply carry details for admins only
  return { uid: decoded.uid, email: decoded.email || '', profile };
}
// The developer: signed in, and listed under devs/<uid> (set in the Firebase console only). Used for the few actions that reach past the coop's own book.
async function devCaller(req) {
  const h = String(req.headers.authorization || req.headers.Authorization || ''), token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw fail(401, 'Sign in first.');
  const { auth, db } = admin();
  let decoded; try { decoded = await auth.verifyIdToken(token); } catch (e) { throw fail(401, 'Your sign-in has expired. Sign in again.'); }
  if ((await read(db, 'devs/' + decoded.uid)) !== true) throw fail(403, 'Only the developer can do that.');
  return { uid: decoded.uid, email: decoded.email || '' };
}
const isAdmin = (c) => c.profile.role === 'admin';
const isActiveViewer = (c) => c.profile.role === 'viewer' && !c.profile.mustChange;

function passwordProblem(pw) {
  pw = String(pw || '');
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (pw.length > 100) return 'That password is too long.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use both letters and numbers.';
  return '';
}

// Wraps a handler: POST + JSON only, uniform error replies, nothing cached.
function endpoint(fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (req.method !== 'POST') throw fail(405, 'Use POST.');
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
      if (!body || typeof body !== 'object') throw fail(400, 'Send a JSON body.');
      res.status(200).json(await fn(body, req));
    } catch (e) {
      const status = e.status || 500;
      if (status >= 500) console.error(e);                      // the full error is always in Vercel → Logs
      // errors raised on purpose (fail) carry a message written for people; anything else is explained, in detail for admins only
      res.status(status).json({ error: e.status ? e.message : explain(e, req.gwAdmin === true) });
    }
  };
}
// Sends one push notification to every device of the given sign-ins (uids). Devices that uninstalled the app are forgotten.
async function sendPush(db, messaging, uids, msg) {
  const tokens = [], owner = {};
  await Promise.all(uids.map(async (u) => {
    const t = (await read(db, 'push/' + u)) || {};
    Object.keys(t).forEach((k) => { if (t[k] && t[k].t && !owner[t[k].t]) { owner[t[k].t] = 'push/' + u + '/' + k; tokens.push(t[k].t); } });
  }));
  if (!tokens.length) return { sent: 0, devices: 0 };
  let sent = 0;
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const res = await messaging.sendEachForMulticast({ tokens: chunk, data: { title: msg.title, body: msg.body, link: msg.link, tag: msg.link || 'gw' }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
    sent += res.successCount;
    await Promise.all(res.responses.map((r, j) => {                       // forget tokens of devices that uninstalled or turned notifications off
      const code = r.error && r.error.code;
      return !r.success && /registration-token-not-registered|invalid-registration-token|invalid-argument/.test(String(code)) ? db.ref(owner[chunk[j]]).remove() : null;
    }));
  }
  return { sent, devices: tokens.length };
}
async function inBatches(items, size, fn) { for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn)); }

module.exports = { admin, caller, devCaller, isAdmin, isActiveViewer, fail, endpoint, explain, read, passwordProblem, inBatches, sendPush, memberUid, memberEmail, MEMBER_DOMAIN };
