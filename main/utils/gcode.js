'use strict';

// GRBL G-code for a laser (LaserGRBL and similar senders) from laser-paths.js
// output. Millimetres, absolute, origin at the sheet's bottom-left corner.
// Every path is wrapped in M5 / M4: the laser is off for each rapid move
// even when GRBL's laser mode ($32) is off. M4 scales power with speed,
// which suits diode lasers and corners. The sheet outline is never cut.
function gcodeFromPaths(paths, {
  bbox, name = 'sheet', cutSpeed, cutPower = 100, engraveSpeed, engravePower = 20, passes = 1, maxPower = 1000,
}) {
  const n = value => Number(value.toFixed(3));
  const x = point => n(point[0] - bbox.minX);
  const y = point => n(point[1] - bbox.minY);
  const power = percent => Math.round(Math.min(100, Math.max(0, percent)) / 100 * maxPower);
  const lines = [
    `; ${String(name).replace(/[\r\n]+/g, ' ')} - Kenzap Nesting`,
    `; ${n(bbox.maxX - bbox.minX)} x ${n(bbox.maxY - bbox.minY)} mm, origin bottom-left`,
    // Readable settings: senders show the file as is, so open it in a text editor.
    `; Cut: ${Math.round(cutSpeed)} mm/min (F), power ${cutPower}% = S${power(cutPower)} of ${maxPower}, ${passes} pass(es)`,
    `; Engrave: ${Math.round(engraveSpeed)} mm/min (F), power ${engravePower}% = S${power(engravePower)} of ${maxPower}`,
    'G21',
    'G90',
    'M5',
  ];
  for (const path of paths) {
    if (path.kind === 'sheet' || path.points.length < 2) continue;
    const engrave = path.kind === 'engrave';
    const speed = Math.round(engrave ? engraveSpeed : cutSpeed);
    const strength = power(engrave ? engravePower : cutPower);
    const points = path.closed ? [...path.points, path.points[0]] : path.points;
    for (let pass = 0; pass < (engrave ? 1 : passes); pass++) {
      lines.push(`G0 X${x(points[0])} Y${y(points[0])}`, `M4 S${strength}`);
      points.slice(1).forEach((point, i) => lines.push(`G1 X${x(point)} Y${y(point)}${i === 0 ? ` F${speed}` : ''}`));
      lines.push('M5');
    }
  }
  lines.push('G0 X0 Y0', 'M2', '');
  return lines.join('\n');
}

module.exports = { gcodeFromPaths };
