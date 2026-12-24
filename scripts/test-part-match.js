'use strict';

// Identical parts drawn turned or mirrored (shared/part-match.js).
const assert = require('assert');
const { match, movePlacement } = require('../shared/part-match');

const turn = (rings, degrees, [tx, ty] = [0, 0], mirror = false) => {
  const r = degrees * Math.PI / 180;
  return rings.map(ring => ring.map(([x, y]) => {
    const mx = mirror ? -x : x;
    return [mx * Math.cos(r) - y * Math.sin(r) + tx, mx * Math.sin(r) + y * Math.cos(r) + ty];
  }));
};
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const circle = (cx, cy, radius, n, start = 0) => Array.from({ length: n }, (_, i) => {
  const a = start + 2 * Math.PI * i / n;
  return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
});

// An L-ish plate with an off-centre hole: only one way to lay it on itself.
const plate = [[[0, 0], [100, 0], [100, 30], [40, 30], [40, 60], [0, 60]], rect(10, 10, 8, 8)];
assert.ok(match(plate, plate), 'a part matches itself');
for (const degrees of [90, 180, 270, 37]) {
  assert.ok(match(plate, turn(plate, degrees, [250, -40])), `turned ${degrees}°`);
  assert.ok(match(plate, turn(plate, degrees, [5, 5], true)), `mirrored and turned ${degrees}°`);
}
// The same plate drawn from another start point and the other way round.
assert.ok(match(plate, [[...plate[0].slice(2), ...plate[0].slice(0, 2)].reverse(), plate[1]]), 'other start point');
// Not the same: the hole moved, or a bigger plate.
assert.equal(match(plate, [plate[0], rect(20, 10, 8, 8)]), null, 'hole elsewhere');
assert.equal(match(plate, turn(plate, 0).map(ring => ring.map(([x, y]) => [x * 1.02, y]))), null, 'longer');
assert.equal(match(plate, [plate[0]]), null, 'missing hole');

// Round holes tessellated from another start angle once turned.
const disc = [circle(0, 0, 40, 72), circle(15, 0, 5, 36)];
const turnedDisc = [circle(100, 100, 40, 72, 0.3), circle(100, 115, 5, 36, 0.1)];
assert.ok(match(disc, turnedDisc), 'tessellated arcs, turned 90°');

// A picture placed on a lays on b in the same spot: the hole's centre.
const boxOf = rings => rings[0].reduce((b, [x, y]) => ({ minX: Math.min(b.minX, x), minY: Math.min(b.minY, y), maxX: Math.max(b.maxX, x), maxY: Math.max(b.maxY, y) }),
  { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
for (const [degrees, mirror] of [[90, false], [37, false], [180, true]]) {
  const other = turn(plate, degrees, [70, 20], mirror);
  const fit = match(plate, other);
  const boxA = boxOf(plate);
  const boxB = boxOf(other);
  const placed = movePlacement({ dx: 14 - 50, dy: 14 - 30, w: 8, h: 2, rotation: 10, dims: [{ ring: 1, seg: 0 }] }, fit, boxA, boxB);
  const hole = other[1].reduce(([sx, sy], [x, y]) => [sx + x / 4, sy + y / 4], [0, 0]);
  const centre = [(boxB.minX + boxB.maxX) / 2 + placed.dx, (boxB.minY + boxB.maxY) / 2 + placed.dy];
  assert.ok(Math.hypot(centre[0] - hole[0], centre[1] - hole[1]) < 1e-6, `picture on the hole, ${degrees}°${mirror ? ' mirrored' : ''}`);
  assert.equal(placed.dims, undefined, 'dims name the other part\'s lines');
  const expected = ((degrees + (mirror ? -10 : 10)) % 360 + 540) % 360 - 180;
  assert.ok(Math.abs(placed.rotation - expected) < 1e-6, `turned with the part (${placed.rotation} vs ${expected})`);
}

console.log('part match tests passed');
