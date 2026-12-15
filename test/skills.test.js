import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle, GRACE_MS, rollHero } from '../src/battle.js';
import { LOG_LIMIT, SWING_MS, skillEntry, bossSkills } from '../public/skills.js';
import { playerSkill, switchLanguage } from '../public/locale.js';
import { logHTML } from '../public/journal.js';

const now = 1_800_000_000_000;
const battle = (players = 1) => {
  const game = new Battle({}, now, () => 0.5);
  for (let i = 0; i < players; i++)
    game.join({ ...rollHero(), name: '夏夜' + i, skillName: '星焰審判' }, now);
  return game;
};

test('one in 100 outcomes per living player attack, with no duplicate roll within the same turn', () => {
  const game = battle();
  const h = [...game.party.values()][0];
  for (let i = 0; i < 100; i++) {
    const at = h.nextStrike;
    game.random = () => (i + 0.5) / 100;
    game.playerAttack(h, at);
    const damage = h.damage;
    assert.equal(h.nextStrike, at + SWING_MS);
    game.playerAttack(h, at);
    game.playerAttack(h, at + SWING_MS - 1);
    assert.equal(h.damage, damage);
  }
  assert.equal(game.skillLog.length, 1);
  const hit = game.skillLog[0];
  assert.equal(hit.who, h.id);
  assert.equal(hit.damage, 12);
  assert.equal(hit.skillName, '星焰審判');
  assert.equal(game.events.length, LOG_LIMIT);
  assert.ok(!game.events.some((e) => e.id === hit.id));
  game.rename(h.id, '星光', h.nextStrike, 'Moonlight');
  const saved = JSON.parse(JSON.stringify(game.saved));
  const restored = new Battle(saved, h.nextStrike);
  assert.equal(restored.skillLog[0].name, '夏夜0');
  assert.equal(restored.skillLog[0].skillName, '星焰審判');
});

test('the special replaces the ordinary hit and guards, fallen players and downtime have no rolls', () => {
  const game = battle(3);
  const [a, b, c] = game.party.values();
  const hp = game.hp;
  game.random = () => 0;
  game.playerAttack(a, a.nextStrike);
  game.playerAttack(b, b.nextStrike);
  assert.equal(game.skillLog.length, 2);
  assert.equal(game.skillLog[0].damage, 7440);
  assert.equal(hp - game.hp, 7440 * 2);
  game.random = () => {
    throw Error('ineligible attempt took a roll');
  };
  game.playerAttack(game.guards[0], now + 5000);
  c.reviveAt = now + 10000;
  c.hp = 0;
  game.playerAttack(c, now + 5000);
  game.downUntil = now + 30000;
  game.playerAttack(a, now + 5100);
  assert.equal(game.skillLog.length, 2);
});

test('area damage sums actual HP removed, and life drain reports damage even when healing differs', () => {
  const game = battle(5);
  const players = [...game.party.values()];
  players[0].hp = 1;
  game.spellIndex = 4;
  game.cast(now + GRACE_MS);
  const nova = game.skillLog[0];
  assert.equal(nova.type, 'nova');
  assert.equal(nova.hits, game.count);
  assert.equal(nova.damage, 1 + (game.count - 1) * 66);
  assert.equal(game.skillLog.length, 1);
  game.spellIndex = 1;
  game.hp = 6_000_000;
  game.cast(now + GRACE_MS + 4000);
  const drain = game.skillLog[0];
  const e = game.events.find((e) => e.id === drain.id);
  assert.equal(drain.type, 'drain');
  assert.equal(drain.damage, 34);
  assert.equal(e.value, 34 * 850);
  assert.equal(game.skillLog.length, 2);
});

test('only positive player and Dario skill hits enter the damage log, including after a restart', () => {
  const game = battle();
  for (const type of [
    'join',
    'attack',
    'critical',
    'death',
    'leave',
    'rename',
    'reserve',
    'revive',
    'victory',
    'rise',
    'rebirth',
  ]) {
    game.log(now, type, { value: 500, loss: 600 });
  }
  assert.equal(game.skillLog.length, 0);
  assert.equal(skillEntry({ type: 'heroSkill', value: 0 }), null);
  assert.equal(skillEntry({ type: 'drain', value: 1100, loss: 0 }), null);
  for (const type of Object.keys(bossSkills)) game.log(now, type, { value: 500, loss: 12 });
  const { skillLog, ...legacy } = game.saved;
  assert.deepEqual(new Battle(legacy, now).skillLog, skillLog);
  assert.equal(skillLog.length, 5);
  for (let i = 1; i <= 100; i++) game.log(now, 'heroSkill', { value: i });
  assert.equal(skillLog.length, LOG_LIMIT);
  assert.equal(skillLog.at(-1).damage, 101 - LOG_LIMIT);
});

test('class defaults follow locale, custom skill names stay intact, and the log escapes player input', () => {
  const h = { sprite: 0, skillName: '' };
  assert.equal(playerSkill(h), '曙光斬');
  switchLanguage();
  try {
    assert.equal(playerSkill(h), 'Dawn Slash');
    h.skillName = '星焰審判';
    assert.equal(playerSkill(h), '星焰審判');
    const hits = [
      { ...h, at: now, type: 'heroSkill', damage: 7440, name: '<img>', skillName: '<test>' },
      { at: now, type: 'attack', damage: 1 },
      { at: now, type: 'sweep', damage: 300, hits: 4 },
    ];
    const html = logHTML(hits, null, true);
    assert.equal((html.match(/class="event hit"/g) || []).length, 2);
    assert.doesNotMatch(html, /<img>|<test>/);
    assert.match(html, /&lt;test&gt;/);
    assert.match(html, /7,440/);
    assert.match(html, /We Must Pace the Frontier/);
  } finally {
    switchLanguage();
  }
  assert.equal(playerSkill(h), '星焰審判');
});
