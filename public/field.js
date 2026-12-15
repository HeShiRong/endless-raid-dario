// World coordinates in the illustrated map. Each crossing follows the actual
// planks of the bridge (x 722..881, y 391..463), not the edge of the viewport.
const path = [
  [0, 513, 462],
  [2.1, 513, 462],
  [3.8, 616, 392],
  [5.25, 616, 392],
  [6.7, 700, 431],
  [8.25, 901, 431],
  [10.7, 1170, 512],
  [13.2, 1170, 512],
  [15.5, 1314, 421],
  [18.2, 1314, 421],
  [20.6, 1176, 381],
  [22, 1176, 381],
  [24, 994, 445],
  [25.4, 903, 431],
  [27, 698, 431],
  [29.7, 481, 515],
  [31.5, 481, 515],
  [33, 513, 462],
];
const clamp = (a, b, v) => Math.max(a, Math.min(b, v));
const mix = (a, b, p) => a + (b - a) * p;
const TAU = Math.PI * 2;

// Monotone cubic Hermite interpolation. Repeated positions are resting
// poses, while adjacent movement in the same direction retains its speed.
function slope(i, dim) {
  const a = path[i - 1],
    b = path[i],
    c = path[i + 1];
  if (!a || !c) return 0;
  const v0 = (b[dim] - a[dim]) / (b[0] - a[0]),
    v1 = (c[dim] - b[dim]) / (c[0] - b[0]);
  return v0 * v1 > 0 ? (2 * v0 * v1) / (v0 + v1) : 0;
}
export function patrol(ms) {
  const sec = (((ms % 33000) + 33000) % 33000) / 1000;
  const i = path.findIndex((p) => p[0] > sec) - 1;
  const a = path[i],
    b = path[i + 1],
    duration = b[0] - a[0],
    p = (sec - a[0]) / duration;
  const interpolate = (dim) =>
    mix(a[dim], b[dim], p * p * (3 - 2 * p)) +
    duration * p * (1 - p) * ((1 - p) * slope(i, dim) - p * slope(i + 1, dim));
  return { x: interpolate(1), y: interpolate(2) };
}

export function cameraFrame(time, w, h, hud, reduced) {
  const at = reduced ? 0 : time;
  const ground = patrol(at);
  const previous = patrol(at - 100);
  const vx = (ground.x - previous.x) * 10,
    vy = (ground.y - previous.y) * 10;
  const speed = Math.hypot(vx, vy);
  const follow = patrol(at - 215);
  const aspect = w / h;
  const fovY = clamp(508, 592, 677 - 62 * (aspect - 1.3));
  // A portrait screen sees less of the banks, keeping the river, bridge
  // and trees close to their native proportions in full-screen mode.
  const fovX = clamp(332, 1080, Math.min(fovY * aspect * 1.2, 692 * Math.pow(aspect, 0.49)));
  const sx = w / fovX,
    sy = h / fovY;
  const size = Math.min((h - hud) * 0.423, w * 0.395);
  // Reserve the boss bar and a lane beyond the boss for the rear guard.
  const foot = (h + hud) / 2 + size * 0.269;
  const left = clamp(14, 1774 - fovX - 14, follow.x - fovX * 0.5);
  const top = clamp(14, 887 - fovY - 14, follow.y - foot / sy);
  const x = (worldX) => (worldX - left) * sx;
  const y = (worldY) => (worldY - top) * sy;
  return { x, y, bx: x(ground.x), by: y(ground.y), sx, sy, left, top, w, h, size, vx, vy, speed, ground, at };
}

const water = [
  [0, 1043, 78],
  [66, 1019, 78],
  [127, 974, 84],
  [196, 947, 70],
  [265, 861, 88],
  [331, 798, 69],
  [390, 795, 66],
  [463, 794, 63],
  [521, 772, 76],
  [600, 731, 84],
  [680, 627, 65],
  [766, 558, 66],
  [887, 492, 74],
];
export function channel(y) {
  const i = water.findIndex((p) => p[0] > y);
  if (i <= 0) return { x: 0, r: 0 };
  const [v, x, r] = water[i - 1],
    b = water[i],
    f = (y - v) / (b[0] - v);
  return { x: mix(x, b[1], f), r: mix(r, b[2], f) * 0.5 };
}

function grain(i) {
  const v = Math.sin(i * 13.592) * 7501.711;
  return v - Math.floor(v);
}

// The landscape stays rigid. Ripples travel along the river and blossoms
// drift in a second layer, both relative to map coordinates.
export function drawMap(c, land, view, t, quiet) {
  const { x, y, w, h, sx, sy } = view;
  c.drawImage(land, Math.round(x(0)), Math.round(y(0)), Math.round(sx * 1774), Math.round(sy * 887));
  const time = t * 0.001;
  if (!quiet) {
    for (let i = 0; i < 185; i++) {
      const v = (i * 71.827 + time * (6 + grain(i) * 17)) % 887;
      if (v > 378 && v < 481) continue;
      const cy = y(v);
      if (cy < 0 || cy > h) continue;
      const stream = channel(v);
      const cx = x(stream.x + (grain(2.45 * i) - 0.5) * stream.r * 1.65);
      if (cx < 0 || cx > w) continue;
      const intensity = Math.sin(time * 4 + i) * 0.5 + 0.5;
      c.fillStyle = i % 3 ? '#a4faff' : '#e5fffc';
      c.globalAlpha = intensity * 0.9;
      const len = Math.round(2 + intensity * grain(i + 2) * 6);
      c.fillRect(Math.round(cx), Math.round(cy), len, 2);
      if (intensity > 0.85 && i % 5 === 0) c.fillRect(Math.round(cx + len * 0.5), Math.round(cy - 3), 2, 7);
    }
    c.globalAlpha = 1;
  }
  // Soft tree cover with pools of sun in the clearing.
  const vignette = c.createRadialGradient(w / 2, h * 0.565, 0, w / 2, h * 0.565, Math.hypot(w, h) * 0.59);
  vignette.addColorStop(0, '#0c39280a');
  vignette.addColorStop(0.52, '#0733350d');
  vignette.addColorStop(1, '#08102760');
  c.fillStyle = vignette;
  c.fillRect(-12, -12, w + 24, h + 24);
}

export function drawPetals(c, view, ms, front) {
  const t = ms * 0.001;
  const { x, y, w, h } = view;
  for (let i = front ? 0 : 43; i < (front ? 43 : 190); i++) {
    const depth = front ? 1.12 : 1;
    const dx = ((i * 246.12 + t * (15 + grain(i + 541) * 22)) % 1880) - 40 + Math.sin(t * 0.86 + i) * 21;
    const dy = ((i * 173.59 + t * (8 + grain(i + 6) * 7)) % 950) - 30 + Math.sin(i + t * 1.53) * 11;
    const px = Math.round((x(dx) - w * 0.5) * depth + w * 0.5);
    const py = Math.round((y(dy) - h * 0.5) * depth + h * 0.5);
    if (px < 0 || py < 0 || px > w || py > h) continue;
    const f = Math.sin(t * 2.27 + i);
    const side = front ? 3 : 2;
    c.globalAlpha = front ? 0.86 : 0.63;
    c.fillStyle = f > 0 ? '#fff4ee' : '#ffbbd9';
    c.fillRect(px, py, side * 2, side);
    c.fillStyle = front ? '#fa91bf' : '#ffcee3';
    c.fillRect(px + (f > 0 ? side : 0), py + Math.round(f * side), side, side);
  }
  c.globalAlpha = 1;
}

export function sigil(c, x, y, size, t, pose, wound) {
  const radius = size * (0.51 + 0.021 * Math.cos(t * 0.0044));
  const cast = pose.spell < 900 ? Math.sin((pose.spell / 900) * Math.PI) : 0;
  c.save();
  c.translate(x, y);
  c.scale(1, 0.48);
  const shadow = c.createRadialGradient(0, 0, 0, 0, 0, radius * 1.32);
  shadow.addColorStop(0, '#1e0c21db');
  shadow.addColorStop(0.53, '#39122fa9');
  shadow.addColorStop(0.7, '#93153773');
  shadow.addColorStop(1, '#a51a3700');
  c.fillStyle = shadow;
  c.fillRect(-radius * 1.32, -radius * 1.32, radius * 2.64, radius * 2.64);
  c.rotate(t * 0.00078);
  for (let i = 0; i < 8; i++) {
    const angle = (i * TAU) / 8;
    c.beginPath();
    c.arc(0, 0, radius * (1 + cast * 0.22), angle, angle + 0.64);
    c.strokeStyle = '#961130c9';
    c.lineWidth = 6;
    c.stroke();
    c.strokeStyle = i % 2 ? '#ff713f' : '#ffb350';
    c.lineWidth = 2;
    c.stroke();
    const r = radius * (1.07 + cast * 0.23);
    const ox = Math.cos(angle - 0.07) * r,
      oy = Math.sin(angle - 0.07) * r;
    c.fillStyle = '#ffcd6f';
    c.fillRect(ox - 3, oy - 3, 6, 6);
  }
  c.restore();
  if (wound > 0) {
    for (let i = 0; i < 8; i++) {
      const p = (t / 1300 + i * 0.176) % 1;
      c.globalAlpha = Math.sin(Math.PI * p) * wound;
      c.fillStyle = i % 2 ? '#ff5624' : '#ffc841';
      c.fillRect(x + radius * 0.78 * Math.sin(i * 4.723 + t * 0.002), y - p * size * 0.57, 4, 6);
    }
    c.globalAlpha = 1;
  }
}
