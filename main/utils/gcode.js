'use strict';

// GRBL G-code for a laser (LaserGRBL and similar senders) from laser-paths.js
// output. Millimetres, absolute, origin at the sheet's bottom-left corner.
// Every path is wrapped in M5 / M4: the laser is off for each rapid move
// even when GRBL's laser mode ($32) is off. M4 (the default) scales power
// with speed, which suits diode lasers and corners; M3 keeps it constant.
// The sheet outline is never cut. Part pictures (images, see
// raster-engrave.js) are engraved first, then engraving lines, then cuts,
// so nothing is burnt on a part that has already dropped out.
// passOrder 'sheet' cuts every contour once, then again, so the wood cools
// between passes and parts drop out at the end; 'part' gives each contour all
// its passes before moving on.
const { rasterGcode } = require('./raster-engrave');

const DIRECTIONS = { 0: 'horizontal', 90: 'vertical', 45: 'diagonal /', 135: 'diagonal \\' };

function gcodeFromPaths(paths, {
  bbox, name = 'sheet', cutSpeed, cutPower = 100, engraveSpeed, engravePower = 20, passes = 1, passOrder = 'sheet', maxPower = 1000, mode = 'M4',
  images = null,
}) {
  const laserOn = mode === 'M3' ? 'M3' : 'M4';
  const n = value => Number(value.toFixed(3));
  const x = point => n(point[0] - bbox.minX);
  const y = point => n(point[1] - bbox.minY);
  const power = percent => Math.round(Math.min(100, Math.max(0, percent)) / 100 * maxPower);
  const lines = [
    `; ${String(name).replace(/[\r\n]+/g, ' ')} - Kenzap Nesting`,
    `; ${n(bbox.maxX - bbox.minX)} x ${n(bbox.maxY - bbox.minY)} mm, origin bottom-left`,
    // Readable settings: senders show the file as is, so open it in a text editor.
    `; Cut: ${Math.round(cutSpeed)} mm/min (F), power ${cutPower}% = S${power(cutPower)} of ${maxPower}, ${passes} pass(es)${passes > 1 ? (passOrder === 'part' ? ', all passes per contour' : ', whole sheet per pass') : ''}`,
    `; Engrave: ${Math.round(engraveSpeed)} mm/min (F), power ${engravePower}% = S${power(engravePower)} of ${maxPower}`,
    `; Laser mode: ${laserOn} (${laserOn === 'M3' ? 'constant' : 'dynamic'} power)`,
  ];
  if (images?.parts?.length) {
    const angles = Array.isArray(images.angles) && images.angles.length ? images.angles : [0];
    const passes = Math.max(1, images.passes || 1);
    const sweeps = Array.from({ length: passes }, (_, pass) => angles[pass % angles.length])
      .map(angle => DIRECTIONS[angle] || `${angle}°`).join(' + ');
    lines.push(`; Images: ${Math.round(images.speed)} mm/min (F), power up to ${images.power}% = S${power(images.power)} of ${maxPower}, `
      + `${images.linesPerMm} lines/mm, ${images.mode}, ${passes} pass(es): ${sweeps}`);
  }
  lines.push('G21', 'G90', 'M5');
  if (images?.parts?.length) {
    // One by one: a big picture is millions of lines, too many to spread
    // into push() as arguments (Maximum call stack size exceeded).
    for (const line of rasterGcode(images.parts, {
      ...images, maxPower, laserOn, point: (px, py) => `X${n(px - bbox.minX)} Y${n(py - bbox.minY)}`,
    })) lines.push(line);
  }
  const drawn = paths.filter(path => path.kind !== 'sheet' && path.points.length >= 2);
  const cuts = drawn.filter(path => path.kind !== 'engrave');
  const runs = passOrder === 'part'
    ? drawn.flatMap(path => Array(path.kind === 'engrave' ? 1 : passes).fill(path))
    : [...drawn.filter(path => path.kind === 'engrave'), ...Array.from({ length: passes }, () => cuts).flat()];
  for (const path of runs) {
    const engrave = path.kind === 'engrave';
    const speed = Math.round(engrave ? engraveSpeed : cutSpeed);
    const strength = power(engrave ? engravePower : cutPower);
    const points = path.closed ? [...path.points, path.points[0]] : path.points;
    lines.push(`G0 X${x(points[0])} Y${y(points[0])}`, `${laserOn} S${strength}`);
    points.slice(1).forEach((point, i) => lines.push(`G1 X${x(point)} Y${y(point)}${i === 0 ? ` F${speed}` : ''}`));
    lines.push('M5');
  }
  lines.push('G0 X0 Y0', 'M2', '');
  return lines.join('\n');
}

module.exports = { gcodeFromPaths };
