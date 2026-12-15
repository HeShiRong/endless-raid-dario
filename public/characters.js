const sheet = new Image();
const dario = new Image();
const landscape = new Image();
sheet.src = '/art/heroes.png';
dario.src = '/art/dario.webp';
landscape.src = '/art/sakura.png';
const hues = [0, 35, 78, 127, 167, 209, 259, 301];
const frames = [
  [6, 7, 339, 342],
  [355, 9, 357, 342],
  [718, 3, 343, 346],
  [1081, 5, 367, 348],
  [9, 374, 332, 341],
  [355, 369, 356, 347],
  [719, 373, 301, 342],
  [1085, 368, 351, 348],
  [6, 730, 335, 345],
  [347, 736, 353, 342],
  [720, 726, 359, 347],
  [1081, 723, 367, 351],
];
export function buffer(w, h) {
  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const c = b.getContext('2d');
  c.imageSmoothingQuality = 'high';
  return c;
}
const sprites = new Map();
export function sprite(h) {
  const key = h.sprite + h.palette * 12;
  if (sprites.has(key)) return sprites.get(key);
  const f = frames[h.sprite];
  const height = 56,
    width = Math.round((height * f[2]) / f[3]);
  const c = buffer(width, height);
  c.drawImage(sheet, ...f, 0, 0, width, height);
  // Recolor cloth and hair in the game palette, keeping skin tones and steel.
  if (h.palette) {
    const layer = buffer(width, height);
    layer.filter = 'hue-rotate(' + hues[h.palette] + 'deg)';
    layer.drawImage(c.canvas, 0, 0);
    const pixels = c.getImageData(0, 0, width, height);
    const original = pixels.data;
    const dyed = layer.getImageData(0, 0, width, height).data;
    for (let k = 0; k < original.length; k += 4) {
      const [r, g, b] = [original[k], original[k + 1], original[k + 2]];
      if (r > g && g > b && r - b > 20 && g - b < 85 && r - g < 75) continue;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 38) {
        original[k] = dyed[k];
        original[k + 1] = dyed[k + 1];
        original[k + 2] = dyed[k + 2];
      }
    }
    c.putImageData(pixels, 0, 0);
  }
  sprites.set(key, c.canvas);
  return c.canvas;
}

export function portrait(el, h) {
  const c = el.getContext('2d');
  const body = sprite(h),
    w = el.width;
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, w, w);
  c.drawImage(body, -w * 0.22, -w * 0.015, (w * 1.32 * body.width) / body.height, w * 1.32);
}

// The supplied Codex pet has 192 × 208 cells. Unused cells at the right of
// short animation rows must never be sampled, even during transitions.
const cells = [6, 8, 8, 4, 5, 8, 6, 6, 6];
export const terrain = landscape;
export const ready = Promise.all([dario.decode(), landscape.decode(), sheet.decode()]);

export function drawDario(c, x, y, size, t, pose) {
  const { strike, critical, spell, vx, speed, leap } = pose;
  let row = 0;
  let frame = Math.floor(t / 210);
  let recoil = 0;
  const blink = t % 14100;
  if (pose.down) {
    row = 5;
    frame = 6;
  } else if (pose.taunting && speed < 32) {
    row = 8;
    frame = Math.floor(t / 270);
  } else if (critical >= 0 && critical < 1540) {
    // Stagger, crouch, steam, then stand up again.
    row = 5;
    frame = Math.min(7, Math.floor(critical / 95), Math.floor((1540 - critical) / 76));
    recoil = 0.04 * Math.sin(critical * 0.075) * Math.max(0, 1 - critical / 500);
  } else if (spell >= 0 && spell < 1180) {
    row = pose.slam ? 4 : 3;
    frame = pose.slam
      ? spell < 260
        ? 0
        : spell < 365
          ? 1
          : spell < 525
            ? 2
            : spell < 640
              ? 3
              : 4
      : [0, 1, 2, 3, 2, 3, 2, 1][Math.min(7, Math.floor(spell / 144))];
  } else if (strike >= 0 && strike < 280) {
    row = 5;
    frame = [1, 2, 2, 1][Math.floor(strike / 70)];
    recoil = Math.sin(strike * 0.046) * (1 - strike / 280) * 0.044;
  } else if (speed > 32) {
    row = vx < 0 ? 2 : 1;
    frame = Math.floor(t / (pose.idle ? 151 : 86));
  } else if (blink < 1350) {
    row = 8;
    frame = Math.floor(blink / 225);
  } else if (blink > 9450 && blink < 10350) {
    row = 7;
    frame = Math.floor((blink - 9450) / 150);
  }
  const height = Math.round(size * 1.05),
    width = Math.round((height * 192) / 208);
  const px = Math.round(x - width / 2 + recoil * size),
    py = Math.round(y - height + size * 0.03 - leap);
  c.drawImage(dario, (frame % cells[row]) * 192, row * 208, 192, 208, px, py, width, height);
}

// Each back-row hero gets an eight-pixel silhouette. At crowd scale, nearest-
// neighbor sampling of the detailed portrait would drop faces and outlines.
const minis = new Map();
export function miniature(hero) {
  const key = hero.sprite + hero.palette * 12;
  if (minis.has(key)) return minis.get(key);
  const accent = ['#629bff', '#9d74f5', '#6fc75a', '#b78acf', '#ffce4d', '#ec5f4c'][hero.sprite >> 1];
  const rows = [
    '   kk   ',
    '  kcckk ',
    ' kclccck',
    'kchhhchk',
    ' kfefefk',
    ' kffffk ',
    'klkcckck',
    ' kkcckk ',
    '  kkkk  ',
    ' kk  kk ',
  ];
  const palette = {
    k: '#1a142a',
    c: accent,
    h: hero.sprite % 2 ? '#87403f' : '#59344a',
    l: '#ffe6a3',
    f: '#ffca8f',
    e: '#3d253e',
  };
  const c = buffer(8, 10);
  for (const [y, row] of rows.entries())
    for (const [x, id] of [...row].entries()) {
      if (!palette[id]) continue;
      c.fillStyle = palette[id];
      c.fillRect(x, y, 1, 1);
    }
  const out = buffer(8, 10);
  out.filter = 'hue-rotate(' + hues[hero.palette] + 'deg)';
  out.drawImage(c.canvas, 0, 0);
  minis.set(key, out.canvas);
  return out.canvas;
}
