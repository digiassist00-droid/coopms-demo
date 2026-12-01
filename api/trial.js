// The free trial. When the developer gave a coop a trial and it ends without a paid subscription, everything entered during the trial is deleted.
//   GET / cron (from remind.js, once a day) -> wipes by itself when a trial with "delete at the end" is over and nothing has been paid
//   POST { action: 'status' }               -> developer only: is the trial over, and what would be deleted
//   POST { action: 'wipe', confirm: 'DELETE' } -> developer only: delete the trial data now
// The coop's admin logins and the licence stay, so the admin can still sign in, see the notice, and subscribe. Member sign-ins are removed with their records.
const { admin, devCaller, fail, endpoint, read, inBatches } = require('./_lib');

// every part of the coop's own book; the licence, the subscription (saas), the developer seat and the admins' own logins are not in this list
const DATA = ['settings', 'announcements', 'public', 'members', 'membersPrivate', 'coll', 'loanTrans', 'expenses', 'programs', 'programTrans', 'plans', 'planDone', 'proofs', 'pastYears', 'archive', 'dist', 'forms', 'formTpl', 'sigs', 'memberSig', 'formPics', 'faces', 'applications', 'applyPics', 'applyRate', 'about', 'reminders', 'accounts', 'threads', 'threadSeen', 'notifs', 'views', 'push', 'counters', 'pubhash', 'payInfo', 'positions', 'votes', 'voteOpts', 'voteC', 'ballots', 'voteRes', 'policies', 'apprInbox', 'approvals', 'apprVotes', 'audit'];

const over = (lic, now) => !!(lic && lic.trial && lic.trial.on === true && lic.trial.wipe === true && typeof lic.trial.until === 'number' && lic.trial.until < now);

async function wipe(now) {
  const { auth, db } = admin(), users = (await read(db, 'users')) || {}, member = Object.keys(users).filter((u) => /^M_/.test(u));
  await inBatches(member, 10, async (uid) => { try { await auth.deleteUser(uid); } catch (e) { if (!e || e.code !== 'auth/user-not-found') throw e; } });
  const up = {}; DATA.forEach((k) => { up[k] = null; }); member.forEach((u) => { up['users/' + u] = null; });
  Object.keys(users).forEach((u) => { if (!/^M_/.test(u)) { up['users/' + u + '/pid'] = null; up['users/' + u + '/starts'] = null; } });
  up['license/trial'] = null;
  up['meta/trialWipe'] = { t: now, members: member.length };
  await db.ref('/').update(up);
  return { wiped: true, members: member.length };
}
// called by the daily run: nothing to do unless a trial with "delete at the end" is over
async function auto(now) {
  const { db } = admin(), lic = await read(db, 'license');
  if (!over(lic, now)) return { wiped: false };
  return wipe(now);
}

module.exports = endpoint(async (body, req) => {
  await devCaller(req);
  const { db } = admin(), action = String(body.action || ''), now = Date.now(), lic = await read(db, 'license');
  if (action === 'status') return { over: over(lic, now), trial: (lic && lic.trial) || null, members: Object.keys((await read(db, 'members')) || {}).length };
  if (action === 'wipe') {
    if (body.confirm !== 'DELETE') throw fail(400, 'Type DELETE to confirm.');
    if (!(lic && lic.trial && lic.trial.on === true)) throw fail(400, 'There is no trial running, so there is nothing to delete.');
    return wipe(now);
  }
  throw fail(400, 'Unknown action.');
});
module.exports.auto = auto; module.exports.over = over; module.exports.DATA = DATA;
