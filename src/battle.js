const randomInt = (n) => Math.floor(Math.random() * n);
const randomUUID = () => crypto.randomUUID();
import { guardSlots, areaSkills, formationAngle, inSector } from '../public/formation.js';
import { LOG_LIMIT, SKILL_ODDS, SWING_MS, swingAge, skillEntry } from '../public/skills.js';

export const MAX_HP = 10_000_000;
export const REVIVE_MS = 15 * 60_000;
const REFRACTORY = 3 * 60_000;
const guards = ['里昂', '蓮娜', '奧里', '露露', '菲恩', '米菈', '影丸', '杏', '尤里', '莉亞', '洛克', '薇恩'];
const first = [
  '夜',
  '風',
  '銀',
  '月',
  '墨',
  '焰',
  '空',
  '雪',
  '幻',
  '海',
  '星',
  '曦',
  '金',
  '霧',
  '楓',
  '蒼',
  '赤',
  '暮',
  '雲',
  '琥',
  '冰',
  '光',
];
const last = [
  '之羽',
  '小狼',
  '行者',
  '之翼',
  '之心',
  '之牙',
  '之刃',
  '之歌',
  '之影',
  '之盾',
  '守望',
  '之音',
  '迴響',
  '之火',
  '之弦',
  '之痕',
  '之瞳',
  '之光',
];
export const skills = ['天雷降臨', '星火隕落', '極光破曉', '聖劍裁決'];

export function rollHero() {
  return {
    id: randomUUID(),
    sprite: randomInt(12),
    palette: randomInt(8),
    name: first[randomInt(first.length)] + last[randomInt(last.length)],
    skillName: '',
    hp: 100,
    reviveAt: 0,
    damage: 0,
  };
}

export const GOALS = [1_001, 5_000];
export const BREAKS = [12_000, 30_000];
export const GRACE_MS = 8_000;
export const ENGAGE_AT = 3;
const MAXIMA = [MAX_HP, 25_000_000];
const rotations = [
  ['sweep', 'drain', 'meteor', 'smash', 'nova'],
  ['meteor', 'nova', 'sweep', 'drain', 'nova', 'meteor', 'smash', 'sweep'],
];

export class Battle {
  constructor(saved = {}, now = Date.now(), random = Math.random) {
    this.random = random;
    this.phase = saved.phase || 1;
    this.round = saved.round || 1;
    this.downUntil = saved.downUntil || 0;
    this.hp = saved.hp ?? this.max;
    this.wounds = saved.wounds ?? 0;
    this.lastWound = saved.lastWound ?? 0;
    this.events = saved.events ?? [];
    this.skillLog = saved.skillLog ?? this.events.map(skillEntry).filter(Boolean);
    this.serial = this.events[0]?.id || 0;
    this.cooldowns = saved.cooldowns ?? {};
    this.party = new Map();
    this.changed = new Set();
    this.active = 0;
    this.nextSlot = guards.length;
    this.guards = guards.map((name, i) => ({
      id: 'g' + i,
      sprite: i,
      name,
      guard: true,
      slot: guardSlots.indexOf(i),
      palette: 0,
      hp: 100,
      reviveAt: 0,
    }));
    this.nextSpell = now + 2800;
    this.nextHit = now;
    this.spellIndex = 0;
    this.pathTime = saved.pathTime ?? now % 33000;
    this.pathStart = now;
    this.pace = this.downUntil ? 0 : 0.56;
    if (!this.events.length && !this.downUntil) {
      for (let t = now - 7500; t < now; t += 1500) this.attack(t);
    }
    if (!saved.hydrate) this.checkPhase(now);
  }
  pick(n) {
    return Math.floor(this.random() * n);
  }
  get count() {
    return this.guards.length + this.party.size;
  }
  get heroes() {
    return [...this.guards, ...this.party.values()];
  }
  get max() {
    return MAXIMA[this.phase - 1];
  }
  get goal() {
    return GOALS[this.phase - 1];
  }
  get mood() {
    if (this.downUntil) return 'down';
    if (this.active < ENGAGE_AT) return 'idle';
    return this.phase === 2 ? 'rage' : 'battle';
  }
  route(now) {
    return (this.pathTime + (now - this.pathStart) * this.pace) % 33000;
  }
  changePace(now) {
    const pace = { down: 0, idle: 0.56, battle: 1, rage: 1.34 }[this.mood];
    if (this.pace === pace) return;
    this.pathTime = this.route(now);
    this.pathStart = now;
    this.pace = pace;
    if (pace >= 1) this.nextSpell = now + (this.phase === 2 ? 1400 : 2100);
  }
  get saved() {
    const { hp, wounds, lastWound, events, skillLog, cooldowns, phase, round, downUntil, pathTime } = this;
    return { hp, wounds, lastWound, events, skillLog, cooldowns, phase, round, downUntil, pathTime };
  }
  log(at, type, fields = {}) {
    const event = { id: ++this.serial, at, type, ...fields };
    this.events.unshift(event);
    if (this.events.length > LOG_LIMIT) this.events.length = LOG_LIMIT;
    const entry = skillEntry(event);
    if (entry) {
      this.skillLog.unshift(entry);
      if (this.skillLog.length > LOG_LIMIT) this.skillLog.length = LOG_LIMIT;
    }
  }
  upcoming(now) {
    const upcoming = [];
    let target = this.count < 13 ? 13 : 5 * (Math.floor(this.count / 5) + 1);
    while (upcoming.length < 5) {
      const index = target === 13 ? 0 : target / 5 - 2;
      if (!(this.cooldowns[target] > now)) {
        upcoming.push({ target, skill: index % skills.length, name: skills[index % skills.length] });
      }
      target = target === 13 ? 15 : target + 5;
    }
    return upcoming;
  }
  checkPhase(now) {
    // Recovery and the next round are deadlines, including across a server restart.
    if (this.downUntil && now >= this.downUntil) {
      this.downUntil = 0;
      if (this.phase === 2) {
        this.round++;
        this.phase = 1;
      } else this.phase = 2;
      this.hp = this.max;
      this.spellIndex = 0;
      this.lastWound = 0;
      this.nextHit = now + 900;
      for (const h of this.party.values()) this.scheduleStrike(h, now);
      this.log(now, 'rise', { phase: this.phase, round: this.round });
    }
    // This is the only path to zero HP. Guards, spectators and fallen players
    // never contribute to the final blow, even on a milestone or a reconnect.
    if (!this.downUntil && this.active >= this.goal) {
      const value = this.hp;
      this.hp = 0;
      this.downUntil = now + BREAKS[this.phase - 1];
      this.log(now, 'victory', { phase: this.phase, round: this.round, active: this.active, value });
    }
    this.changePace(now);
  }
  join(profile, now) {
    if (this.party.has(profile.id)) return;
    const next = this.upcoming(now)[0];
    const hero = { skillName: '', ...profile, slot: this.nextSlot++ };
    this.scheduleStrike(hero, now + 350);
    hero.protectedUntil ??= now + GRACE_MS;
    this.party.set(hero.id, hero);
    this.changed.add(hero.id);
    if (hero.reviveAt && hero.reviveAt <= now) this.revive(hero, now);
    else if (!hero.reviveAt) this.active++;
    this.log(now, 'join', { who: hero.id, name: hero.name, sprite: hero.sprite, waiting: !!hero.reviveAt });
    this.checkPhase(now);
    if (!this.downUntil && next.target === this.count) {
      this.cooldowns[this.count] = now + REFRACTORY;
      const idle = this.mood === 'idle';
      const value = Math.min(
        this.hp - 1,
        idle
          ? 25 + this.pick(21)
          : Math.round(this.max * (0.004 + 0.024 * Math.sqrt(this.active / this.goal))) + this.pick(6000),
      );
      this.wounds++;
      if (!idle) this.lastWound = now;
      this.hp -= value;
      this.log(now, 'critical', { ...next, value, idle });
      this.sustain(now);
    }
  }
  rename(id, name, now, skillName) {
    const h = this.party.get(id);
    if (!h) return;
    const nextName = name ?? h.name,
      nextSkill = skillName ?? h.skillName;
    if (h.name === nextName && h.skillName === nextSkill) return;
    h.name = nextName;
    h.skillName = nextSkill;
    this.changed.add(id);
    this.log(now, 'rename', { who: id, name: h.name, sprite: h.sprite });
  }
  leave(id, now) {
    const hero = this.party.get(id);
    if (!hero) return;
    this.party.delete(id);
    this.changed.add(id);
    if (!hero.reviveAt) this.active--;
    this.log(now, 'leave', { who: id, name: hero.name, sprite: hero.sprite });
    this.changePace(now);
  }
  sustain(now) {
    if (!this.downUntil && this.hp < this.max * 0.12) {
      this.heal(now, 'rebirth', Math.floor(this.max * (0.17 + 0.37 * (1 - this.active / this.goal))));
    }
  }
  heal(now, type, amount, details = {}) {
    if (this.downUntil) return;
    const value = Math.min(this.max - this.hp, amount);
    this.hp += value;
    if (value > 0 || type === 'drain') this.log(now, type, { value, ...details });
  }
  revive(h, now) {
    h.reviveAt = 0;
    h.hp = 100;
    h.protectedUntil = now + GRACE_MS;
    this.scheduleStrike(h, now + 350);
    this.active++;
    this.changed.add(h.id);
    this.log(now, 'revive', { who: h.id, name: h.name, sprite: h.sprite });
  }
  attack(now) {
    const h = this.guards[this.pick(this.guards.length)];
    const idle = this.mood === 'idle';
    if (idle) this.hp = Math.min(this.max, this.hp + Math.max(16, Math.ceil((this.max - this.hp) * 0.035)));
    const value = Math.min(this.hp - 1, idle ? 1 + this.pick(3) : 620 + this.pick(1230));
    this.hp -= value;
    this.log(now, 'attack', { who: h.id, name: h.name, sprite: h.sprite, value, idle });
    this.sustain(now);
  }
  scheduleStrike(hero, now) {
    hero.nextStrike = now + SWING_MS - swingAge(hero.slot, now);
  }
  playerAttack(h, now) {
    if (this.downUntil || h.guard || h.reviveAt || h.hp <= 0 || now < h.nextStrike) return;
    // Only one roll per living player per turn, irrespective of tabs or frame rate.
    const at = Math.max(h.nextStrike, now - 350);
    this.scheduleStrike(h, now);
    const special = this.pick(SKILL_ODDS) === 0;
    const idle = this.mood === 'idle';
    const base = idle ? 1 + this.pick(3) : 62 + this.pick(39);
    const value = Math.min(this.hp - 1, special ? base * (idle ? 12 : 120) : base);
    this.hp -= value;
    h.damage += value;
    if (special) {
      this.log(at, 'heroSkill', {
        who: h.id,
        name: h.name,
        sprite: h.sprite,
        skillName: h.skillName,
        value,
        idle,
      });
    } else if (this.active <= 3) {
      this.log(at, 'attack', { who: h.id, name: h.name, sprite: h.sprite, value, idle });
    }
    this.sustain(now);
  }
  cast(now) {
    if (this.downUntil || this.active < ENGAGE_AT) return;
    const rage = this.phase === 2;
    const living = this.heroes.filter((h) => !h.reviveAt && (h.guard || h.protectedUntil <= now));
    const players = living.filter((h) => !h.guard);
    const pool = players.length ? players : this.guards;
    const focus = pool[this.pick(pool.length)];
    const rotation = rotations[this.phase - 1];
    const type = rotation[this.spellIndex++ % rotation.length];
    let targets = [focus];
    const direction = formationAngle(focus.slot, now);
    const halfWidth = Math.PI * (rage ? 0.55 : 0.34);
    let damage;
    if (type === 'sweep') {
      targets = living.filter((h) => inSector(h.slot, now, direction, halfWidth));
      damage = rage ? 145 : 78;
    } else if (type === 'nova') {
      targets = living;
      damage = rage ? 88 : 54;
    } else if (type === 'meteor') {
      // Independent impact circles, always including an unprotected player when possible.
      const rest = living.filter((h) => h !== focus);
      const marks = Math.min(living.length, (rage ? 6 : 3) + Math.ceil(players.length * (rage ? 0.22 : 0.1)));
      while (targets.length < marks) {
        const index = this.pick(rest.length);
        targets.push(rest[index]);
        rest[index] = rest[rest.length - 1];
        rest.pop();
      }
      damage = rage ? 175 : 110;
    } else damage = type === 'smash' ? 150 : rage ? 116 : 72;
    const deaths = [];
    let loss = 0;
    for (const h of targets) {
      const hit = Math.min(h.hp, damage + this.pick(rage ? 29 : 25));
      loss += hit;
      h.hp -= hit;
      this.changed.add(h.id);
      if (h.hp === 0) {
        if (h.guard) h.hp = 100;
        else {
          h.reviveAt = now + REVIVE_MS;
          h.protectedUntil = 0;
          this.active--;
        }
        deaths.push(h);
      }
    }
    if (areaSkills.includes(type)) {
      this.log(now, type, {
        direction,
        halfWidth,
        damage,
        loss,
        hits: targets.length,
        kills: deaths.filter((h) => !h.guard).length,
        rage,
        marks: type === 'meteor' ? targets.slice(0, 16).map((h) => h.id) : undefined,
      });
    } else {
      const target = { who: focus.id, name: focus.name, sprite: focus.sprite, loss };
      if (type === 'drain') this.heal(now, 'drain', loss * (rage ? 1600 : 850), target);
      else this.log(now, type, target);
    }
    // Large attacks have one aggregate entry. The roster still records every casualty.
    if (deaths.length <= 12) {
      for (const h of deaths)
        this.log(now, h.guard ? 'reserve' : 'death', { who: h.id, name: h.name, sprite: h.sprite });
    }
    this.changePace(now);
  }
  tick(now) {
    for (const h of this.party.values()) {
      if (h.reviveAt && h.reviveAt <= now) this.revive(h, now);
    }
    for (const [key, until] of Object.entries(this.cooldowns)) {
      if (until <= now) delete this.cooldowns[key];
    }
    this.checkPhase(now);
    if (this.downUntil) return;
    for (const h of this.party.values()) if (now >= h.nextStrike) this.playerAttack(h, now);
    if (now >= this.nextHit) {
      this.nextHit = now + 1150 + this.pick(720);
      this.attack(now);
    }
    if (this.active >= ENGAGE_AT && now >= this.nextSpell) {
      this.cast(now);
      this.nextSpell = now + (this.phase === 2 ? 1900 + this.pick(700) : 3500 + this.pick(1350));
    }
  }
}
