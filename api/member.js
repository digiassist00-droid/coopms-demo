// A member's first sign-in: replace the default password with their own. Also stamps when a password was last changed.
// The birthdate on record is checked first, so knowing the shared default password is not enough to take over someone's ID.
const { admin, caller, fail, endpoint, read, passwordProblem } = require('./_lib');
const MAX_TRIES = 5;

module.exports = endpoint(async (body, req) => {
  const me = await caller(req), { auth, db } = admin();
  const action = String(body.action || ''), p = me.profile;
  if (p.role !== 'viewer' || !p.memberId || !me.uid.startsWith('M_')) throw fail(403, 'This is for member sign-ins only.');
  if (action === 'passwordChanged') {      // records only the time; the password is known to Firebase Authentication alone
    if (p.mustChange) throw fail(400, 'Create your own password first.');
    await db.ref('users/' + me.uid + '/pwAt').set(Date.now());
    return { ok: true };
  }
  if (action !== 'activate') throw fail(400, 'Unknown action.');
  if (!p.mustChange) throw fail(400, 'Your password has already been set. Use “Change password” in the app.');
  if ((p.tries || 0) >= MAX_TRIES) throw fail(429, 'Too many wrong attempts. Ask a coop admin to reset your login.');
  const prob = passwordProblem(body.password); if (prob) throw fail(400, prob);
  const priv = (await read(db, 'membersPrivate/' + p.memberId)) || {};
  if (priv.birthdate && String(body.birthdate || '') !== priv.birthdate) {
    await db.ref('users/' + me.uid + '/tries').set((p.tries || 0) + 1);
    throw fail(403, 'That birthdate doesn’t match our records. Check it, or ask a coop admin.');
  }
  await auth.updateUser(me.uid, { password: String(body.password) });
  const now = Date.now();
  await db.ref('users/' + me.uid).update({ mustChange: null, tries: null, activatedAt: now, pwAt: now });
  return { ok: true };
});
