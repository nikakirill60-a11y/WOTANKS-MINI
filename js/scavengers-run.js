// «Мусорщики»: выполнение рейда поверх обычного боя. Правила — в scavengers.js.
// Лут — ящики на улицах, топливо — из бака, вывоз — у ворот (точка спавна игрока).
const ScavengersRun = (() => {
  const CRATE_CHANCE = { outskirts: 0.15, district: 0.3, downtown: 0.5, core: 0.7 };
  const SCALE = 9;                 // world units per metre
  const GATE_RADIUS = 25;          // м, зона вывоза
  const HOLD_TIME = 3;             // с стоять в зоне вывоза
  const LEAVE_DISTANCE = 60;       // м: вывоз засчитывается только после выезда от ворот
  const STALL_LIMIT = 60;          // с без топлива — рейд потерян (пешком пока нет)
  const PICKUP_RADIUS = 6;         // м до ящика
  // Запас лута живёт в прогрессе игрока (GameState.scavStash): уходит в облачное сохранение аккаунта.
  const storage = {
    getItem: () => JSON.stringify({ items: Array.isArray(GameState.scavStash) ? GameState.scavStash : [] }),
    setItem: (_k, v) => { GameState.scavStash = JSON.parse(v).items; saveProgress(); }
  };
  let ledger = null;
  const book = () => ledger || (ledger = Scavengers.createLedger(storage));
  let run = null;

  function placeCrates(city, seed) {
    const r = Scavengers.rng(seed ^ 0x51ed), half = city.size / 2, out = [];
    for (const st of city.streets)
      for (let t = -half + 60; t < half - 60; t += 150) {
        const x = st.axis === 'x' ? t : st.at, y = st.axis === 'x' ? st.at : t;
        const zone = Scavengers.zoneAt(x, y);
        if (r() < CRATE_CHANCE[zone.id]) out.push({ x, y, kind: zone.crate, zone: zone.id });
      }
    return out;
  }

  // Вызывается при запуске боя, после создания машин игрока.
  function start(arena, player) {
    book().startSortie();
    const gate = arena.bases[0];
    run = {
      player,
      gate: { x: gate.x / SCALE, y: gate.y / SCALE },
      crates: placeCrates(arena.city, arena.spec.seed),
      litres: Scavengers.TANK_LITRES,
      armor: (GameState.scavArmor || []).filter((id) => Scavengers.ARMOR[id]),
      stalled: false,
      stalledFor: 0,
      holdFor: 0,
      left: false,
      picked: 0,
      done: null,
      hud: null
    };
    run.hud = document.getElementById('scav-hud');
    if (run.hud) run.hud.hidden = false;
    refreshHud();
    return run;
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const metres = (u) => ({ x: u.x / SCALE, y: u.y / SCALE });
  const speedOf = (u) => Math.abs(u.speedKmh || 0);

  function refreshHud() {
    if (!run || !run.hud) return;
    const p = metres(run.player);
    let near = Infinity;
    for (const c of run.crates) near = Math.min(near, dist(p, c));
    const fuel = run.stalled ? 'ПУСТО' : `${Math.round(run.litres)} л`;
    run.hud.textContent = `Топливо: ${fuel} · В сумке: ${book().bagSize()} · Ящик: ${
      Number.isFinite(near) ? Math.round(near) + ' м' : '—'} · Голый корпус, без стрельбы · Вывоз у ворот`;
  }

  function finish(outcome) {
    if (!run || run.done) return outcome;
    run.done = outcome;
    run.outcome = outcome;
    run.count = outcome === 'extracted' ? book().extract() : book().lose();
    if (run.hud) run.hud.hidden = true;
    return outcome;
  }

  // Возвращает true, когда рейд закончен и бой уже завершён.
  function tick(dt) {
    if (!run || run.done) return false;
    const p = run.player;
    if (p.dead) {
      finish('lost');
      endBattle(false);
      return true;
    }
    const moving = speedOf(p) > 0.5;
    const lps = Scavengers.fuelRate(DB[p.id].cls, run.armor, { engineOn: !run.stalled, moving });
    const step = Scavengers.burn(run.litres, lps, dt);
    run.litres = step.litres;
    if (step.stalled && !run.stalled) {
      run.stalled = true;
      combatMessage('Бак пуст: танк глохнет', '#ffb37a');
    }
    if (run.stalled) {
      run.stalledFor += dt;
      if (run.stalledFor >= STALL_LIMIT) {
        finish('lost');
        endBattle(false);
        return true;
      }
    }
    const here = metres(p);
    for (let i = run.crates.length - 1; i >= 0; i--) {
      const c = run.crates[i];
      if (dist(here, c) > PICKUP_RADIUS) continue;
      run.crates.splice(i, 1);
      for (const item of Scavengers.openCrate(c.kind, Math.random)) {
        if (item.kind === 'fuel') {
          run.litres = Math.min(Scavengers.TANK_LITRES, run.litres + item.litres);
          if (run.stalled && run.litres > 0) {
            run.stalled = false;
            run.stalledFor = 0;
            combatMessage('Танк снова на ходу', '#9fe0ff');
          }
        } else {
          book().pickUp(item);
          run.picked++;
        }
      }
    }
    const gateDist = dist(here, run.gate);
    if (gateDist > LEAVE_DISTANCE) run.left = true;
    if (run.left && gateDist <= GATE_RADIUS && speedOf(p) < 1) run.holdFor += dt;
    else run.holdFor = 0;
    if (run.holdFor >= HOLD_TIME) {
      finish('extracted');
      endBattle(true);
      return true;
    }
    refreshHud();
    return false;
  }

  return {
    start,
    tick,
    stalled: () => !!(run && !run.done && run.stalled),
    // В рейд уходит голый корпус: башни и орудия нет до сборки из модулей в ангаре.
    blocksFire: () => !!(run && !run.done),
    state: () => (run ? { litres: run.litres, stalled: run.stalled, crates: run.crates.length, picked: run.picked, bag: book().bagSize(), outcome: run.done, armor: run.armor.slice(), left: run.left, hold: run.holdFor, gateM: dist(metres(run.player), run.gate) } : null),
    summary: () => (run ? { outcome: run.outcome || null, count: run.count ?? book().bagSize(), picked: run.picked } : null),
    crateAt: (i) => (run && run.crates[i]) || null,
    stash: () => book().stash(),
    // Только стартовый корпус и то, что уже есть в запасе.
    canLaunch: (id) => Scavengers.availableInScavengers(id, [])
  };
})();
