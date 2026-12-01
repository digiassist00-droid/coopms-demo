// Sends a push notification to phones/browsers that turned notifications on.
//   admin  -> { to: 'all' | ['ID-001', ...], title, body, link }
//   member -> { to: 'admins', body }            (tells the admins a message or loan request arrived)
const { admin, caller, isAdmin, isActiveViewer, fail, endpoint, read, memberUid, sendPush } = require('./_lib');
const clip = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

module.exports = endpoint(async (body, req) => {
  const me = await caller(req), { db, messaging } = admin();
  const users = (await read(db, 'users')) || {};
  let uids = [], title, text = clip(body.body, 180), link = clip(body.link, 60);
  if (isAdmin(me)) {
    title = clip(body.title, 100) || "Your Cooperative";
    if (body.to === 'all') uids = Object.keys(users).filter((u) => users[u].role === 'viewer' && !users[u].mustChange);
    else if (Array.isArray(body.to)) uids = body.to.slice(0, 200).map((id) => memberUid(String(id))).filter((u) => users[u] && users[u].role === 'viewer');
    else throw fail(400, 'Say who to notify.');
  } else if (isActiveViewer(me)) {
    if (body.to !== 'admins') throw fail(403, 'Members can only notify the admins.');
    title = 'Message from ' + clip(me.profile.name, 60); link = 'messages';
    uids = Object.keys(users).filter((u) => users[u].role === 'admin');
  } else throw fail(403, 'This sign-in can’t send notifications.');
  uids = uids.filter((u) => u !== me.uid);

  return sendPush(db, messaging, uids, { title, body: text, link });
});
