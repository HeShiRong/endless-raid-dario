import { test } from 'node:test';
import assert from 'node:assert/strict';
import { database } from '../scripts/memory-db.mjs';
import { api } from '../src/api.js';
import { simulate, publicFrame, sharedWorld } from '../src/world.js';
import { dialogContent } from '../public/dialogs.js';

const start = 1_800_000_000_000;
const tab1 = 'a'.repeat(32),
  tab2 = 'b'.repeat(32);
function client(db, user, tab = tab1) {
  return async (route, ms = 0, body, site = 'same-origin') => {
    const req = new Request('https://raid.test/api/' + route + '?tab=' + tab, {
      method: route === 'world' ? 'GET' : 'POST',
      headers: {
        'X-Raid': '1',
        'sec-fetch-site': site,
        ...(user
          ? { 'oai-authenticated-user-id': user, 'oai-authenticated-user-email': 'private@example.org' }
          : {}),
      },
      body: body && JSON.stringify(body),
    });
    const r = await api(req, db, start + ms);
    return r.ok ? r.json() : r.status;
  };
}

test('public spectating, first-party sign-in only and no account data inside the battlefield', async (t) => {
  const db = database(t),
    watch = client(db),
    a = client(db, 'private-user-id');
  const login = dialogContent('join', { heroes: [], signedIn: false });
  assert.match(login, /href="\/signin-with-chatgpt\?return_to=%2F%3Fenter%3D1" target="_top"/);
  assert.doesNotMatch(login, /guest/);
  assert.match(dialogContent('join', { heroes: [], signedIn: true }), /value="join"/);
  assert.equal((await watch('world')).active, 0);
  assert.equal((await watch('session')).signedIn, false);
  for (const route of ['join', 'rename', 'logout', 'leave']) assert.equal(await watch(route), 401);
  assert.equal(await watch('guest'), 404);
  assert.equal(await a('join', 500, { name: 'Fake' }, 'cross-site'), 403);
  assert.equal(await a('join', 510, { id: 'p5', name: 'Fake' }), 400);
  assert.equal(await a('join', 520, { name: '<fake>' }), 400);
  const hero = await a('join', 600, { name: '夏夜', skillName: '星焰審判' });
  const frame = await watch('world', 1200);
  assert.equal(frame.active, 1);
  assert.equal(frame.members[0][0], hero.me);
  assert.equal(frame.members[0][1], '夏夜');
  assert.doesNotMatch(
    JSON.stringify(frame),
    /private-user-id|private@example|protectedUntil|nextStrike|owner/,
  );
  assert.equal(await a('rename', 800, { skillName: 'Moonfall' }), 429);
  assert.equal((await a('rename', 2200, { skillName: 'Moonfall' })).me, hero.me);
  assert.equal((await watch('world', 3300)).members[0][2], 'Moonfall');
  assert.equal((await a('logout', 3400)).me, null);
  assert.equal((await watch('world', 4600)).active, 0);
  assert.equal((await a('session', 4700)).me, null);
  assert.equal((await a('join', 5000, {})).me, hero.me);
  assert.equal((await watch('world', 6050)).members[0][2], 'Moonfall');
});
test('two tabs contribute one combatant and a dropped connection expires', async (t) => {
  const db = database(t),
    a = client(db, 'one'),
    b = client(db, 'one', tab2),
    c = client(db, 'two');
  const { me } = await a('join');
  assert.equal((await b('session', 1500)).me, me);
  assert.notEqual((await c('join', 2500)).me, me);
  await a('leave', 3000);
  assert.equal((await c('world', 3800)).active, 2);
  await b('leave', 3900);
  assert.equal((await c('world', 5000)).active, 1);
  assert.equal((await c('world', 36000)).active, 0);
});
test('multiple workers share one revision and roster deltas omit unchanged heroes', async (t) => {
  const db = database(t),
    a = client(db, 'first');
  await a('join');
  const states = await Promise.all([
    sharedWorld(db, start + 900),
    sharedWorld({ ...db }, start + 900),
    sharedWorld({ ...db }, start + 900),
  ]);
  const current = await sharedWorld({ ...db }, start + 1000);
  assert.equal(current.revision, 2);
  assert.equal(current.active, 1);
  assert.equal(current.wounds, 1);
  assert.ok(states.every((s) => s.revision <= 2));
  assert.equal(publicFrame(current, start + 1000, current.roster).members, undefined);
  await a('rename', 2000, { name: 'Night' });
  const delta = publicFrame(await sharedWorld(db, start + 2500), start + 2500, current.roster);
  assert.equal(delta.patch[0][1], 'Night');
  assert.equal(delta.members, undefined);
});
test('offline players carry real HP and revival deadline across requests and cannot refresh protection', async (t) => {
  const db = database(t);
  const list = Array.from({ length: 9 }, (_, i) => client(db, 'person' + i));
  for (const [i, p] of list.entries()) await p('join', i * 50, { name: 'Hero' + i });
  let now = 1000,
    fallen;
  for (; now <= 28000; now += 1000) {
    const state = await sharedWorld(db, start + now);
    fallen = state.members.find((h) => h[7]);
    if (fallen) break;
  }
  assert.ok(fallen);
  const hero = list[Number(fallen[0].slice(1)) - 1];
  await hero('leave', now + 100);
  await sharedWorld(db, start + now + 1000);
  await hero('session', now + 2100);
  const restored = await sharedWorld(db, start + now + 3200);
  const player = restored.members.find((h) => h[0] === fallen[0]);
  assert.equal(player[6], 0);
  assert.equal(player[7], fallen[7]);
  await hero('session', fallen[7] - start + 1);
  const revived = await sharedWorld(db, fallen[7] + 2000);
  assert.equal(revived.members.find((h) => h[0] === fallen[0])[6], 100);
});
test('first and second phase thresholds survive serialized simulation with 5000 heroes', () => {
  const roster = Array.from({ length: 5000 }, (_, i) => ({
    id: i + 1,
    name: 'Hero' + i,
    skillName: 'Starlight',
    hp: 100,
    sprite: 0,
    palette: 1,
    protectedUntil: start + 25000,
    reviveAt: 0,
  }));
  let { world } = simulate({}, roster.slice(0, 1000), start, 1);
  assert.equal(world.mood, 'battle');
  world = simulate(world, roster.slice(0, 1001), start + 1000, 2).world;
  assert.equal(world.mood, 'down');
  assert.equal(world.active, 1001);
  world = simulate(JSON.parse(JSON.stringify(world)), roster.slice(0, 4999), start + 13010, 3).world;
  assert.equal(world.phase, 2);
  assert.equal(world.mood, 'rage');
  world = simulate(world, roster, start + 14000, 4).world;
  assert.equal(world.active, 5000);
  assert.equal(world.mood, 'down');
  assert.ok(Buffer.byteLength(JSON.stringify(world)) < 1_900_000);
});
