// The garage owns the inventory. Buying costs silver; using an item only consumes stock.
const FieldStores = (() => {
  const shells = {
    ap: ['Бронебойный', 'ББ', 10],
    he: ['Осколочный', 'ОФ', 15],
    fast: ['Подкалиберный', 'БП', 22],
    heat: ['Кумулятивный', 'КС', 25]
  };
  const kitKeys = ['repair', 'med', 'adrenaline', 'extinguisher', 'rations', 'fuel'];
  const keys = [...Object.keys(shells), ...kitKeys, 'smoke'];
  const limit = 99999;
  const empty = () => Object.fromEntries(keys.map((k) => [k, 0]));
  const starter = () => ({ ...empty(), ap: 12, he: 5, fast: 3, repair: 1, med: 1 });
  function restore(raw) {
    return Object.fromEntries(
      keys.map((k) => [k, Number.isSafeInteger(raw?.[k]) ? Math.max(0, Math.min(limit, raw[k])) : 0])
    );
  }
  function kinds(t) {
    return !t
      ? []
      : t.weapon === 'calibration'
        ? ['fast', 'heat', 'he']
        : t.cls === 'spg'
          ? ['he']
          : t.mag > 1
            ? ['ap']
            : ['ap', 'he', 'fast'];
  }
  function canLoad(t, stock) {
    return kinds(t).some((key) => stock[key] >= (t.salvo || 1));
  }
  function item(k) {
    if (Object.hasOwn(shells, k)) {
      const [name, short, price] = shells[k];
      return { name, short, price };
    }
    if (k === 'smoke') return { name: 'Дымовая завеса', short: 'ДЫМ', price: 350 };
    const kit = CONFIG.CONSUMABLES[kitKeys.indexOf(k)];
    return kit && { name: kit.name, short: kit.shortName, price: kit.cost };
  }
  function buy(g, key, count) {
    const it = item(key);
    if (!it || !Number.isSafeInteger(count) || count < 1 || count > 1000) return false;
    const total = count * it.price;
    if (g.fieldStores[key] + count > limit || g.SILVER < total) return false;
    g.SILVER -= total;
    g.fieldStores[key] += count;
    return true;
  }
  function take(g, key, count = 1) {
    if (!keys.includes(key) || !Number.isSafeInteger(count) || count < 1 || g.fieldStores[key] < count)
      return false;
    g.fieldStores[key] -= count;
    return true;
  }
  function roundKey(u, i) {
    const types = kinds(DB[u.id]);
    return types.length === 1 ? types[0] : types[i];
  }
  function spend(key, n) {
    if (!take(GameState, key, n)) return false;
    saveProgress();
    return true;
  }
  // On the authority a remote driver gets an immutable opening budget. Bots never use a wallet.
  function consume(u, key, n = 1) {
    if (u === GameState.player) return spend(key, n);
    if (u.driverSeat == null) return true;
    const ledger = u.storeLedger;
    if (!ledger || !take(ledger, key, n)) return false;
    ledger.used[key] += n;
    return true;
  }
  function ledger(stock) {
    return { fieldStores: restore(stock), used: empty() };
  }
  function settle(used, paid) {
    // Cumulative receipts, not shot edges: dropped or duplicated frames don't change the charge.
    const totals = restore(used);
    let changed = false;
    for (const k of keys) {
      const diff = totals[k] - paid[k];
      if (diff > 0 && take(GameState, k, diff)) {
        paid[k] += diff;
        changed = true;
      }
    }
    if (changed) saveProgress();
  }
  return {
    empty,
    starter,
    restore,
    kinds,
    canLoad,
    item,
    kitKeys,
    roundKey,
    buy,
    take,
    consume,
    ledger,
    settle
  };
})();
