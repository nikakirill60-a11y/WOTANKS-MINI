// Regression: TAS44 hull roof across the turret seat, and NAT063 gun mantlet.
// Geometry is read straight from the shipped mesh files (Int16 mm vertices, Uint16 triangles).
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = process.env.CITY_TANKS_INDEX ? path.dirname(path.resolve(process.env.CITY_TANKS_INDEX)) : path.join(__dirname, '..');

function mesh(file) {
  const src = fs.readFileSync(path.join(root, 'models', file), 'utf8');
  return JSON.parse(src.slice('BattleModels.receive('.length, -3));
}
function triangles(data, kind) {
  const out = [];
  for (const [k, pos, idx] of data.meshes.filter((m) => m[0] === kind)) {
    const v = Buffer.from(pos, 'base64'), f = Buffer.from(idx, 'base64');
    const V = []; for (let i = 0; i < v.length; i += 6) V.push([v.readInt16LE(i), v.readInt16LE(i + 2), v.readInt16LE(i + 4)]);
    for (let i = 0; i < f.length; i += 6) out.push([V[f.readUInt16LE(i)], V[f.readUInt16LE(i + 2)], V[f.readUInt16LE(i + 4)]]);
  }
  return out;
}
// Highest surface straight down at (x,z) mm, and front-most surface straight back at (x,y) mm.
function topY(T, x, z) {
  let best = null;
  for (const [A, B, C] of T) {
    const d = (B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((B[0] - x) * (C[2] - z) - (C[0] - x) * (B[2] - z)) / d, v = ((C[0] - x) * (A[2] - z) - (A[0] - x) * (C[2] - z)) / d, w = 1 - u - v;
    if (u >= -1e-9 && v >= -1e-9 && w >= -1e-9) { const y = u * A[1] + v * B[1] + w * C[1]; if (best === null || y > best) best = y; }
  }
  return best;
}
function frontZ(T, x, y) {
  let best = null;
  for (const [A, B, C] of T) {
    const d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((B[0] - x) * (C[1] - y) - (C[0] - x) * (B[1] - y)) / d, v = ((C[0] - x) * (A[1] - y) - (A[0] - x) * (C[1] - y)) / d, w = 1 - u - v;
    if (u >= -1e-9 && v >= -1e-9 && w >= -1e-9) { const z = u * A[2] + v * B[2] + w * C[2]; if (best === null || z > best) best = z; }
  }
  return best;
}
const triCount = (data) => data.meshes.reduce((n, m) => n + Buffer.from(m[2], 'base64').length / 6, 0);

test('TAS44 hull has a roof over the whole turret seat, at the turret ring height', () => {
  const d = mesh('44m-tas.mesh.js'), body = triangles(d, 'body');
  let misses = [];
  for (let z = -350; z <= 1400; z += 50) for (let x = -1150; x <= 1150; x += 50) {
    const y = topY(body, x, z);
    if (y === null || Math.abs(y - 2030) > 2) misses.push([x, z, y]);
  }
  assert.deepEqual(misses, [], 'no roof gap across the turret seat');
});

test('TAS44 triangle count matches the parts it ships', () => {
  const d = mesh('44m-tas.mesh.js');
  assert.equal(d.triangles, triCount(d));
});

test('NAT063 turret front is closed around the gun axis, so the barrel leaves a mantlet', () => {
  const d = mesh('national-063.mesh.js'), T = triangles(d, 'turret');
  for (const y of [200, 300, 400, 500, 560]) for (const x of [-350, 0, 350]) {
    // A plate stands in front (cheeks and mantlet sit at 1700–1800 mm); an open gap shows the inner wall near -1340 mm.
    const z = frontZ(T, x, y);
    assert.ok(z !== null && z > 1700 && z < 1800, `front surface at x=${x} y=${y} is ${z}`);
  }
});

test('NAT063 triangle count matches the parts it ships, and the gun seat is unchanged', () => {
  const d = mesh('national-063.mesh.js');
  assert.equal(d.triangles, triCount(d));
  assert.deepEqual(d.gunPivot, [0.0009272843599319458, 0.13, 1.43]);
});

test('the generators carry the same two fixes, so a rebuild keeps them', () => {
  const hun = fs.readFileSync(path.join(root, 'tools', 'hungarian_models.py'), 'utf8');
  const nat = fs.readFileSync(path.join(root, 'tools', 'national_models.py'), 'utf8');
  assert.match(hun, /def seal_turret_seat\(d\)/);
  assert.match(hun, /if model=='TAS44': d=seal_turret_seat\(d\)/);
  assert.match(nat, /def add_gun_mantlet\(data\)/);
  assert.match(nat, /add_gun_mantlet\(data\)\n    return 'national-'/);
});
