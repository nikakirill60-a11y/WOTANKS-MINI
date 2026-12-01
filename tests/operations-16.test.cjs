const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const root = process.env.CITY_TANKS_INDEX
  ? path.dirname(process.env.CITY_TANKS_INDEX)
  : path.join(__dirname, '..');
function rules() {
  const g = { navigation: {}, fieldStores: {} },
    ctx = vm.createContext({
      document: { documentElement: { dataset: { channel: 'preview' } } },
      GameState: g,
      DB: { light: { cls: 'lt', speed: 60 }, heavy: { cls: 'ht', speed: 32 }, td: { cls: 'td', speed: 35 } },
      CONFIG: { CONSUMABLES: [{ name: 'Ремкомплект', shortName: 'РЕМ', cost: 500 }] },
      saveProgress() {},
      spawnParticles() {},
      updateScoreboard() {},
      creditDamage() {},
      finishUnit(u) {
        if (!u.hp) u.dead = true;
      },
      TrackDrive: { place() {} },
      TrackContact: {
        move(u, x, y) {
          u.x += x;
          u.y += y;
        }
      },
      BotAI: { attach() {} }
    });
  for (const f of ['arcade-ops', 'field-stores'])
    vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx);
  const api = vm.runInContext('({ArcadeOps,FieldStores})', ctx),
    { ArcadeOps: ops, FieldStores: stock } = api;
  function match(id, rng = () => 0.11) {
    const units = ['player', 'ally', 'ally', 'enemy', 'enemy', 'enemy'].map((team, i) => ({
      id: i % 2 ? 'heavy' : 'light',
      team,
      x: 10 + i * 5,
      y: 0,
      angle: 0,
      hp: 100,
      maxHp: 100,
      reloadTime: 1000,
      shotDelay: 200,
      critTimers: { engine: 0 },
      magSize: 1,
      dmg: 40
    }));
    g.player = units[0];
    return new ops.Match(id, units, units[0], rng);
  }
  return { ops, stock, match, g };
}
test('one UTC calendar wraps before/after epoch, no visit-, timezone- or profile-dependent rerolls', () => {
  const { ops } = rules(),
    { epoch, windowMs: span } = ops;
  assert.equal(span, 72 * 3600000);
  for (let n = -6; n < 18; n++) {
    const a = ops.current(epoch + n * span),
      b = ops.current(epoch + (n + 1) * span - 1),
      c = ops.current(b.end);
    assert.equal(a.mode, b.mode);
    assert.equal(a.next, c.mode);
    assert.equal(a.end, epoch + (n + 1) * span);
    assert.equal(a.mode, ops.current(epoch + (n + 6) * span).mode);
  }
  assert.equal(new Set(ops.modes.map((m) => m.id)).size, 6);
});
test('Big Boss: exactly one buffed boss on each side, 5/1 scoring, unlimited returns, stop once at 30', () => {
  const { match } = rules(),
    op = match('boss'),
    [p, ally, , enemy, other] = op.units;
  assert.equal(op.units.filter((u) => u.op.boss).length, 2);
  assert.equal(p.op.boss, true);
  assert.equal(enemy.op.boss, true);
  assert.equal(p.maxHp, 500);
  assert.equal(p.hp, p.maxHp);
  assert.ok(p.reloadTime < ally.reloadTime);
  assert.ok(p.shotDelay < ally.shotDelay);
  const x = enemy.x;
  assert.ok(op.activate(p));
  assert.ok(enemy.x > x);
  assert.ok(enemy.hp < enemy.maxHp);
  assert.equal(op.activate(p), false);
  other.dead = true;
  op.tick(0.01);
  assert.equal(op.score[0], 1);
  op.tick(4.1);
  assert.equal(other.dead, false);
  assert.equal(other.op.lives, Infinity);
  for (let i = 0; i < 5; i++) {
    enemy.hp = 0;
    enemy.dead = true;
    op.tick(0.01);
    assert.equal(op.winner, null);
    op.tick(4.1);
    assert.equal(enemy.hp, 500);
  }
  assert.equal(op.score[0], 26);
  enemy.dead = true;
  assert.equal(op.tick(0.1), 0);
  op.tick(0.2);
  assert.equal(op.score[0], 31);
  assert.equal(enemy.dead, true);
});
test('Big Boss support effects have different outcomes and hit only the intended team', () => {
  const { match } = rules(),
    op = match('boss'),
    [, u, v, e, f] = op.units;
  u.op.active = 'heal';
  v.hp = 25;
  e.hp = 10;
  op.activate(u);
  assert.equal(v.hp, 50);
  assert.equal(e.hp, 10);
  u.op.active = 'well';
  u.op.ready = 0;
  op.activate(u);
  const old = f.x;
  op.tick(0.3);
  assert.ok(f.x < old);
  u.op.active = 'poison';
  u.op.ready = 0;
  op.activate(u);
  const hp = f.hp;
  op.tick(0.3);
  assert.ok(f.hp < hp);
  assert.equal(v.hp, 50);
  u.op.active = 'blast';
  u.op.ready = 0;
  op.activate(u);
  assert.ok(f.hp < hp - 5);
  assert.equal(v.hp, 50);
});
test('Gravity and hybrid use recoil and impact lift plus class-limited, cooldown-limited boosters', () => {
  for (const id of ['gravity', 'hybrid']) {
    const { match } = rules(),
      op = match(id),
      [p, heavy, , v] = op.units;
    assert.equal(op.canJump(heavy), false);
    assert.equal(op.jump(heavy), false);
    assert.ok(op.jump(p));
    assert.ok(p.airborne && p.riseSpeed >= 8);
    assert.equal(op.jump(p), false);
    heavy.dmg = 100;
    op.fired(heavy);
    assert.ok(heavy.riseSpeed > 0);
    op.hit(heavy, v, 10);
    assert.ok(v.riseSpeed > 0);
    op.tick(15);
    assert.ok(op.jump(p));
    p.dead = true;
    op.tick(0.01);
    assert.equal(p.op.lives, id === 'hybrid' ? 2 : 0);
  }
});
test('Uprising and hybrid: earned blood, two distinct offers, no overspend, no fourth life or ordinary sudden death', () => {
  for (const id of ['uprising', 'hybrid']) {
    const { match } = rules(),
      op = match(id),
      p = op.player,
      e = op.units[3];
    op.hit(p, e, 85);
    assert.equal(p.op.blood, 2);
    p.dead = true;
    op.tick(0.01);
    assert.equal(p.op.lives, 2);
    assert.equal(op.winner, null);
    assert.equal(p.op.choices.length, 2);
    assert.notEqual(...p.op.choices);
    assert.equal(op.choose(p, -1), false);
    const offered = p.op.choices[0];
    assert.ok(op.choose(p, 0));
    assert.equal(p.op.active, offered);
    assert.equal(op.choose(p, 0), false);
    op.tick(8.2);
    assert.equal(p.dead, false);
    assert.equal(p.hp, p.maxHp);
    for (let k = 0; k < 2; k++) {
      p.dead = true;
      op.tick(0.01);
      op.tick(9);
    }
    assert.equal(p.dead, true);
    assert.equal(p.op.lives, 0);
    assert.equal(op.winner, null);
    for (const u of op.units.slice(1, 3)) {
      u.dead = true;
      u.op.lives = 1;
    }
    assert.equal(op.tick(0.01), 1);
  }
});
test('Mad Games: one active + one passive per tank; cloak, rewind, chain, double and feign all execute', () => {
  const { match } = rules(),
    op = match('mad', () => 0.5),
    p = op.player,
    e = op.units[3];
  assert.ok(op.units.every((u) => u.op.active && u.op.passive));
  p.op.passive = 'leech';
  p.hp = 20;
  op.hit(p, e, 20);
  assert.equal(p.hp, 27);
  p.op.active = 'cloak';
  assert.ok(op.activate(p));
  assert.ok(op.hidden(p));
  op.fired(p);
  assert.equal(op.hidden(p), false);
  p.op.active = 'double';
  p.op.ready = 0;
  assert.ok(op.activate(p));
  assert.equal(p.op.double, true);
  op.fired(p);
  assert.equal(p.op.double, false);
  p.op.active = 'rewind';
  p.op.ready = 0;
  p.op.history = [{ x: 5, y: 8, a: 1, hp: 76 }];
  assert.ok(op.activate(p));
  assert.deepEqual([p.x, p.y, p.hp], [5, 8, 76]);
  p.op.active = 'chain';
  p.op.ready = 0;
  op.activate(p);
  assert.ok(op.units.slice(3).every((u) => u.hp < 100));
  assert.equal(op.units[1].hp, 100);
  p.op.active = 'feign';
  p.op.ready = 0;
  assert.ok(op.activate(p));
  assert.ok(op.hidden(p));
  assert.equal(p.dead, undefined);
  op.tick(8);
  assert.equal(op.hidden(p), false);
  for (const u of op.units.slice(3)) u.dead = true;
  assert.equal(op.tick(0.01), 0);
  op.tick(20);
  assert.ok(op.units.slice(3).every((u) => u.dead));
});
test('Burning Games: drain, damage heals, area death blast once, one respawn and team elimination', () => {
  const { match } = rules(),
    op = match('burn'),
    p = op.player,
    e = op.units[3];
  op.tick(1);
  assert.ok(p.hp < 100 && p.hp > 0);
  p.hp = 40;
  op.hit(p, e, 20);
  assert.equal(p.hp, 53);
  const hp = e.hp,
    ally = op.units[1].hp;
  p.dead = true;
  op.tick(0.01);
  assert.ok(e.hp < hp - 10);
  assert.ok(op.units[1].hp > ally - 1);
  const blast = e.hp;
  op.tick(0.01);
  assert.ok(e.hp > blast - 1);
  op.tick(4.1);
  assert.equal(p.hp, 100);
  assert.equal(p.op.lives, 1);
  p.dead = true;
  op.tick(0.01);
  op.tick(6);
  assert.equal(p.dead, true);
});
test('depot purchases and per-driver cumulative receipts: atomic quantities, no charge for rejects, bots or repeats', () => {
  const { g, stock } = rules();
  g.fieldStores = stock.empty();
  g.SILVER = 200;
  g.player = {};
  assert.ok(stock.buy(g, 'ap', 10));
  assert.deepEqual([g.SILVER, g.fieldStores.ap], [100, 10]);
  for (const n of [-1, 0, 0.5, NaN, 1000000]) assert.equal(stock.buy(g, 'ap', n), false);
  assert.equal(stock.buy(g, 'ap', 11), false);
  assert.ok(stock.consume(g.player, 'ap', 2));
  assert.equal(stock.consume(g.player, 'ap', 9), false);
  assert.ok(stock.consume({}, 'ap', 900));
  assert.equal(g.fieldStores.ap, 8);
  const remote = { driverSeat: 2 };
  assert.equal(stock.consume(remote, 'ap', 2), false);
  remote.storeLedger = stock.ledger({ ap: 3, smoke: 1 });
  assert.ok(stock.consume(remote, 'ap', 2));
  assert.equal(stock.consume(remote, 'ap', 2), false);
  assert.equal(g.fieldStores.ap, 8);
  const paid = stock.empty();
  stock.settle(remote.storeLedger.used, paid);
  stock.settle(remote.storeLedger.used, paid);
  assert.equal(g.fieldStores.ap, 6);
  assert.equal(g.SILVER, 100);
  assert.equal(stock.restore({ ap: -3, he: 0.4, fast: 9999999 }).fast, 99999);
  assert.equal(stock.restore({ ap: 0 }).he, 0);
});
test('web preview takes the UTC period from its own HTTP clock; offline failure never invents a server time', async () => {
  const file = fs.readFileSync(path.join(root, 'js/arcade-ops.js'), 'utf8'),
    host = Date.UTC(2026, 11, 30),
    calls = [];
  class WrongClock extends Date {
    static now() {
      return Date.UTC(2026, 10, 22);
    }
  }
  const ctx = vm.createContext({
    Date: WrongClock,
    performance: { now: () => 100 },
    location: { protocol: 'https:' },
    AbortSignal,
    fetch: async (url, opt) => {
      calls.push([url, opt.method]);
      return { ok: true, headers: { get: () => new Date(host).toUTCString() } };
    }
  });
  const api = vm.runInContext(file + ';ArcadeOps', ctx);
  assert.equal(api.now(), WrongClock.now());
  await api.syncClock();
  assert.equal(api.now(), host);
  await api.syncClock();
  assert.equal(calls.length, 1);
  assert.match(calls[0][0], /^index\.html\?/);
  assert.equal(calls[0][1], 'HEAD');
  const offline = vm.runInNewContext(file + ';ArcadeOps', {
    Date: WrongClock,
    performance: { now: () => 100 },
    location: { protocol: 'file:' },
    fetch() {
      throw Error('network from file:');
    }
  });
  await offline.syncClock();
  assert.equal(offline.now(), WrongClock.now());
});
