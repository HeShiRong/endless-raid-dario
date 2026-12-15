import { taunt, english } from './locale.js';
const tau = 2 * Math.PI;
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const sq = (c, x, y, w, h, color) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h));
};
function oval(c, x, y, rx, ry, stroke, fill, weight = 2) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  c.strokeStyle = stroke;
  c.lineWidth = weight;
  c.stroke();
}
export function castEffect(c, e, age, view, figures, front, quiet) {
  if (age < 0 || age > 1550) return;
  const { bx: x, by: y, size: s, w, h } = view;
  const p = clamp((age - 620) / 930),
    warning = clamp(age / 620);
  const rx = Math.min(w * 0.4, s * 2.84),
    ry = s * 0.96;
  const heat = e.rage ? '#ff55ea' : '#ff6924';
  const white = e.rage ? '#fff5ff' : '#fff1a1';
  const centerY = y - s * 0.22;
  c.save();
  c.globalAlpha = 1 - p * p;
  if (e.type === 'sweep' && !front) {
    // Wedge angles use the same unscaled formation as server hit testing.
    c.translate(x, centerY);
    c.scale(1, ry / rx);
    const a = e.direction - e.halfWidth,
      b = e.direction + e.halfWidth;
    const end = age < 620 ? b : a + (b - a) * Math.min(1, 0.14 + 1.65 * p);
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, rx, a, end);
    c.closePath();
    c.fillStyle = age < 620 ? heat + '4d' : heat + '90';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = white;
    c.stroke();
    c.strokeStyle = heat;
    c.lineWidth = 8;
    c.beginPath();
    c.arc(0, 0, rx * (0.42 + warning * 0.55), a, end);
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = white;
    c.stroke();
    if (age >= 620) {
      c.rotate(end);
      for (let i = 0; i < 40; i++) {
        const u = (i + 1) / 40;
        const d = rx * 0.033 * (0.6 + Math.sin(i * 2.54) * 0.38);
        sq(c, rx * u, -d * 2, d, d * 4, white);
        sq(c, rx * u, -d * 5, d, d * 3, heat);
      }
    }
  }
  if (e.type === 'nova') {
    const wave = e.rage ? '#ff63d8' : '#ae63ff';
    const r = age < 620 ? 0.18 + 0.23 * (1 - warning) : 0.18 + Math.sqrt(p) * 1.25;
    if (!front) {
      for (let j = 0; j < 3; j++) {
        const radius = Math.max(0.02, r - j * 0.057);
        oval(
          c,
          x,
          y,
          rx * radius,
          ry * radius,
          j === 0 ? '#ffefff' : wave,
          j === 0 ? wave + '63' : null,
          j === 0 ? 3 : 6,
        );
      }
    } else {
      for (let i = 0; i < 38; i++) {
        const a = (i * tau) / 38;
        const d = s * 0.12 * (0.5 + Math.cos(i * 7.5) * 0.3) * (1 - p);
        const px = x + rx * r * Math.cos(a),
          py = y + ry * r * Math.sin(a);
        if (py < y && age < 620) continue;
        sq(c, px - 3, py - 2 * d, 6, 2 * d, wave);
        sq(c, px - 1, py - 1.5 * d, 3, d, '#fff');
      }
    }
  }
  if (e.type === 'meteor') {
    for (const [i, id] of (e.marks || []).entries()) {
      const actor = figures.find((f) => f.h.id === id);
      if (!actor) continue;
      const tx = actor.x,
        ty = actor.baseY;
      const delay = (i % 4) * 43;
      const progress = clamp((age - delay) / 640);
      const fade = clamp((age - delay - 640) / 750);
      const r = s * (e.rage ? 0.245 : 0.19);
      c.globalAlpha = 1 - fade;
      if (!front) {
        oval(c, tx, ty, r, r * 0.44, heat, heat + '55', 3);
        oval(c, tx, ty, r * (0.65 + progress * 0.34), r * 0.42 * (0.65 + progress * 0.34), white, null);
      } else if (progress < 1 && !quiet) {
        const height = (1 - progress) * h * 0.94;
        for (let j = 14; j >= 0; j--) {
          const d = r * 0.47 * (1 - j / 16),
            drop = height + r * j * 0.2;
          sq(
            c,
            tx + drop * 0.44 - d * 0.5,
            ty - drop - d * 0.5,
            d,
            d,
            j > 8 ? heat : j > 3 ? white : '#fffcf4',
          );
        }
      } else {
        for (let j = 0; j < 12; j++) {
          const a = (tau * j) / 12;
          const d = r * 0.19 * (1 - fade);
          const px = tx + r * fade * Math.cos(a),
            py = ty + r * fade * Math.sin(a) * 0.4 - r * 1.4 * Math.sin(fade * Math.PI);
          sq(c, px, py, d, d * 2, j % 2 ? white : heat);
        }
      }
    }
  }
  c.restore();
}

export function drawAura(c, view, t, down, rage, rise) {
  if (!rage && !down && rise > 1600) return;
  const { bx: x, by: y, size: s, w, h } = view;
  c.save();
  if (rage && !down) {
    c.fillStyle = '#3a084825';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) {
      const phase = (t * 0.0008 + i * 0.721) % 1;
      const a = i * 3.81 + t * 0.0018;
      const r = s * (0.38 + phase * 0.21);
      const d = (1 - phase) * s * 0.043;
      c.globalAlpha = Math.sin(phase * Math.PI);
      sq(
        c,
        x + r * Math.cos(a),
        y + r * 0.4 * Math.sin(a) - s * 0.74 * phase,
        d,
        d * 2.75,
        i % 2 ? '#eb65ff' : '#bd2eff',
      );
    }
  }
  if (down || rise < 1600) {
    const p = down ? 1 : 1 - rise / 1600;
    c.globalAlpha = p * 0.92;
    oval(c, x, y, s * 0.46, s * 0.16, down ? '#ffe68d' : '#ffe3ff', down ? '#ffbc4040' : '#d161ff50', 3);
    for (let i = 0; i < 38; i++) {
      const f = (i * 0.63 + t * 0.00056) % 1;
      const dx = Math.sin(713 * i) * s * (0.24 + 0.36 * f);
      const dy = -f * s * 1.26;
      const d = s * 0.029 * Math.sin(Math.PI * f);
      c.globalAlpha = p * Math.sin(Math.PI * f);
      sq(c, x + dx - d * 0.23, y + dy - d, d * 0.46, d * 2, down ? '#ffdd52' : '#ffbdef');
      sq(c, x + dx - d, y + dy - d * 0.23, d * 2, d * 0.46, '#fff6dd');
    }
  }
  c.restore();
}

// A pixel speech bubble follows the boss in the same coordinates as the sprites.
export function drawTaunt(c, view, index) {
  const { bx, by, size, w } = view;
  const text = taunt(index);
  const font = clamp(Math.round(size * 0.085), 13, 20);
  c.save();
  c.font = `${font}px Pixel, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const width = Math.ceil(c.measureText(text).width) + 24,
    height = font + 15;
  const start = clamp(Math.round(bx + size * 0.21), 8, w - width - 9);
  const y = Math.round(by - size * 0.87 - height);
  for (const [d, color] of [
    [3, '#281632'],
    [0, '#fff3cf'],
  ]) {
    sq(c, start - d + 4, y - d, width + 2 * d - 8, height + 2 * d, color);
    sq(c, start - d, y - d + 4, width + 2 * d, height + 2 * d - 8, color);
    for (let k = 0; k < 4; k++)
      sq(c, start + 9 - d, y + height - 1 + 2 * k, 12 - 3 * k + 2 * d, 3 + d, color);
  }
  c.fillStyle = '#351d32';
  c.fillText(text, start + width * 0.5, y + height * 0.5 + (english ? 1 : 0));
  c.restore();
}
