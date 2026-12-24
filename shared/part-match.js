'use strict';

// Two parts drawn the same, though one may be turned (any angle) or
// mirrored in its DXF: same outline and holes to within TOL millimetres.
// match() gives the move that lays part a on part b, so whatever is placed
// on a (an engraving picture) can be placed on b in the same spot.
// Rings are [[x, y], ...]: the outline first, then the holes.
(function definePartMatch(globalScope) {
  const TOL = 0.1;

  function area(ring) {
    let sum = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      sum += x1 * y2 - x2 * y1;
    }
    return sum / 2;
  }

  function centroid(ring) {
    const a = area(ring);
    if (Math.abs(a) < 1e-9) return ring.reduce(([sx, sy], [x, y]) => [sx + x / ring.length, sy + y / ring.length], [0, 0]);
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      const cross = x1 * y2 - x2 * y1;
      cx += (x1 + x2) * cross;
      cy += (y1 + y2) * cross;
    }
    return [cx / (6 * a), cy / (6 * a)];
  }

  const perimeter = ring => ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length];
    return sum + Math.hypot(nx - x, ny - y);
  }, 0);

  // The rings' edges bucketed on a grid, to ask "is this point on an edge?".
  function edgeGrid(rings) {
    const cell = 2;
    const cells = new Map();
    for (const ring of rings) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const [x0, x1] = [Math.min(a[0], b[0]) - TOL, Math.max(a[0], b[0]) + TOL].map(v => Math.floor(v / cell));
        const [y0, y1] = [Math.min(a[1], b[1]) - TOL, Math.max(a[1], b[1]) + TOL].map(v => Math.floor(v / cell));
        for (let gx = x0; gx <= x1; gx++) {
          for (let gy = y0; gy <= y1; gy++) {
            const key = `${gx},${gy}`;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push([a, b]);
          }
        }
      });
    }
    return ([x, y]) => (cells.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) || []).some(([a, b]) => {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / len)) : 0;
      return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) <= TOL;
    });
  }

  // { mirror, angle (radians), from, to }: a point p of a goes to
  // to + R(angle) · (mirror ? (-(px - from.x), py - from.y) : p - from).
  function match(a, b) {
    if (!a?.length || a.length !== b?.length || a.some(ring => ring.length < 3) || b.some(ring => ring.length < 3)) return null;
    const outerA = Math.abs(area(a[0]));
    const outerB = Math.abs(area(b[0]));
    if (Math.abs(outerA - outerB) > 0.005 * outerA + 0.5) return null;
    const lengthA = a.reduce((sum, ring) => sum + perimeter(ring), 0);
    const lengthB = b.reduce((sum, ring) => sum + perimeter(ring), 0);
    if (Math.abs(lengthA - lengthB) > 0.005 * lengthA + 0.5) return null;
    const from = centroid(a[0]);
    const to = centroid(b[0]);
    const pointsA = a.flat();
    const pointsB = b.flat();
    const onB = edgeGrid(b);
    const onA = edgeGrid(a);
    // A point of a and the points of b it may land on, to try each turn
    // that brings them together: the centre of the hole farthest out (it
    // stays put however arcs are cut into lines), else the corner farthest out.
    const dist = (p, c) => Math.hypot(p[0] - c[0], p[1] - c[1]);
    const holeCentres = rings => rings.slice(1).map(centroid);
    const holeA = holeCentres(a).reduce((best, p) => (!best || dist(p, from) > dist(best, from) ? p : best), null);
    const far = holeA && dist(holeA, from) > 1 ? holeA
      : pointsA.reduce((best, p) => (dist(p, from) > dist(best, from) ? p : best));
    const reach = dist(far, from);
    const candidates = (far === holeA ? holeCentres(b) : pointsB).filter(q => Math.abs(dist(q, to) - reach) <= TOL * 2);
    for (const mirror of [false, true]) {
      const local = ([x, y]) => [mirror ? from[0] - x : x - from[0], y - from[1]];
      const [fx, fy] = local(far);
      for (const q of candidates) {
        const angle = Math.atan2(q[1] - to[1], q[0] - to[0]) - Math.atan2(fy, fx);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const move = p => { const [x, y] = local(p); return [to[0] + x * cos - y * sin, to[1] + x * sin + y * cos]; };
        if (!pointsA.every(p => onB(move(p)))) continue;
        // And back: every point of b on a's edges, so b is not a part of a.
        const back = ([x, y]) => {
          const dx = x - to[0];
          const dy = y - to[1];
          const lx = dx * cos + dy * sin;
          const ly = -dx * sin + dy * cos;
          return [mirror ? from[0] - lx : from[0] + lx, from[1] + ly];
        };
        if (pointsB.every(p => onA(back(p)))) return { mirror, angle, from, to };
      }
    }
    return null;
  }

  // Moves a picture placement (shared/engrave-image.js: centre offset from
  // the outline's box centre, turn in degrees) from part a to part b.
  // A mirrored part keeps the picture readable: only its place is mirrored.
  function movePlacement(placement, fit, boxA, boxB) {
    const centreA = [(boxA.minX + boxA.maxX) / 2, (boxA.minY + boxA.maxY) / 2];
    const centreB = [(boxB.minX + boxB.maxX) / 2, (boxB.minY + boxB.maxY) / 2];
    const p = [centreA[0] + (placement.dx || 0), centreA[1] + (placement.dy || 0)];
    const lx = fit.mirror ? fit.from[0] - p[0] : p[0] - fit.from[0];
    const ly = p[1] - fit.from[1];
    const cos = Math.cos(fit.angle);
    const sin = Math.sin(fit.angle);
    const x = fit.to[0] + lx * cos - ly * sin;
    const y = fit.to[1] + lx * sin + ly * cos;
    const turn = fit.angle * 180 / Math.PI + (fit.mirror ? -1 : 1) * (placement.rotation || 0);
    const rotation = Math.round((((turn % 360) + 540) % 360 - 180) * 1e6) / 1e6;
    const { dims, ...rest } = placement; // dims name a's lines, not b's
    return { ...rest, dx: x - centreB[0], dy: y - centreB[1], rotation };
  }

  const api = { match, movePlacement, TOL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  globalScope.NestPartMatch = api;
})(typeof window !== 'undefined' ? window : globalThis);
