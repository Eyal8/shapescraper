// Cross-check the native geometry against the existing phone implementation.
// No application startup, ads, network, or persistent data is involved.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'src/game.html'), 'utf8');
const start = source.indexOf('  const SIDES =');
const end = source.indexOf('  // ---------- three.js setup');
if (start < 0 || end <= start) throw new Error('Phone geometry section not found');
const sandbox = { PC: require('polygon-clipping') };
vm.runInNewContext(source.slice(start, end) + `
  const kinds = ['square','circle','triangle','pentagon','hexagon','octagon','cross','heart','star'];
  output = kinds.map(shape => {
    const initial = regular(shape, 3.2 * 3.2 * (shape === 'square' ? 1 : .86), 0, 0);
    return {
      shape,
      outline: regular(shape, 1, 0, 0)[0][0],
      overlaps: [[.35, false], [-.7, true], [1.8, false]].map(([offset, alongX]) => ({
        offset, alongX,
        area: area(PC.intersection(initial, translate(initial, alongX ? offset : 0, alongX ? 0 : offset)))
      }))
    };
  });
`, sandbox, { timeout: 10000 });
process.stdout.write(JSON.stringify(sandbox.output));
