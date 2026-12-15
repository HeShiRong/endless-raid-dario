import { Battle } from './battle.js';

const interval = 800;
const leaseMs = 8000;
const snapshotCache = new WeakMap();
const inflight = new WeakMap();
const encodeHero = ({
  id,
  name,
  skillName,
  sprite,
  palette,
  slot,
  hp,
  reviveAt,
  protectedUntil,
  nextStrike,
}) => [id, name, skillName, sprite, palette, slot, hp, reviveAt, protectedUntil, nextStrike];
function decodeHero([id, name, skillName, sprite, palette, slot, hp, reviveAt, protectedUntil, nextStrike]) {
  return { id, name, skillName, sprite, palette, slot, hp, reviveAt, protectedUntil, nextStrike, damage: 0 };
}
const guardView = ({ id, name, sprite, palette, slot, hp, reviveAt }) => ({
  id,
  name,
  sprite,
  palette,
  slot,
  hp,
  reviveAt,
  guard: true,
});

// Only the holder of the database lease advances the simulation. Rehydrate
// combat timers before resolving phase transitions or counting live accounts.
export function simulate(prev, online, now, revision, random = Math.random) {
  const then = prev.at ?? now;
  const game = new Battle({ ...prev, hydrate: true }, then, random);
  if (prev.at) {
    const { nextHit, nextSpell, spellIndex, nextSlot, guards, pace } = prev;
    Object.assign(game, { nextHit, nextSpell, spellIndex, nextSlot, guards, pace });
    for (const entry of prev.members) {
      const h = decodeHero(entry);
      game.party.set(h.id, h);
      if (!h.reviveAt) game.active++;
    }
  }
  const live = new Set(online.map((row) => 'p' + row.id));
  const departing = [];
  const removed = [];
  for (const [id, h] of game.party) {
    if (live.has(id)) continue;
    departing.push({ id: Number(id.slice(1)), hp: h.hp, revive: h.reviveAt, shield: h.protectedUntil });
    removed.push(id);
    game.leave(id, now);
  }
  // No combat backlog from periods without a live audience.
  if (now - then > 32000) {
    game.nextSpell = now + 2100;
    game.nextHit = now;
    for (const h of game.party.values()) game.scheduleStrike(h, now);
  }
  if (!game.downUntil) {
    for (let t = Math.max(then + 350, now - 2100); t < now; t += 350) game.tick(t);
  }
  game.checkPhase(now);
  for (const row of online) {
    const id = 'p' + row.id;
    if (game.party.has(id)) game.rename(id, row.name, now, row.skillName);
    else game.join({ ...row, id, damage: 0 }, now);
  }
  game.tick(now);
  const { nextHit, nextSpell, spellIndex, nextSlot, guards, pace, serial, active, goal, max, mood } = game;
  const changed = [...game.changed].filter((id) => id[0] === 'p');
  const delta = changed.length
    ? { changed, removed, base: prev.roster || 0, roster: revision }
    : {
        changed: prev.changed ?? [],
        removed: prev.removed ?? [],
        base: prev.base ?? 0,
        roster: prev.roster ?? revision,
      };
  const world = {
    ...game.saved,
    at: now,
    pathTime: game.route(now),
    nextHit,
    nextSpell,
    spellIndex,
    nextSlot,
    guards,
    pace,
    serial,
    active,
    goal,
    max,
    mood,
    next: game.upcoming(now),
    revision,
    members: [...game.party.values()].map(encodeHero),
    ...delta,
  };
  return { world, departing };
}

export function publicFrame(s, now, rosterVersion = 0, since = 0) {
  const {
    serial,
    revision,
    roster,
    phase,
    round,
    hp,
    max,
    active,
    goal,
    mood,
    pace,
    wounds,
    lastWound,
    downUntil,
    next,
  } = s;
  const out = {
    time: now,
    serial,
    revision,
    roster,
    phase,
    round,
    hp,
    max,
    active,
    goal,
    mood,
    pace,
    wounds,
    lastWound,
    downUntil,
    next,
    route: (s.pathTime + Math.max(0, now - s.at) * pace) % 33000,
    guards: s.guards.map(guardView),
    log: s.events.filter((e) => e.id > since),
    skillLog: s.skillLog.filter((e) => e.id > since),
  };
  if (rosterVersion !== roster) {
    if (rosterVersion && s.base === rosterVersion) {
      const changed = new Set(s.changed);
      out.patch = s.members.filter((h) => changed.has(h[0])).map((h) => h.slice(0, 8));
      out.removed = s.removed;
    } else out.members = s.members.map((h) => h.slice(0, 8));
  }
  return out;
}

async function advance(db, now, force) {
  const cached = snapshotCache.get(db);
  if (cached && now - cached.at < (force ? 180 : interval)) return cached;
  const lease = now + leaseMs;
  const lock = db
    .prepare('UPDATE arena SET lease=? WHERE id=1 AND lease<=? AND due<=? RETURNING revision,state')
    .bind(lease, now, now + (force ? interval - 180 : 0));
  let row = await lock.first();
  if (!row) {
    const current = await db.prepare('SELECT revision,state FROM arena WHERE id=1').first();
    if (current?.revision) {
      const world = JSON.parse(current.state);
      snapshotCache.set(db, world);
      return world;
    }
    if (!current) await db.prepare('INSERT OR IGNORE INTO arena(id) VALUES(1)').run();
    row = await lock.first();
    if (!row) return null;
  }
  try {
    const { results } = await db
      .prepare(
        `SELECT f.id,f.name,f.skillName,f.sprite,f.palette,f.hp,f.reviveAt,f.protectedUntil
      FROM (SELECT DISTINCT player FROM links WHERE expires>?) l JOIN fighters f ON f.id=l.player
      WHERE f.playing=1 ORDER BY f.id`,
      )
      .bind(now)
      .all();
    const { world, departing } = simulate(JSON.parse(row.state), results, now, row.revision + 1);
    // Departing heroes retain HP, protection and their absolute revival deadline.
    // Every persistent combat write is conditional on the same lease and revision.
    const statements = [];
    if (departing.length)
      statements.push(
        db
          .prepare(
            `UPDATE fighters AS f SET
      hp=json_extract(j.value,'$.hp'),reviveAt=json_extract(j.value,'$.revive'),
      protectedUntil=json_extract(j.value,'$.shield') FROM json_each(?) AS j
      WHERE f.id=json_extract(j.value,'$.id') AND EXISTS(SELECT 1 FROM arena WHERE id=1 AND lease=? AND revision=?)`,
          )
          .bind(JSON.stringify(departing), lease, row.revision),
      );
    if (row.revision % 15 === 0) statements.push(db.prepare('DELETE FROM links WHERE expires<=?').bind(now));
    statements.push(
      db
        .prepare(
          `UPDATE arena SET state=?, revision=revision+1, due=?,lease=0
      WHERE id=1 AND lease=? AND revision=?`,
        )
        .bind(JSON.stringify(world), now + interval, lease, row.revision),
    );
    const result = await db.batch(statements);
    if (result.at(-1).meta.changes !== 1) return null;
    snapshotCache.set(db, world);
    return world;
  } catch (e) {
    await db
      .prepare('UPDATE arena SET lease=0 WHERE id=1 AND lease=? AND revision=?')
      .bind(lease, row.revision)
      .run();
    throw e;
  }
}

export function sharedWorld(db, now, force = false) {
  if (inflight.has(db)) return inflight.get(db);
  const promise = advance(db, now, force).finally(() => inflight.delete(db));
  inflight.set(db, promise);
  return promise;
}
