import test from 'node:test';
import assert from 'node:assert/strict';
import { patrol, cameraFrame, channel } from '../public/field.js';

test('Dario crosses the stream on the bridge in both directions without jumping at the loop', () => {
  const crossings = [];
  const inside = ({ x }) => x >= 722 && x <= 881;
  for (let t = 0; t <= 33000; t += 16) {
    const before = patrol(t - 16);
    const now = patrol(t);
    assert.deepEqual(now, patrol(t + 33000));
    assert.ok(Math.hypot(now.x - before.x, now.y - before.y) < 3);
    const river = channel(now.y);
    if (Math.abs(now.x - river.x) <= river.r) {
      assert.ok(inside(now));
      assert.ok(now.y >= 391 && now.y <= 463);
    }
    if (inside(now) && !inside(before)) crossings.push(Math.sign(now.x - before.x));
  }
  assert.deepEqual(crossings, [1, -1]);
});

test('the camera keeps the map in frame and Dario below the health bar', () => {
  const viewports = [
    [1440, 605, 100],
    [1280, 458, 86],
    [900, 320, 86],
    [390, 483, 75],
    [360, 359, 70],
    [820, 770, 94],
    [1440, 810, 109],
    [390, 844, 76],
  ];
  for (const [w, h, hud] of viewports) {
    for (let t = 0; t < 33000; t += 40) {
      const frame = cameraFrame(t, w, h, hud, false);
      assert.ok(frame.x(0) < 0 && frame.y(0) < 0);
      assert.ok(frame.x(1774) > w && frame.y(887) > h);
      assert.ok(frame.by - frame.size > hud && frame.by < h);
      assert.ok(Math.abs(frame.bx - w / 2) < w * 0.12);
      if (w < h) assert.ok(frame.sx / frame.sy > 0.8);
    }
  }
});

test('reduced motion keeps the viewpoint stationary through a crossing', () => {
  const start = cameraFrame(0, 1440, 810, 109, true);
  const across = cameraFrame(8150, 1440, 810, 109, true);
  for (const key of ['left', 'top', 'bx', 'by']) assert.equal(across[key], start[key]);
});
