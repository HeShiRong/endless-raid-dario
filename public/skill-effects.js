// Draw the same sign in the name editor and above the point of impact.
const limit = (n, a, b) => Math.min(b, Math.max(a, n));
export function skillPopup(c, x, y, size, name, damage, maxWidth, accent = true) {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.lineJoin = 'round';
  const amount = '-' + damage.toLocaleString('en-US');
  const unit = Math.round(Math.min(size, (maxWidth - 14) / amount.length));
  const line = Math.max(2, Math.round(unit * 0.11));
  c.font = unit + 'px Arcade, monospace';
  const extent = Math.min(maxWidth - 12, c.measureText(amount).width);
  const stroke = (color, width, dy) => {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.strokeText(amount, 0, dy, extent);
  };
  stroke('#270c20', line * 3, 3);
  stroke('#270c20', line * 3, 0);
  stroke('#ffe7b8', line * 1.5, 0);
  const ink = c.createLinearGradient(0, -unit * 0.5, 0, unit * 0.5);
  ink.addColorStop(0, '#ff7561');
  ink.addColorStop(0.24, '#ff362e');
  ink.addColorStop(0.64, '#ee102c');
  ink.addColorStop(1, '#af092f');
  c.fillStyle = ink;
  c.fillText(amount, 0, 0, extent);
  const font = limit(Math.round(unit * 0.64), 14, 24);
  c.font = font + 'px Pixel, sans-serif';
  const width = Math.min(maxWidth - 18, Math.ceil(c.measureText(name).width) + 26);
  const top = -Math.round(unit * 0.61 + font * 0.65 + 10);
  const height = font + 8;
  const panel = (color, pad) => {
    c.fillStyle = color;
    const hw = Math.round(width / 2) + pad,
      hh = Math.round(height / 2) + pad;
    c.fillRect(-hw + 4, top - hh, hw * 2 - 8, hh * 2);
    c.fillRect(-hw, top - hh + 4, hw * 2, hh * 2 - 8);
  };
  panel('#250d26', 3);
  panel(accent ? '#ff6752' : '#ffce54', 1);
  panel('#461128', -1);
  c.fillStyle = '#fff1cf';
  c.fillText(name, 0, top, width - 14);
  c.restore();
}
export function previewSkill(canvas, name) {
  const c = canvas.getContext('2d');
  const w = canvas.width / 2;
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.clearRect(0, 0, w, 72);
  skillPopup(c, w / 2, 52, 23, name, 9999, w - 24);
}
