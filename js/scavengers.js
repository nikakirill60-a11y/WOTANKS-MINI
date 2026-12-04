// «Мусорщики»: отдельный режим, не часть ротации ArcadeOps.
// Чистая логика без DOM: город, зоны, спавн, лут, топливо, броня, сборка, ведомость вывоза.
// Все числа помеченные PLACEHOLDER — игровые параметры для настройки в бою, не данные из таблиц.
const Scavengers = (() => {
  const SIZE = 2000,                 // метры, квадрат 2000 × 2000 с центром в (0,0)
    BLOCK = 120,                     // шаг квартала
    STREET = 24,                     // ширина улицы — влезает любой танк
    ALLEY = 7;                       // ширина переулка между домами — крупным танкам тесно

  // Чем ближе к центру, тем опаснее противники и ценнее лут.
  const ZONES = Object.freeze([
    { id: 'outskirts', name: 'Окраина', minR: 700, bots: ['lt'], squad: 1, crate: 'common', lootQuality: 1 },
    { id: 'district',  name: 'Жилой район', minR: 400, bots: ['lt', 'mt'], squad: 2, crate: 'rare', lootQuality: 2 },
    { id: 'downtown',  name: 'Центр', minR: 150, bots: ['mt', 'ht'], squad: 3, crate: 'elite', lootQuality: 3 },
    { id: 'core',      name: 'Ядро', minR: 0, bots: ['ht'], squad: 4, crate: 'elite', lootQuality: 4 }
  ]);

  // PLACEHOLDER: масса танка по классу (т), для топлива и перегруза.
  const CLASS_MASS_T = Object.freeze({ lt: 16, mt: 32, ht: 56, td: 44, spg: 30 });
  // PLACEHOLDER: ёмкость бака, литры, и расход на ходу/на холостом ходу.
  const TANK_LITRES = 220, IDLE_LPS = 0.004, MOVE_LPS_PER_TON = 0.0012;

  // Броня, которую ставят в мастерской. Масса в тоннах, эффекты — множители.
  const ARMOR = Object.freeze({
    steel: { name: 'Стальные листы', massT: 0.9, faceMul: 0.7, rpgMul: 1, topMul: 1, fuelMul: 1.12, tow: false },
    mesh:  { name: 'Сетки и решётки', massT: 0.05, faceMul: 1, rpgMul: 0.4, topMul: 0.5, fuelMul: 1.0, tow: false },
    logs:  { name: 'Брёвна', massT: 0.3, faceMul: 0.9, rpgMul: 1, topMul: 1, fuelMul: 1.04, tow: true }
  });

  // ---------- детерминированный генератор ----------
  function rng(seed) {
    let s = seed >>> 0;
    return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  }

  // ---------- зоны ----------
  function zoneAt(x, y) {
    const r = Math.hypot(x, y);
    return ZONES.find((z) => r >= z.minR) || ZONES[ZONES.length - 1];
  }

  // ---------- город ----------
  // Кварталы с улицами между ними и переулками внутри кварталов.
  function makeCity(seed = 1) {
    const random = rng(seed), half = SIZE / 2, step = BLOCK + STREET;
    const blocks = [], streets = [], alleys = [];
    for (let gx = -half + STREET / 2; gx + BLOCK <= half; gx += step) {
      for (let gy = -half + STREET / 2; gy + BLOCK <= half; gy += step) {
        const cx = gx + BLOCK / 2, cy = gy + BLOCK / 2, zone = zoneAt(cx, cy);
        if (zoneAt(cx, cy).id === 'outskirts' && random() < 0.25) continue; // пустыри на окраине
        const inner = Math.hypot(cx, cy) < 400;
        const floors = inner ? 6 + Math.floor(random() * 5) : 2 + Math.floor(random() * 4);
        // Дом делит квартал на два корпуса с переулком между ними.
        const split = (BLOCK - ALLEY) / 2;
        blocks.push({ x: gx, y: gy, w: split, h: BLOCK, floors, zone: zone.id });
        blocks.push({ x: gx + split + ALLEY, y: gy, w: split, h: BLOCK, floors, zone: zone.id });
        alleys.push({ x: gx + split, y: gy, w: ALLEY, h: BLOCK });
      }
    }
    for (let g = -half + STREET / 2; g <= half - STREET / 2; g += step) {
      streets.push({ axis: 'x', at: g, width: STREET }, { axis: 'y', at: g, width: STREET });
    }
    return { size: SIZE, blockSize: BLOCK, streetWidth: STREET, alleyWidth: ALLEY, blocks, alleys, streets };
  }

  // Игроки разнесены по окраине; боты распределены по улицам по зонам.
  function placeSpawns(city, playerCount, seed = 1, isFree = () => true) {
    const random = rng(seed ^ 0x9e3779b9), half = city.size / 2, ring = 760,
      minGap = 600, players = [];
    for (let attempt = 0; players.length < playerCount && attempt < 500; attempt++) {
      const a = random() * Math.PI * 2, p = { x: Math.cos(a) * ring, y: Math.sin(a) * ring };
      if (isFree(p.x, p.y) && players.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= minGap)) players.push(p);
    }
    if (players.length < playerCount) throw Error('Не удалось разнести спавны игроков.');
    const streets = city.streets.filter((s) => s.axis === 'x'),
      botSpots = [];
    for (const s of streets) {
      for (let x = -half + 60; x < half - 60; x += 180) {
        const y = s.at + (random() - 0.5) * 6;
        if (isFree(x, y)) botSpots.push({ x, y, zone: zoneAt(x, y).id });
      }
    }
    return { players, botSpots };
  }

  // Состав патруля зоны: классы и размер звена.
  function patrolFor(zoneId) {
    const z = ZONES.find((q) => q.id === zoneId) || ZONES[0];
    return { classes: z.bots, squad: z.squad, crate: z.crate };
  }

  // ---------- лут ----------
  // Ящик даёт детали для сборки из четырёх модулей и топливо. Редкость — от зоны.
  const CRATE_TABLE = Object.freeze({
    common: { fuelL: [20, 40], modules: { hull: 0.25, engine: 0.2, turret: 0.2, gun: 0.2 }, rareChance: 0 },
    rare:   { fuelL: [40, 80], modules: { hull: 0.35, engine: 0.3, turret: 0.3, gun: 0.3 }, rareChance: 0.2 },
    elite:  { fuelL: [60, 120], modules: { hull: 0.5, engine: 0.5, turret: 0.5, gun: 0.5 }, rareChance: 0.6 }
  });
  function openCrate(crateKind, random = Math.random) {
    const t = CRATE_TABLE[crateKind] || CRATE_TABLE.common, items = [];
    const fuel = t.fuelL[0] + random() * (t.fuelL[1] - t.fuelL[0]);
    items.push({ kind: 'fuel', litres: Math.round(fuel) });
    for (const [slot, chance] of Object.entries(t.modules)) {
      if (random() < chance) items.push({ kind: 'module', slot, rare: random() < t.rareChance });
    }
    return items;
  }

  // ---------- топливо ----------
  // Расход в литрах в секунду. Масса и навесная броня увеличивают расход, выключенный мотор не тратит.
  function massTons(classId, armorIds = []) {
    const base = CLASS_MASS_T[classId] ?? CLASS_MASS_T.mt;
    return base + armorIds.reduce((sum, id) => sum + (ARMOR[id]?.massT || 0), 0);
  }
  function fuelRate(classId, armorIds, { engineOn, moving }) {
    if (!engineOn) return 0;
    const tons = massTons(classId, armorIds);
    const armorMul = armorIds.reduce((m, id) => m * (ARMOR[id]?.fuelMul || 1), 1);
    return (IDLE_LPS + (moving ? MOVE_LPS_PER_TON * tons * armorMul : 0));
  }
  // Возвращает {litres, stalled}. Пустой бак глушит танк, игрок выходит пешком.
  function burn(litres, lps, dt) {
    const left = Math.max(0, litres - lps * dt);
    return { litres: left, stalled: left <= 0 };
  }

  // ---------- сборка ----------
  // Танк собирается из корпуса, двигателя, башни и орудия.
  // PLACEHOLDER: диаметр погона и допустимая масса орудия по классу корпуса.
  const HULL_RULES = Object.freeze({
    lt:  { maxMassT: 22, ringMm: 1400, maxGunMm: 75 },
    mt:  { maxMassT: 40, ringMm: 1600, maxGunMm: 105 },
    ht:  { maxMassT: 66, ringMm: 1800, maxGunMm: 128 },
    td:  { maxMassT: 52, ringMm: null, maxGunMm: 128 },
    spg: { maxMassT: 40, ringMm: null, maxGunMm: 155 }
  });
  // Допустимо или нет, с причиной. Двигатель должен тянуть общую массу.
  function checkBuild({ hull, engine, turret, gun, armorIds = [] }) {
    if (!hull) return { ok: false, reason: 'Нет корпуса.' };
    const rule = HULL_RULES[hull.classId];
    if (!rule) return { ok: false, reason: 'Неизвестный класс корпуса.' };
    if (!engine) return { ok: false, reason: 'Нет двигателя.' };
    const mass = massTons(hull.classId, armorIds) + (engine.massT || 0) + (turret?.massT || 0) + (gun?.massT || 0);
    if (mass > rule.maxMassT) return { ok: false, reason: `Перегруз: ${mass.toFixed(1)} т при пределе ${rule.maxMassT} т.` };
    if (!turret || !gun) return { ok: true, mass, moves: true, fires: false, reason: 'Голый корпус: едет, но не стреляет.' };
    if (rule.ringMm == null) return { ok: false, reason: 'У этого корпуса нет погона под башню.' };
    if (turret.ringMm !== rule.ringMm) return { ok: false, reason: 'Диаметр погона башни не совпадает с корпусом.' };
    if (gun.caliberMm > rule.maxGunMm) return { ok: false, reason: 'Орудие не помещается в башню этого корпуса.' };
    if (turret.maxGunMm && gun.caliberMm > turret.maxGunMm) return { ok: false, reason: 'Орудие не помещается в эту башню.' };
    const powerToWeight = (engine.hp || 0) / mass;
    if (powerToWeight < 8) return { ok: false, reason: 'Двигатель слишком слаб для такой массы.' };
    return { ok: true, mass, moves: true, fires: true, reason: '' };
  }

  // ---------- стартовая техника ----------
  // В начале режима в ангаре только голый корпус AM 39 Gendron (без башни, без антенны и запаски).
  const STARTER_HULL = 'NAT095';
  function availableInScavengers(tankId, stashIds = []) {
    return tankId === STARTER_HULL || stashIds.includes(tankId);
  }

  // ---------- ведомость вывоза ----------
  // Лут копится в рейде. Вывоз у ворот ангара переносит его в запас, гибель или выезд без вывоза сжигает.
  const KEY_STASH = 'scavengers.stash.v1';
  function createLedger(storage) {
    const read = () => {
      try { return JSON.parse(storage.getItem(KEY_STASH) || '{"items":[]}'); }
      catch { return { items: [] }; }
    };
    let bag = null;
    return {
      stash: () => read().items,
      startSortie() { bag = { items: [] }; return bag; },
      pickUp(item) {
        if (!bag) throw Error('Рейд не начат.');
        bag.items.push(item); return bag.items.length;
      },
      bagSize: () => (bag ? bag.items.length : 0),
      // Гибель или выезд без вывоза: сумка сгорает целиком.
      lose() { const n = bag ? bag.items.length : 0; bag = null; return n; },
      // Вывоз у ворот: сумка переходит в запас, сохраняется в хранилище.
      extract() {
        if (!bag) throw Error('Рейд не начат.');
        const saved = read(); saved.items.push(...bag.items);
        storage.setItem(KEY_STASH, JSON.stringify(saved));
        const n = bag.items.length; bag = null; return n;
      }
    };
  }

  return {
    SIZE, BLOCK, STREET, ALLEY, ZONES, ARMOR, CLASS_MASS_T, TANK_LITRES, HULL_RULES, CRATE_TABLE,
    STARTER_HULL, KEY_STASH,
    zoneAt, makeCity, placeSpawns, patrolFor, openCrate,
    massTons, fuelRate, burn, checkBuild, availableInScavengers, createLedger, rng
  };
})();
if (typeof module !== 'undefined') module.exports = Scavengers;
