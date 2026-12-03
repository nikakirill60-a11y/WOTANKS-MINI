const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = process.env.CITY_TANKS_INDEX ? path.dirname(path.resolve(process.env.CITY_TANKS_INDEX)) : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// Load catalogue, role registry and fleet tools without the DOM. CONFIG and GameState are stubs
// with the same names and shapes the real config.js provides for these helpers.
function load(owned, favorites = []) {
  const GameState = { owned: [...owned], favorites: [...favorites], selected: owned[0] };
  const ctx = vm.createContext({
    CONFIG: {
      NATIONS: { ussr: 'СССР', germany: 'Германия', britain: 'Британия', uk: 'Британия' },
      TIER_ROMAN: ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
    },
    GameState
  });
  for (const file of ['models/catalog.js', 'js/tank-roles.js', 'js/fleet-tools.js'])
    vm.runInContext(read(file), ctx, { filename: file });
  return vm.runInContext('({DB,FleetTools,GameState})', ctx);
}

test('search matches name, nation, class, tier and role; every typed word must match', () => {
  const { DB, FleetTools } = load(['NAT002', 'GB-011', 'TAS44']);
  FleetTools.state.query = '';
  assert.ok(FleetTools.matches('NAT002'), 'empty query shows everything');
  FleetTools.state.query = 'т-70';
  assert.deepEqual(['NAT002', 'GB-011'].map((id) => FleetTools.matches(id)), [true, false]);
  FleetTools.state.query = 'ссср лт';
  assert.equal(FleetTools.matches('NAT002'), true);
  assert.equal(FleetTools.matches('GB-011'), false);
  FleetTools.state.query = 'VII';
  assert.equal(FleetTools.matches('GB-011'), true, 'tier roman numeral is searchable, case-insensitive');
  FleetTools.state.query = 'нет-такой-машины';
  assert.equal(FleetTools.matches('NAT002'), false);
  assert.ok(DB.NAT002);
  FleetTools.state.query = '';
});

test('favourites-only filter shows just starred owned tanks and toggles through progress state', () => {
  const { FleetTools, GameState } = load(['NAT002', 'GB-011'], ['GB-011']);
  FleetTools.state.query = '';
  FleetTools.state.favOnly = true;
  assert.deepEqual(['NAT002', 'GB-011'].map((id) => FleetTools.matches(id)), [false, true]);
  assert.equal(FleetTools.toggleFavourite('NAT002'), true);
  assert.deepEqual([...GameState.favorites].sort(), ['GB-011', 'NAT002']); // sandbox arrays: compare by content
  assert.equal(FleetTools.toggleFavourite('GB-011'), false);
  assert.deepEqual([...GameState.favorites], ['NAT002']);
  // Tanks the player does not own can never be starred.
  assert.equal(FleetTools.toggleFavourite('TAS44'), false);
  assert.deepEqual([...GameState.favorites], ['NAT002']);
  FleetTools.state.favOnly = false;
});

test('comparison rows: numeric winners follow the stated direction and text rows never claim a winner', () => {
  const { DB, FleetTools } = load(['NAT002', 'GB-011']);
  const rows = FleetTools.compareRows('NAT002', 'GB-011');
  assert.equal(rows.length, FleetTools.COMPARE_ROWS.length);
  const byLabel = Object.fromEntries(rows.map((r) => [r.label, r]));
  const hp = byLabel['Здоровье'];
  assert.equal(hp.a, String(DB.NAT002.hp));
  assert.equal(hp.b, String(DB['GB-011'].hp));
  assert.equal(hp.win, DB.NAT002.hp === DB['GB-011'].hp ? null : DB.NAT002.hp > DB['GB-011'].hp ? 'a' : 'b');
  const reload = byLabel['Перезарядка, с'];
  assert.equal(reload.win, DB.NAT002.reload === DB['GB-011'].reload ? null : DB.NAT002.reload < DB['GB-011'].reload ? 'a' : 'b', 'shorter reload wins');
  assert.equal(byLabel['Класс'].win, null);
  assert.equal(byLabel['Роль'].win, null);
  // A missing turret armour value is shown as a dash and never wins.
  const tur = byLabel['Броня башни, мм'];
  if (DB.NAT002.turretArmor == null || DB['GB-011'].turretArmor == null) assert.equal(tur.win, null);
});

test('the save schema carries favourites, and a load drops stars on machines that are no longer owned', () => {
  const config = read('js/config.js'), profile = read('js/local-profile.js'), ui = read('js/ui.js');
  assert.match(config, /owned: \[STARTER_TANK\], favorites: \[\]/);
  assert.match(profile, /restored\.favorites = \[\.\.\.new Set\(restored\.favorites\)\]\.filter\(\(id\) => restored\.owned\.includes\(id\) && DB\[id\]\)/);
  assert.match(ui, /if \(!FleetTools\.matches\(id\)\) continue;/);
  assert.match(ui, /FleetTools\.decorate\(slot, id\);/);
});
