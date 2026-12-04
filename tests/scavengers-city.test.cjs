// «Мусорный квартал»: город 2000 × 2000 м как арена боя. Не входит в обычную ротацию карт.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console, Math });
for (const file of ['js/battle-space.js', 'js/sector-expansion.js', 'js/battle-ground.js',
  'js/battle-maps.js', 'js/scavengers.js', 'js/battle-navigation.js'])
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });

test('city arena is built from the blueprint with its own buildings and streets', () => {
  const arena = vm.runInContext('BattleMaps.cityArena(7)', ctx);
  assert.equal(arena.spec.name, 'Мусорный квартал');
  assert.equal(arena.spec.size[0], 2000);
  assert.ok(arena.walls.filter((w) => w.type === 'building').length > 200);
  assert.ok(arena.paths.length >= 20);
});

test('city is not in the random rotation', () => {
  const ids = vm.runInContext('Object.keys(BattleMaps.specs)', ctx);
  assert.ok(!ids.includes('scavengers'));
  for (let i = 0; i < 30; i++)
    assert.notEqual(vm.runInContext('BattleMaps.randomId()', ctx), 'scavengers');
});

test('players spawn on open ground, apart from each other, with a route to the centre', () => {
  for (const seed of [1, 7]) {
    const r = vm.runInContext(`(() => {
      const a = BattleMaps.cityArena(${seed}), nav = new BattleNavigation(a);
      return { spawns: a.spawns.players, routes: a.spawns.players.map((p) => nav.route({ x: p.x * 9, y: p.y * 9 }, { x: 0, y: 0 })) };
    })()`, ctx);
    assert.equal(r.spawns.length, 2);
    const [p, q] = r.spawns;
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 600, 'spawns apart');
    for (const route of r.routes) assert.ok(route && route.length > 0, 'route to centre');
  }
});
