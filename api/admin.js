// Admin-only actions that need the Firebase Admin SDK: creating member logins, resetting passwords,
// adding another admin/officer. Every call is checked: the caller must be signed in AND have role "admin".
const { admin, caller, isAdmin, fail, endpoint, explain, read, passwordProblem, inBatches, memberUid, memberEmail } = require('./_lib');

async function exists(auth, uid) { try { await auth.getUser(uid); return true; } catch (e) { if (e && e.code === 'auth/user-not-found') return false; throw e; } }

// Create (or reset) the login of one member: ID number + the default password; they must replace it at first sign-in.
async function setMemberLogin(auth, db, id, name, password, existing, now) {
  const uid = memberUid(id), email = memberEmail(id);
  if (await exists(auth, uid)) await auth.updateUser(uid, { password, disabled: false });
  else await auth.createUser({ uid, email, password, displayName: String(name).slice(0, 80) });
  const rec = { email, name: String(name).slice(0, 80), role: 'viewer', scope: (existing && existing.scope) || 'member', memberId: id, mustChange: true, createdAt: (existing && existing.createdAt) || now, resetAt: now };
  await db.ref('users/' + uid).set(rec);
}

module.exports = endpoint(async (body, req) => {
  const me = await caller(req);
  if (!isAdmin(me)) throw fail(403, 'Only an admin can do that.');
  const { auth, db } = admin(), now = Date.now(), action = String(body.action || '');

  if (action === 'syncMembers') {                       // one default password for every member (all, or only those without a login yet)
    const prob = passwordProblem(body.password); if (prob) throw fail(400, prob);
    const members = (await read(db, 'members')) || {}, users = (await read(db, 'users')) || {};
    const out = { created: 0, reset: 0, kept: 0, failed: 0 }, todo = [], why = [];
    Object.keys(members).forEach((id) => {
      const rec = users[memberUid(id)];
      if (rec && body.mode !== 'all') { out.kept++; return; }
      todo.push({ id, rec });
    });
    await inBatches(todo, 5, async ({ id, rec }) => {
      try { await setMemberLogin(auth, db, id, members[id].name || id, body.password, rec, now); if (rec) out.reset++; else out.created++; }
      catch (e) { console.error('login for ' + id + ' failed:', e); out.failed++; why.push({ id, why: explain(e, true) }); }
    });
    if (out.failed) {
      why.sort((a, b) => (a.id < b.id ? -1 : 1));
      // nothing worked: say why, once. Some worked: report both, so the admin can simply run it again for the rest.
      if (!out.created && !out.reset) throw fail(502, 'No member login could be created. ' + why[0].why);
      out.why = why[0].why; out.failedIds = why.map((x) => x.id).slice(0, 30);
    }
    return out;
  }
  if (action === 'resetMember') {                       // new default password for one member
    const id = String(body.memberId || ''), prob = passwordProblem(body.password); if (prob) throw fail(400, prob);
    const m = await read(db, 'members/' + id); if (!m) throw fail(404, 'No member with that ID.');
    await setMemberLogin(auth, db, id, m.name || id, body.password, await read(db, 'users/' + memberUid(id)), now);
    return { ok: true };
  }
  if (action === 'removeMember') {                      // when a member record is deleted
    const uid = memberUid(String(body.memberId || ''));
    try { await auth.deleteUser(uid); } catch (e) { if (!e || e.code !== 'auth/user-not-found') throw e; }
    await db.ref('users/' + uid).remove(); await db.ref('push/' + uid).remove();
    return { ok: true };
  }
  if (action === 'createStaff') {                       // another admin, or an officer with the read-only whole-book view
    const email = String(body.email || '').trim().toLowerCase(), name = String(body.name || '').trim().slice(0, 80), role = body.role === 'admin' ? 'admin' : 'viewer';
    if (!/^\S+@\S+\.\S+$/.test(email) || !name) throw fail(400, 'Enter a name and a valid email.');
    const prob = passwordProblem(body.password); if (prob) throw fail(400, prob);
    let user;
    try { user = await auth.createUser({ email, password: body.password, displayName: name }); }
    catch (e) { throw fail(400, e && e.code === 'auth/email-already-exists' ? 'That email already has a sign-in.' : 'Could not create that sign-in.'); }
    const rec = { email, name, role, createdAt: now }; if (role === 'viewer') rec.scope = 'all';
    await db.ref('users/' + user.uid).set(rec);
    return { ok: true, uid: user.uid };
  }
  if (action === 'removeStaff') {
    const uid = String(body.uid || ''); if (!uid || uid === me.uid) throw fail(400, 'You can’t remove your own sign-in.');
    try { await auth.deleteUser(uid); } catch (e) { if (!e || e.code !== 'auth/user-not-found') throw e; }
    await db.ref('users/' + uid).remove(); await db.ref('push/' + uid).remove();
    return { ok: true };
  }
  throw fail(400, 'Unknown action.');
});
