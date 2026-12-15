import { drawDario, terrain, ready, sprite, buffer, miniature } from './characters.js';
import { skillPopup } from './skill-effects.js';
import { swingAge } from './skills.js';
import { t as tr, job, displayName, playerSkill } from './locale.js';
import { formationAngle, areaSkills } from './formation.js';
import { castEffect, drawAura, drawTaunt } from './effects.js';
import { cameraFrame, patrol, channel, drawMap, drawPetals, sigil } from './field.js';
const PI = Math.PI,
  TAU = PI * 2,
  floor = Math.floor,
  sin = Math.sin;
const clamp = (a, b, v) => Math.max(a, Math.min(b, v));
const rand = (n) => ((sin(n * 326.56 + 999.42) * 14576.432) % 1) * 0.5 + 0.5;
const fmt = (n) => n.toLocaleString('en-US');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const skillColors = ['#87dfff', '#ff8832', '#9bf9cb', '#fff490'];
const pix = (c, x, y, w, h, color) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
function glow(c, x, y, r, color, alpha = 1) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
function spark(c, x, y, r, color) {
  const u = Math.max(1, floor(r / 10));
  pix(c, x - u, y - r, u * 2, r * 2, color);
  pix(c, x - r, y - u, r * 2, u * 2, color);
  pix(c, x - u * 2, y - r * 0.55, 4 * u, r * 1.1, color);
  pix(c, x - r * 0.55, y - u * 2, r * 1.1, 4 * u, color);
  pix(c, x - u * 3, y - u * 3, 6 * u, 6 * u, '#fffdd9');
  pix(c, x - u, y - u, 2 * u, 2 * u, '#fff');
}
function burst(c, x, y, progress, size, color) {
  if (progress < 0 || progress > 1) return;
  const length = size * (1 - progress);
  glow(c, x, y, length * 0.75, color, 0.66);
  for (let n = 0; n < 13; n++) {
    const a = TAU * rand(n + 2.9);
    const d = progress * size * (0.4 + rand(n + 9) * 0.75);
    const w = length * (0.02 + rand(n) * 0.075);
    pix(c, x + Math.cos(a) * d, y + sin(a) * d + size * 0.32 * progress ** 2, w, w, n % 3 ? color : '#fff');
  }
  if (progress < 0.52) spark(c, x, y, length * 0.29, color);
}
function ellipse(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  c.fill();
}
function label(c, msg, x, y, size, color, edge = '#230f27', font = 'Arcade') {
  c.save();
  c.font = size + 'px ' + font + ',monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(3, size * 0.26);
  c.strokeStyle = edge;
  c.fillStyle = color;
  x = Math.round(x);
  y = Math.round(y);
  c.strokeText(msg, x, y + 2);
  c.strokeText(msg, x, y);
  c.fillText(msg, x, y);
  c.restore();
}
function strike(c, x, y, angle, r, progress, light) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const a = progress * PI * 0.95;
  c.beginPath();
  c.arc(0, 0, r, -1.7, a - 1.7);
  c.arc(0, 0, r * 0.79, a - 1.7, -1.7, true);
  c.fillStyle = light + 'ad';
  c.fill();
  c.strokeStyle = '#ffffed';
  c.lineWidth = 2;
  c.stroke();
  c.restore();
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.style.visibility = 'hidden';
    this.c = canvas.getContext('2d', { alpha: false });
    this.info = document.querySelector('#hover');
    this.list = [];
    this.fighters = [];
    this.world = { time: 0, route: 0, pace: 0, mood: 'idle', phase: 1 };
    this.crowd = [];
    this.idleAt = Date.now();
    this.events = [];
    this.fallen = new Map();
    this.off = this.targetOff = 0;
    this.focus = 0;
    this.camera = { x: 0, y: 0, s: 1 };
    this.selection = null;
    this.lastFrame = 0;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener('pointermove', (e) => this.select(e));
    canvas.addEventListener('pointerdown', (e) => this.select(e));
    canvas.addEventListener('pointerleave', () => this.unselect());
    ready.then(() =>
      requestAnimationFrame((t) => {
        this.animate(t);
        canvas.style.visibility = 'visible';
      }),
    );
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const ratio = Math.min(1.5, devicePixelRatio);
    this.crowdLayers = null;
    this.dpr = ratio;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.c.imageSmoothingEnabled = false;
    this.hud =
      document.querySelector('.gauge').getBoundingClientRect().bottom -
      this.canvas.getBoundingClientRect().top;
  }

  select(e) {
    const rect = this.canvas.getBoundingClientRect(),
      { x, y, s } = this.camera;
    const px = (e.clientX - rect.left - x) / s,
      py = (e.clientY - rect.top - y) / s;
    const found = this.fighters.findLast(
      (h) => Math.abs(h.x - px) < h.size * 0.52 && py < h.y + 5 && py > h.y - h.size,
    );
    if (!found) return this.unselect();
    this.selection = found.h.id;
    this.info.textContent =
      displayName(found.h) +
      ' · ' +
      job(found.h) +
      '  ' +
      found.h.hp +
      ' HP' +
      (found.h.guard ? tr('  守衛', '  Guard') : '');
    this.canvas.style.cursor = 'pointer';
    this.info.hidden = false;
  }

  unselect() {
    this.selection = null;
    this.info.hidden = true;
    this.canvas.style.cursor = '';
  }

  sync(world, recent) {
    this.targetOff = world.time - Date.now();
    if (!this.list.length || Math.abs(this.targetOff - this.off) > 2000) this.off = this.targetOff;
    if (world.mood === 'idle' && this.world.mood !== 'idle') this.idleAt = world.time;
    const justWon = world.downUntil && !this.world.downUntil;
    this.world = {
      time: world.time,
      phase: world.phase,
      route: world.route,
      pace: world.pace,
      mood: world.mood,
      downUntil: world.downUntil,
    };
    this.me = world.me;
    this.lastWound = world.lastWound;
    // Only the newest spell and combo can be on screen during a mass arrival.
    const drawn = new Set();
    this.events = world.log.filter((e) => {
      if (world.time - e.at >= 4300) return false;
      if (e.type === 'critical' || areaSkills.includes(e.type)) {
        if (drawn.has(e.type)) return false;
        drawn.add(e.type);
      }
      return true;
    });
    // Give a cast time to land before another player's popup replaces it.
    // The local player's cast always has priority over a crowd.
    const hits = this.events.filter((e) => e.type === 'heroSkill' && world.time - e.at < 1900);
    const mine = hits.find((e) => e.who === world.me);
    if (world.downUntil) this.featured = null;
    else if (mine) this.featured = mine;
    else if (!this.featured || world.time - this.featured.at >= 1750) this.featured = hits[0];
    const living = world.heroes.filter((h) => !h.reviveAt);
    const focus = new Set([
      world.me,
      this.featured?.who,
      ...this.events.filter((e) => ['smash', 'drain', 'attack'].includes(e.type)).map((e) => e.who),
    ]);
    for (const e of this.events) for (const id of e.marks || []) focus.add(id);
    const previous = this.crowd;
    this.list = [];
    this.crowd = [];
    for (const h of living) {
      if (this.list.length < 60 || focus.has(h.id)) this.list.push(h);
      else this.crowd.push(h);
    }
    // Aggregate mass-death logs still carry individual timestamps in the roster.
    const current = new Map(world.heroes.map((h) => [h.id, h]));
    for (const fig of this.fighters) {
      const hero = current.get(fig.h.id);
      if (hero?.reviveAt && !this.fallen.has(hero.id)) {
        this.fallen.set(hero.id, { ...fig, at: world.time });
        if (hero.id === this.me) this.track(false);
      }
    }
    if (justWon) this.track(false);
    if (previous.length !== this.crowd.length || this.crowd.some((h, i) => h.id !== previous[i].id))
      this.crowdDirty = true;
    if (this.selection && !this.list.some((h) => h.id === this.selection && !h.reviveAt)) this.unselect();
  }

  track(on) {
    this.focus = on ? Date.now() + 8200 : 0;
    document.querySelector('#back').hidden = !on;
    this.canvas.parentElement.classList.toggle('tracking', on);
  }

  // Keep one miniature per distant hero. Rasterize once per roster update,
  // then move three ranks as layers instead of updating 5,000 actors per frame.
  drawCrowd(view, t) {
    if (!this.crowd.length) return;
    const { bx, by, size, w, h } = view;
    if (!this.crowdLayers || this.crowdDirty) {
      const width = Math.round(Math.min(1400, w));
      const height = Math.round((width * h) / w);
      const layers = this.crowdLayers ?? Array.from({ length: 3 }, () => buffer(width, height));
      for (const c of layers) {
        c.clearRect(0, 0, width, height);
        c.imageSmoothingEnabled = false;
      }
      this.crowdDirty = false;
      const side = clamp(5, 24, Math.round(Math.sqrt((width * height * 0.71) / this.crowd.length)));
      for (const hero of this.crowd) {
        const a = hero.slot * 2.39996;
        const r = Math.sqrt(0.15 + 0.85 * rand(hero.slot * 1.33));
        const x = width * (0.5 + 0.452 * r * Math.cos(a));
        const y = height * (0.5 + 0.401 * r * Math.sin(a));
        const small = side < 18;
        const sw = small ? Math.round(side * 0.81) : side;
        layers[hero.slot % 3].drawImage(
          small ? miniature(hero) : sprite(hero),
          Math.round(x - sw / 2),
          Math.round(y - side),
          sw,
          side,
        );
      }
      this.crowdLayers = layers;
    }
    const space = h - this.hud;
    this.c.save();
    this.c.globalAlpha = 0.9;
    this.crowdLayers.forEach((layer, i) => {
      const bob = reduced.matches ? 0 : Math.sin(t * 0.006 + i * 2.5) * size * 0.019;
      this.c.drawImage(
        layer.canvas,
        Math.round(bx - w * 0.5 + bob),
        Math.round(by - size * 0.24 - space * 0.47 + bob),
        w,
        space * 0.94,
      );
    });
    this.c.restore();
  }

  layout(t, view) {
    const { w, h, bx, by, size: boss } = view;
    const people = this.list.filter((h) => !h.reviveAt);
    const result = [];
    const space = h - this.hud;
    const unit = Math.min(space * 0.114, w * 0.092);
    const unitScale = clamp(0.48, 1, Math.sqrt(24 / people.length));
    const speed = view.speed;

    const actionTime = reduced.matches ? 0 : t;

    for (const hero of people) {
      const slot = hero.slot;
      const seed = slot * 1.9471;
      const close = [0, 3, 5].includes(hero.sprite >> 1);
      const active = this.events.find(
        (e) => (e.type === 'attack' || e.type === 'heroSkill') && e.who === hero.id,
      );
      const attackAge = active ? t - active.at : Infinity;
      const period = 3280 + rand(seed + 1) * 1490;
      const cycle = hero.guard ? (actionTime + period * rand(seed + 3)) % period : swingAge(slot, actionTime);
      const phase = attackAge < 1160 ? attackAge : cycle;
      const size = Math.round(unit * unitScale * (hero.guard ? 1 : 1.12));
      const angle = formationAngle(slot, actionTime);
      const radius =
        (close ? 0.702 : 0.989) + 0.076 * sin(actionTime * 0.00181 + seed) - (slot >= 12 ? 0.088 : 0);
      const rx = Math.min(w * 0.345, space * 1.047);
      const ry = space * 0.362;
      const mx = Math.cos(angle),
        my = sin(angle);
      // Each fighter chases a slightly older point on the boss's path.
      const chase = patrol(view.at - (close ? 180 : 320) - rand(seed) * 532);
      const lagX = clamp(-w * 0.135, w * 0.135, view.x(chase.x) - bx),
        lagY = view.y(chase.y) - by;
      const moving = Math.min(1, speed / 98);
      const stride = actionTime * 0.013 + seed;
      let x = bx + mx * rx * radius + lagX;
      let baseY = by - boss * 0.224 + my * ry * (radius * 0.68 + 0.32) + lagY;
      // A sprinting group narrows at the bridge; stragglers leap the shallows.
      const worldX = x / view.sx + view.left;
      const throat = clamp(0, 1, (200 - Math.abs(worldX - 798)) / 134);
      const cross = clamp(0, 1, (290 - Math.abs(view.ground.x - 798)) / 165);
      baseY += (view.y(433) - baseY) * throat * cross * 0.56;
      const spaceY = clamp(this.hud + size + 17, h - size * 0.32, baseY);
      baseY = spaceY;
      const bank = channel(baseY / view.sy + view.top);
      const inWater = (baseY < view.y(388) || baseY > view.y(472)) && Math.abs(worldX - bank.x) < bank.r + 8;
      const flight = (age) => (close && age > 135 && age < 833 ? sin((PI * (age - 135)) / 698) ** 1.44 : 0);
      const leap = this.world.downUntil ? 0 : Math.max(flight(cycle), flight(attackAge));
      const windup = phase < 135 ? sin((phase / 135) * PI) : 0;
      const advance = this.world.downUntil ? 0 : Math.max(flight(cycle) * 0.76, flight(attackAge) * 0.95);
      const dx = x - bx,
        dy = baseY - by + boss * 0.215;
      const distance = Math.hypot(dx, dy * 1.35) || 1;
      const reach = clamp(0, 0.95, 1 - (boss * 0.38) / distance);
      x -= dx * advance * reach;
      baseY -= dy * advance * reach;
      x = clamp(size * 0.63, w - size * 0.63, x);
      const hop =
        leap * size * 0.88 +
        Math.abs(sin(stride)) * size * (0.037 + 0.095 * moving) +
        (inWater ? size * 0.19 * Math.abs(sin(stride * 0.48)) : 0);
      // Move the rear line around the high part of the boss silhouette.
      const cover = clamp(0, 1, 1 - Math.abs(x - bx) / (0.42 * boss + size * 0.5));
      const back = clamp(0, 1, ((by - baseY) / boss - 0.39) * 3.9);
      baseY = Math.max(
        this.hud + size + 10,
        baseY - back * cover * Math.max(0, baseY - hop - (by - boss * 1.04)),
      );
      const y = Math.max(this.hud + size + 10, baseY - hop);
      const dir = x < bx ? 1 : -1;
      const entered = this.events.find((e) => ['join', 'revive'].includes(e.type) && e.who === hero.id);
      const arrival = entered ? clamp(0, 1, (t - entered.at) / 820) : 1;
      result.push({
        h: hero,
        seed,
        x,
        y,
        baseY,
        size,
        phase,
        dir,
        slot,
        leap,
        windup,
        close,
        arrival,
        inWater,
        moving,
        stride,
      });
    }
    // Push neighboring sprites apart in screen space while maintaining their
    // foot positions and the depth order of the field.
    for (let pass = 0; pass < 3 && result.length < 95; pass++) {
      for (let i = 0; i < result.length; i++) {
        const a = result[i];
        for (let k = 0; k < i; k++) {
          const b = result[k];
          const gap = (a.size + b.size) * 0.49;
          const dx = a.x - b.x,
            dy = (a.y - b.y) * 0.88;
          const dist = Math.hypot(dx, dy);
          if (dist >= gap) continue;
          const nudge = (gap - dist) * 0.45;
          const xx = nudge * (dist === 0 ? 1 : dx / dist),
            yy = nudge * (dist === 0 ? 0 : dy / dist);
          for (const [fighter, dir] of [
            [a, 1],
            [b, -1],
          ]) {
            fighter.x = clamp(fighter.size * 0.56, w - fighter.size * 0.56, fighter.x + xx * dir);
            const adj =
              clamp(this.hud + fighter.size + 8, h - fighter.size * 0.22, fighter.baseY + yy * dir) -
              fighter.baseY;
            fighter.baseY += adj;
            fighter.y += adj;
          }
        }
      }
    }
    this.fighters = result.sort((a, b) => a.baseY - b.baseY);
  }

  footstep(fig, t) {
    const { c } = this;
    const { x, baseY: y, size, inWater, dir, seed, moving } = fig;
    ellipse(c, x - size * 0.055, y + size * 0.015, size * 0.425, size * 0.143, '#10271d75');
    ellipse(c, x, y, size * 0.272, size * 0.079, '#12201976');
    if (reduced.matches) return;
    if (inWater) {
      for (let k = 0; k < 2; k++) {
        const p = (t / 750 + seed + 0.5 * k) % 1;
        c.lineWidth = 1.6;
        c.strokeStyle = '#d3fbff';
        c.globalAlpha = 1 - p;
        c.beginPath();
        c.ellipse(x, y, size * (0.21 + p * 0.53), size * (0.038 + p * 0.2), 0, 0, TAU);
        c.stroke();
      }
      c.globalAlpha = 1;
    } else {
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.0028 + i * 0.27 + seed) % 1;
        const side = (1 - p) * size * 0.094;
        c.globalAlpha = 0.68 * (1 - p);
        pix(
          c,
          x - dir * (size * (0.17 + p * (0.18 + moving * 0.32))),
          y - size * 0.17 * p + sin(i * 21 + seed) * size * 0.09,
          side,
          side,
          i % 2 ? '#ffe4a1' : '#fff5cf',
        );
      }
      c.globalAlpha = 1;
    }
  }

  hero(fig, t) {
    const { c } = this;
    const { x, y, h, baseY, size, dir, leap, windup, arrival } = fig;
    const drawSize = size * (0.8 + 0.2 * arrival);
    const isMe = h.id === this.me;
    c.save();

    if (isMe) {
      c.strokeStyle = '#ffdf5d';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(x, baseY + 1, size * (0.56 + 0.05 * sin(t * 0.006)), size * 0.145, 0, 0, TAU);
      c.stroke();
      glow(c, x, baseY, size * 0.69, '#ffb631', 0.32);
    }
    if (arrival < 1) {
      glow(c, x, y - size * 0.6, size * 1.6, '#fff9a9', 1 - arrival);
      burst(c, x, y - size * 0.6, arrival, size * 1.8, '#fff7ad');
    }
    c.save();
    c.globalAlpha = arrival;
    c.translate(Math.round(x), Math.round(y - (1 - arrival) * size * 0.5));
    c.scale(dir, 1);
    c.rotate(leap * 0.22 - windup * 0.16 + 0.043 * sin(fig.stride));
    const img = sprite(h);
    const width = Math.round((drawSize * img.width) / img.height);
    c.drawImage(img, -Math.round(width / 2), -Math.round(drawSize), width, drawSize);
    c.restore();
    const barW = Math.round(size * 0.57),
      barH = Math.max(2, Math.round(size * 0.052));
    const bx = Math.round(x - barW / 2),
      barY = Math.round(y + size * 0.09);
    pix(c, bx - 2, barY - 2, barW + 4, barH + 4, '#0d0b1a');
    pix(c, bx, barY, barW, barH, '#4b303c');
    pix(c, bx, barY, (barW * h.hp) / 100, barH, h.hp < 26 ? '#ff5b54' : '#43ee86');
    pix(c, bx, barY, (barW * h.hp) / 100, 1, h.hp < 26 ? '#ffb55e' : '#beff95');
    if (isMe) {
      const focused = this.focus > 0;
      const arrowY = y - size - 13 + 3 * sin(t * 0.006);
      for (let i = 0; i < 4; i++)
        pix(c, x - (4 - i) * 2, arrowY + i * 2, (4 - i) * 4, 2, i === 0 ? '#ffffb0' : '#ffca38');
      if (focused) {
        const font = Math.min(16, Math.floor(this.w / (this.camera.s * (h.name.length + 1))));
        const pad = Math.min(this.w * 0.49, Array.from(h.name).length * font * this.camera.s * 0.5 + 6);
        const safeX =
          (clamp(pad, this.w - pad, x * this.camera.s + this.camera.x) - this.camera.x) / this.camera.s;
        label(c, h.name, safeX, arrowY - 14, font, '#ffe05b', '#210e2b', 'Pixel');
      }
    }
    if (this.selection === h.id) {
      const camera = this.camera;
      const margin = this.info.offsetWidth / 2 + 4;
      this.info.style.left = clamp(margin, this.w - margin, x * camera.s + camera.x) + 'px';
      this.info.style.top = (y - size) * camera.s + camera.y - 18 + 'px';
    }
    c.restore();
  }

  magic(fig, t, bx, by, bh) {
    const { c } = this;
    const { x, y, dir, phase, slot, size, close, h, seed } = fig;
    const tx = bx - dir * bh * (0.123 + rand(slot + 552) * 0.103),
      ty = by - bh * (0.15 + rand(seed + 20.4) * 0.34);
    const color = ['#fff6ba', '#70e9ff', '#a9ff71', '#f59aff', '#fff58b', '#ffab58'][h.sprite >> 1];
    if (close) {
      const s = (phase - 311) / 326;
      if (s >= 0 && s <= 1) {
        const aim = Math.atan2(by - bh * 0.35 - y + size * 0.34, bx - x);
        const ax = x + Math.cos(aim) * size * 0.86,
          ay = y - size * 0.42 + Math.sin(aim) * size * 0.8;
        strike(c, x + Math.cos(aim) * size * 0.24, y - size * 0.48, aim, size * 0.82, s, color);
        burst(c, ax, ay, s, size * 0.74, color);
      }
      return;
    }
    const p = (phase - 86) / 470;
    if (p < 0 || p > 1.75) return;
    const sx = x + dir * size * 0.31,
      sy = y - size * 0.6;
    if (p < 0.58) glow(c, sx, sy, size * 0.45, color, 0.55);
    if (p <= 1) {
      const arc = (u) => sy + (ty - sy) * u - size * 2.07 * u * (1 - u);
      const r = clamp(4, 11, size * 0.119);
      c.save();
      const arrow = h.sprite >> 1 === 2;
      if (arrow) {
        c.translate(sx + (tx - sx) * p, arc(p));
        c.rotate(Math.atan2(arc(p + 0.05) - arc(p), 0.05 * (tx - sx)));
        pix(c, -r * 5, -2, r * 5, 4, '#284421');
        pix(c, -r * 5, -1, r * 5, 2, '#fffbaf');
        pix(c, -r * 5, -3, r * 1.4, 6, color);
        spark(c, 0, 0, r, color);
      } else {
        for (let j = 0; j < 22; j++) {
          const u = p - j * 0.011;
          if (u < 0) break;
          const mx = sx + (tx - sx) * u;
          const my = arc(u);
          const side = (1 - j / 22) * r;
          if (!j) {
            glow(c, mx, my, r * 4, color, 0.65);
            spark(c, mx, my, r * 1.78, color);
          } else {
            c.globalAlpha = (1 - j / 23) * 0.92;
            pix(c, mx - side / 2, my - side / 2, side, side, j < 5 ? '#fffce6' : color);
            if (j % 3 === 1) pix(c, mx, my + sin(j * seed + t * 0.008) * 10, 3, 3, color);
          }
        }
      }
      c.restore();
    }
    burst(c, tx, ty, (p - 1) / 0.75, size * 1.3, color);
  }

  signature(t, view) {
    const e = this.featured;
    if (!e) return;
    const age = t - e.at;
    if (age < 0 || age >= 2050) return;
    const { c, focus } = this;
    const { bx, by, size, w } = view;
    const actor = this.fighters.find((f) => f.h.id === e.who) ?? this.fallen.get(e.who);
    const compact = w < 620;
    const impactY = by - size * 0.36;
    // Trace a scarlet arc from the casting hero to the point of impact.
    if (actor && age < 850) {
      const u = clamp(0, 1, age / 530);
      const sx = actor.x,
        sy = actor.y - actor.size * 0.52;
      c.save();
      for (let j = 20; j >= 0; j--) {
        const f = u - j * 0.019;
        if (f < 0) continue;
        const x = sx + (bx - sx) * f,
          y = sy + (impactY - sy) * f - size * 0.94 * f * (1 - f);
        const r = size * 0.061 * (1 - j / 22);
        c.globalAlpha = clamp(0, 1, (850 - age) / 300) * (1 - j / 22);
        pix(c, x - r * 0.5, y - r * 0.5, r, r, j > 6 ? '#fa2245' : '#ffaf4b');
        if (!j) spark(c, x, y, r * 1.6, '#ff3453');
      }
      c.restore();
    }
    if (age < 480) return;
    const p = (age - 480) / 1570;
    burst(c, bx, impactY, p * 2.5, size * 0.81, '#ff374f');
    if (focus) return;
    const y = by - size * (0.055 + 0.19 * (1 - (1 - p) ** 2));
    const font = clamp(
      compact ? 19 : 22,
      40,
      Math.round(size * 0.156 * (1 + 0.13 * sin(Math.min(1, p * 5) * PI))),
    );
    c.save();
    c.globalAlpha = clamp(0, 1, (1 - p) * 4);
    skillPopup(c, bx, y, font, playerSkill(e), e.value, Math.min(w * 0.79, size * 2.22));
    c.restore();
  }

  bossEffect(e, age, bx, by, size) {
    const { c, w, h } = this;
    const side = e.id % 2 ? 1 : -1;
    const large = e.type === 'critical';
    const victim = this.fighters.find((f) => f.h.id === e.who) ?? this.fallen.get(e.who);
    const tx = victim?.x ?? bx + side * size * 0.47,
      ty = victim?.baseY ?? by;
    const compact = w < 680;
    const font = clamp(compact ? 10 : 14, compact ? 12 : 22, size * 0.088);
    const number = (amount, x, y, start, scale, fill, span = 1900) => {
      if (this.focus) return;
      const p = (age - start) / span;
      if (p < 0 || p > 1) return;
      c.globalAlpha = clamp(0, 1, (1 - p) * 4.5);
      const jump = (1 - (1 - p) ** 2) * size * 0.245;
      const fontsize = Math.round(font * scale * (1 + 0.14 * sin(clamp(0, 1, p * 5) * PI)));
      const limit = amount.length * fontsize * 0.5 + 8;
      if ((y - jump) * this.camera.s + this.camera.y > this.hud + fontsize) {
        label(c, amount, clamp(limit, w - limit, x), y - jump, fontsize, fill);
      }
      c.globalAlpha = 1;
    };
    if (e.type === 'attack') {
      age -= 450;
      const sx = bx + size * 0.19 * side;
      const sy = by - size * (0.685 + rand(e.id) * 0.063);
      if (e.idle || e.value < 2) {
        number('−' + fmt(e.value), sx + side * size * 0.35, sy, 0, 0.83, '#fff3c9', 1140);
        return;
      }
      const v = floor(e.value * 0.58);
      burst(c, sx, sy, age / 480, size * 0.33, '#ffdb66');
      burst(c, bx - size * 0.31 * side, by - size * 0.34, (age - 505) / 450, size * 0.26, '#fff0b7');
      number('-' + fmt(v), sx + side * size * 0.43, sy, 0, 1.03, '#ffda55', 1810);
      number('-' + fmt(e.value - v), bx - size * 0.58 * side, by - size * 0.29, 420, 0.84, '#fff3ca', 1550);
    } else if (e.type === 'smash' || e.type === 'drain') {
      const drain = e.type === 'drain';
      const color = drain ? '#f468ff' : '#ff763a';
      if (age < 630) {
        const p = age / 630;
        c.lineWidth = 3;
        c.strokeStyle = color;
        c.beginPath();
        c.ellipse(tx, ty, size * (0.34 - 0.12 * p), size * (0.17 - 0.06 * p), 0, 0, TAU);
        c.stroke();
        glow(c, tx, ty - 11, 50, color, p * 0.7);
      }
      const p = (age - 615) / 540;
      if (p >= 0 && p < 1) {
        const radius = size * 0.11 * (1 - p);
        glow(c, tx, ty - size * 0.35, radius * 4, color);
        pix(c, tx - radius * 0.51, ty - size * 0.72, radius, size * 0.72, color + '99');
        pix(c, tx - radius * 0.18, ty - size * 0.72, radius * 0.36, size * 0.72, '#fff6d0');
        burst(c, tx, ty - size * 0.12, p, size * 0.55, color);
      }
      if (drain && age > 720 && age < 2420) {
        for (let i = 0; i < 17; i++) {
          const q = clamp(0, 1, (age - 720 - i * 42) / 940);
          const x = tx + (bx - tx) * q,
            y = ty + (by - size * 0.59 - ty) * q - 4 * q * (1 - q) * size * 0.28;
          glow(c, x, y, 14, color, 0.36);
          pix(c, x, y + sin(i + q * 11) * 9, 6, 6, i % 2 ? color : '#ffd8ff');
        }
        number('+' + fmt(e.value), bx + size * 0.43, by - size * 0.5, 1180, 0.88, '#8cffa6', 1250);
      }
      number('-' + e.loss, tx, ty - size * 0.24, 660, 1.06, '#ff4d58', 1000);
    } else if (e.type === 'heal' || e.type === 'rebirth') {
      if (age < 1750) {
        for (let n = 0; n < 18; n++) {
          const q = (age / 1300 + rand(n)) % 1;
          const x = bx + size * (rand(n + 124) - 0.5),
            y = by - size * q * 0.76;
          c.globalAlpha = sin(q * PI);
          pix(c, x, y - 6, 4, 16, '#87ffb0');
          pix(c, x - 6, y, 16, 4, '#87ffb0');
        }
        c.globalAlpha = 1;
      }
      number('+' + fmt(e.value), bx + size * 0.4, by - size * 0.6, 150, 0.94, '#6bffa7');
    } else if (large && e.idle) {
      number('-' + fmt(e.value), bx - size * 0.46, by - size * 0.42, 400, 1.3, '#ff4351');
      burst(c, bx + size * 0.2, by - size * 0.27, (age - 400) / 680, size * 0.32, '#ffe879');
    } else if (large) {
      const color = skillColors[e.skill];
      const p = age / 2000;
      if (p >= 0 && p < 1) {
        const x = bx,
          y = by - size * 0.55;
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (const actor of this.fighters.slice(0, 50)) {
          const u = clamp(0, 1, p * 2.4 - rand(actor.slot) * 0.18);
          spark(
            c,
            actor.x + (x - actor.x) * u,
            actor.y + (y - actor.y) * u - 1.3 * size * u * (1 - u),
            8,
            color,
          );
        }
        glow(c, x, y, size * 0.86, color, sin(PI * p) * 0.5);
        c.restore();
        if (p > 0.19 && p < 0.74) {
          c.save();
          const v = (p - 0.19) / 0.55;
          c.globalAlpha = sin(v * PI);
          for (let j = -1; j <= 1; j++) {
            let end = x + j * size * 0.23;
            c.beginPath();
            c.moveTo(end, y + size * 0.38);
            for (let k = 0; k < 19; k++) {
              const dx = (rand(floor(age / 65) + k + j * 19) - 0.5) * size * 0.15;
              const sy = y + size * 0.38 - (h * k) / 16;
              if (e.skill === 0) c.lineTo(end + dx, sy);
              if (e.skill === 1) c.lineTo(end - (h * k) / 24, sy);
              if (e.skill === 2) c.lineTo(end + sin(k * 0.6 + p * 7) * size * 0.18, sy);
              if (e.skill === 3) c.lineTo(end - (size * j * k) / 20, sy);
            }
            c.strokeStyle = color;
            c.lineWidth = size * 0.061;
            c.stroke();
            c.strokeStyle = '#fffbe7';
            c.lineWidth = size * 0.024;
            c.stroke();
          }
          c.restore();
        }
        burst(c, x, y, (p - 0.38) * 1.8, size * 1.48, color);
      }
      if (age >= 820 && age < 2900 && !this.focus && !this.featured) {
        c.save();
        c.globalAlpha = clamp(0, 1, (2900 - age) / 550);
        const y = by - size * (0.08 + 0.16 * clamp(0, 1, (age - 820) / 1800));
        skillPopup(c, bx, y, Math.round(font * 1.75), tr('爆擊！', 'CRITICAL!'), e.value, w * 0.75, false);
        c.restore();
      }
    }
  }

  animate(frame) {
    requestAnimationFrame((t) => this.animate(t));
    if (document.hidden || frame - this.lastFrame < (reduced.matches ? 82 : 14)) return;
    const dt = Math.min(60, frame - this.lastFrame);
    this.lastFrame = frame;
    const { c, w, h } = this;
    if (!w || !h) return;
    this.off += clamp(-dt * 0.06, dt * 0.06, this.targetOff - this.off);
    const t = Date.now() + this.off;
    const motion = reduced.matches ? 0 : 1;
    const world = this.world;
    const idle = world.mood === 'idle',
      rage = world.phase === 2,
      down = !!world.downUntil;
    const pathTime = world.route + (t - world.time) * world.pace;
    const view = cameraFrame(pathTime, w, h, this.hud, !motion);
    view.speed *= world.pace;
    const { bx, by, size, speed, vx } = view;
    const pose = { critical: Infinity, strike: Infinity, spell: Infinity, speed, vx, slam: false, leap: 0 };
    let shake = 0;
    const quipAge = Math.max(0, t - this.idleAt - 430);
    pose.taunting = idle && t - this.idleAt > 430 && quipAge % 7400 < 2920;
    pose.idle = idle;
    pose.down = down;
    const rise = t - (this.events.find((e) => e.type === 'rise')?.at ?? -Infinity);
    this.events = this.events.filter((e) => t - e.at < 4300);
    for (const e of this.events) {
      const a = t - e.at;
      if (a < 0) continue;
      if (e.type === 'critical' && !idle && !e.idle) {
        if (a >= 820) pose.critical = Math.min(pose.critical, a - 820);
        shake = Math.max(shake, Math.max(0, 1 - Math.abs(850 - a) / 340) * 8);
      }
      if ((e.type === 'attack' || e.type === 'heroSkill') && a >= 450 && !idle && !e.idle)
        pose.strike = Math.min(pose.strike, a - 450);
      if ((areaSkills.includes(e.type) || ['drain', 'smash', 'rise'].includes(e.type)) && a < pose.spell) {
        pose.spell = a;
        pose.slam = ['smash', 'nova'].includes(e.type);
        if (pose.slam && a > 235 && a < 650)
          pose.leap = Math.sin(((a - 235) * PI) / 415) * size * 0.245 * motion;
        shake = Math.max(shake, Math.max(0, 1 - Math.abs(720 - a) / 130) * 5);
      }
    }
    if (down) {
      pose.leap = 0;
      shake = 0;
    }
    this.layout(t, view);
    const me = this.fighters.find((f) => f.h.id === this.me);
    if (this.focus && (this.focus < Date.now() || !me)) this.track(false);
    const focused = Boolean(this.focus);
    const camera = this.camera,
      ratio = motion ? 1 - Math.exp(-dt / 175) : 1;
    const zoom = focused ? 1.84 : 1;
    camera.s += (zoom - camera.s) * ratio;
    const dz = camera.s - 1;
    const panX = focused ? clamp(-w * dz, 0, w * 0.5 - me.x * camera.s) : 0;
    const panY = focused ? clamp(-h * dz, 0, (h + this.hud) * 0.52 - me.baseY * camera.s) : 0;
    camera.x = clamp(-w * dz, 0, camera.x + (panX - camera.x) * ratio);
    camera.y = clamp(-h * dz, 0, camera.y + (panY - camera.y) * ratio);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.save();
    c.translate(
      Math.round(camera.x + shake * motion * sin(t * 0.54)),
      Math.round(camera.y + shake * motion * sin(t * 0.42)),
    );
    c.scale(camera.s, camera.s);
    drawMap(c, terrain, view, t, !motion);
    if (motion) drawPetals(c, view, t, false);
    const woundAge = t - this.lastWound;
    const wound = woundAge < 820 ? 0 : clamp(0, 1, 1 - (woundAge - 820) / 45000);
    if (speed > 18) {
      for (let i = 0; i < 18; i++) {
        const p = (t * 0.0014 + rand(i * 5)) % 1;
        const pos = patrol(pathTime - p * 660 * world.pace);
        const ox = view.x(pos.x) + size * (rand(i + 4) - 0.5) * 0.39;
        const oy = view.y(pos.y) + size * (rand(i + 8) - 0.5) * 0.11;
        c.globalAlpha = (1 - p) * 0.85;
        pix(c, ox, oy - size * 0.12 * p, (1 - p) * 9, (1 - p) * 7, i % 2 ? '#fffbd5' : '#e3b879');
      }
      c.globalAlpha = 1;
    }
    this.drawCrowd(view, t);
    if (!down) sigil(c, bx, by, size, t, pose, idle ? 0 : wound);
    drawAura(c, view, motion ? t : 1250, down, rage, rise);
    const effects = down ? [] : this.events.filter((e) => areaSkills.includes(e.type) && t - e.at <= 1550);
    const targets = [...this.fighters, ...this.fallen.values()];
    for (const e of effects) castEffect(c, e, t - e.at, view, targets, false, !motion);
    ellipse(c, bx, by, size * 0.285, size * 0.083, '#121221ab');
    for (const fig of this.fighters) this.footstep(fig, t);
    // Resolve sprite occlusion by ground contact, including airborne combatants.
    const layer = this.fighters.filter((fig) => fig !== me || !focused);
    for (const f of layer) if (f.baseY < by) this.hero(f, t);
    drawDario(c, bx, by, size, t, pose);
    for (const f of layer) if (f.baseY >= by) this.hero(f, t);

    for (const [id, fig] of this.fallen) {
      const age = t - fig.at;
      if (age > 2600) {
        this.fallen.delete(id);
        continue;
      }
      const p = clamp(0, 1, (age - 650) / 1150);
      if (p < 1) {
        c.save();
        c.translate(fig.x, fig.baseY - fig.size * p * p);
        c.scale(fig.dir, 1);
        c.globalAlpha = 1 - p;
        c.rotate(-p * 1.4);
        c.drawImage(sprite(fig.h), -fig.size / 2, -fig.size, fig.size, fig.size);
        c.restore();
        if (p > 0) burst(c, fig.x, fig.baseY - fig.size * 0.42, p, fig.size * 1.6, '#ff8e91');
      }
    }
    if (!down) {
      for (const fig of this.fighters) this.magic(fig, t, bx, by, size);
      for (const e of effects) castEffect(c, e, t - e.at, view, targets, true, !motion);
      for (const e of [...this.events].reverse()) if (t >= e.at) this.bossEffect(e, t - e.at, bx, by, size);
      this.signature(t, view);
      if (pose.taunting && !focused) drawTaunt(c, view, floor(quipAge / 7400));
    }
    if (motion) drawPetals(c, view, t, true);
    if (me && focused) {
      // Keep the selected hero and their name legible through all spell effects.
      const y = me.y - me.size * 0.5;
      const light = c.createRadialGradient(me.x, y, me.size * 0.58, me.x, y, me.size * 2.8);
      light.addColorStop(0, '#110e2400');
      light.addColorStop(1, '#110e2475');
      c.fillStyle = light;
      c.fillRect(-12, -12, w + 24, h + 24);
      this.hero(me, t);
    }
    c.restore();
    if (
      focused &&
      this.featured?.who === this.me &&
      t - this.featured.at >= 480 &&
      t - this.featured.at < 1950
    ) {
      skillPopup(c, w / 2, this.hud + 65, 24, playerSkill(this.featured), this.featured.value, w * 0.78);
    }
  }
}
