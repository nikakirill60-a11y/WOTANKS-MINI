// «Мусорщики»: чистая логика режима. Отдельно от ротации ArcadeOps и «Безумных игр».
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({ console });
for (const file of ['models/catalog.js', 'js/scavengers.js'])
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
const S = vm.runInContext('Scavengers', ctx);
const DB = vm.runInContext('DB', ctx);

test('starter hull is the AM Gendron from the catalogue', () => {
  assert.equal(DB[S.STARTER_HULL].n, 'AM Gendron');
  assert.equal(DB[S.STARTER_HULL].cls, 'lt');
  assert.equal(S.availableInScavengers(S.STARTER_HULL), true);
  // Любой другой танк основного ангара скрыт в этом режиме, пока не собран из модулей.
  assert.equal(S.availableInScavengers('MS1'), false);
  assert.equal(S.availableInScavengers('MS1', ['MS1']), true);
});

test('zones grow more dangerous towards the centre', () => {
  assert.equal(S.zoneAt(900, 0).id, 'outskirts');
  assert.equal(S.zoneAt(500, 0).id, 'district');
  assert.equal(S.zoneAt(200, 0).id, 'downtown');
  assert.equal(S.zoneAt(10, 10).id, 'core');
  // Ящик и патруль в центре ценнее, чем на окраине.
  assert.equal(S.patrolFor('core').crate, 'elite');
  assert.equal(S.patrolFor('outskirts').crate, 'common');
  assert.ok(S.patrolFor('core').squad > S.patrolFor('outskirts').squad);
});

test('city is 2000 × 2000 with streets wide enough for any hull and alleys between buildings', () => {
  const city = S.makeCity(7);
  assert.equal(city.size, 2000);
  assert.ok(city.streetWidth >= 24);
  assert.ok(city.alleyWidth < city.streetWidth);
  assert.ok(city.blocks.length > 100);
  // Все дома внутри карты.
  for (const b of city.blocks) {
    assert.ok(b.x >= -1000 && b.x + b.w <= 1000, 'x in bounds');
    assert.ok(b.y >= -1000 && b.y + b.h <= 1000, 'y in bounds');
  }
  // Центр выше, чем окраина.
  const inner = city.blocks.filter((b) => b.zone === 'core' || b.zone === 'downtown').map((b) => b.floors);
  const outer = city.blocks.filter((b) => b.zone === 'outskirts').map((b) => b.floors);
  assert.ok(Math.min(...inner) >= 6);
  assert.ok(Math.max(...outer) <= 5);
  // Детерминированно по сиду.
  assert.deepEqual(S.makeCity(7).blocks, city.blocks);
});

test('players spawn apart on the outskirts, bots spread over the streets', () => {
  const city = S.makeCity(7);
  const { players, botSpots } = S.placeSpawns(city, 4, 7);
  assert.equal(players.length, 4);
  for (const p of players) assert.equal(S.zoneAt(p.x, p.y).id, 'outskirts');
  for (let i = 0; i < players.length; i++)
    for (let j = i + 1; j < players.length; j++)
      assert.ok(Math.hypot(players[i].x - players[j].x, players[i].y - players[j].y) >= 600);
  assert.ok(botSpots.length > 20);
  assert.ok(new Set(botSpots.map((b) => b.zone)).size >= 3);
});

test('crates: fuel always, modules by zone, rare chance grows inward', () => {
  let seed = 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const common = Array.from({ length: 400 }, () => S.openCrate('common', random));
  const elite = Array.from({ length: 400 }, () => S.openCrate('elite', random));
  for (const crate of [...common, ...elite]) assert.equal(crate[0].kind, 'fuel');
  const count = (list, pred) => list.flat().filter(pred).length;
  const rares = (list) => count(list, (i) => i.kind === 'module' && i.rare);
  assert.ok(rares(elite) > rares(common) * 2);
  const litres = (list) => list.map((c) => c[0].litres);
  assert.ok(Math.min(...litres(elite)) >= 60);
  assert.ok(Math.max(...litres(common)) <= 40);
});

test('fuel: engine off burns nothing, weight and steel plates raise the burn', () => {
  assert.equal(S.fuelRate('lt', [], { engineOn: false, moving: true }), 0);
  const idle = S.fuelRate('lt', [], { engineOn: true, moving: false });
  const moving = S.fuelRate('lt', [], { engineOn: true, moving: true });
  const heavy = S.fuelRate('ht', [], { engineOn: true, moving: true });
  const plated = S.fuelRate('lt', ['steel', 'steel'], { engineOn: true, moving: true });
  assert.ok(idle > 0 && idle < moving);
  assert.ok(heavy > moving);
  assert.ok(plated > moving);
  // Сетка почти не весит и почти не меняет расход.
  const meshed = S.fuelRate('lt', ['mesh'], { engineOn: true, moving: true });
  assert.ok(meshed / moving < 1.01);
});

test('empty tank stalls the tank and never goes negative', () => {
  const step = S.burn(0.5, 1, 1);
  assert.equal(step.litres, 0);
  assert.equal(step.stalled, true);
  const ok = S.burn(10, 1, 1);
  assert.equal(ok.stalled, false);
  assert.equal(ok.litres, 9);
});

test('armour: steel is heavy, mesh is nearly weightless, logs can tow', () => {
  assert.ok(S.ARMOR.steel.massT > 10 * S.ARMOR.mesh.massT);
  assert.ok(S.ARMOR.steel.faceMul < 1);
  assert.ok(S.ARMOR.mesh.rpgMul < 1 && S.ARMOR.mesh.topMul < 1);
  assert.equal(S.ARMOR.logs.tow, true);
  assert.ok(Math.abs((S.massTons('lt', ['steel']) - S.massTons('lt', [])) - S.ARMOR.steel.massT) < 1e-9);
});

test('assembly: a naked hull drives but does not fire', () => {
  const hull = { classId: 'lt' };
  const engine = { hp: 300, massT: 0.6 };
  const r = S.checkBuild({ hull, engine });
  assert.equal(r.ok, true);
  assert.equal(r.moves, true);
  assert.equal(r.fires, false);
});

test('assembly: ring diameter, gun size, overweight and engine power all block a build', () => {
  const hull = { classId: 'mt' };
  const engine = { hp: 500, massT: 1 };
  const turret = { ringMm: 1600, massT: 2, maxGunMm: 105 };
  const gun = { caliberMm: 85, massT: 1.5 };
  assert.equal(S.checkBuild({ hull, engine, turret, gun }).ok, true);

  const wrongRing = { ...turret, ringMm: 1400 };
  assert.match(S.checkBuild({ hull, engine, turret: wrongRing, gun }).reason, /погон/);

  const bigGun = { caliberMm: 128, massT: 1.5 };
  assert.match(S.checkBuild({ hull, engine, turret, gun: bigGun }).reason, /орудие/i);

  const heavyGun = { caliberMm: 85, massT: 40 };
  assert.match(S.checkBuild({ hull, engine, turret, gun: heavyGun }).reason, /Перегруз/);

  const weakEngine = { hp: 50, massT: 1 };
  assert.match(S.checkBuild({ hull, engine: weakEngine, turret, gun }).reason, /слаб/);
});

test('assembly: a hull without a turret ring cannot take a turret at all', () => {
  const r = S.checkBuild({
    hull: { classId: 'td' }, engine: { hp: 800, massT: 1 },
    turret: { ringMm: 1600, massT: 2, maxGunMm: 105 }, gun: { caliberMm: 85, massT: 1 }
  });
  assert.equal(r.ok, false);
});

test('ledger: loot survives only through extraction; death or leaving burns the bag', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  const ledger = S.createLedger(storage);
  assert.throws(() => ledger.pickUp({ kind: 'fuel' }), /не начат/);

  ledger.startSortie();
  ledger.pickUp({ kind: 'fuel', litres: 40 });
  ledger.pickUp({ kind: 'module', slot: 'gun' });
  assert.equal(ledger.bagSize(), 2);
  assert.equal(ledger.lose(), 2);
  assert.equal(ledger.stash().length, 0);

  ledger.startSortie();
  ledger.pickUp({ kind: 'module', slot: 'hull', rare: true });
  assert.equal(ledger.extract(), 1);
  assert.equal(ledger.stash().length, 1);
  assert.equal(ledger.bagSize(), 0);

  // Новый рейд не видит старую сумку; запас остаётся.
  ledger.startSortie();
  ledger.pickUp({ kind: 'fuel', litres: 20 });
  ledger.lose();
  assert.equal(ledger.stash().length, 1);
});

test('separate mode: rotation modes are untouched and no new mode is registered there', () => {
  const arcade = fs.readFileSync(path.join(root, 'js/arcade-ops.js'), 'utf8');
  assert.ok(!/scavenger|мусорщ/i.test(arcade));
});
