// Inspecting a configuration is read-only. Only the explicit workshop action changes the tank.
const UpgradeDesk = (() => {
  const el = (id) => document.getElementById('upgrade-' + id);
  const desk = el('modal'), systems = el('systems'), steps = el('steps'), apply = el('apply');
  const amount = (n) => n.toLocaleString('ru-RU');
  const roman = (i) => CONFIG.TIER_ROMAN[i + 1];
  const bonuses = {
    gun: [['dmgMul', 'Урон за выстрел'], ['reloadMul', 'Время перезарядки']],
    engine: [['speedMul', 'Скорость']],
    turret: [['hpMul', 'Прочность'], ['vrMul', 'Обзор']]
  };
  let tankId, system, level;
  const installed = (key) => GameState.upgrades[tankId]?.[key] ?? 0;
  const available = () => GameState.selected === tankId && GameState.owned.includes(tankId) &&
    !GameState.gameActive && !battleLaunch && !Accounts.switching;

  function offer() {
    const items = CONFIG.UPGRADES[system], current = installed(system);
    const saved = GameState.upgradesBought[tankId]?.[system];
    // Older saves can have an equipped level but no purchase flags. Don't make players buy it again.
    const owned = items.map((_, i) => i <= current || saved?.[i] === true);
    const prices = CONFIG.UPGRADE_COSTS[DB[tankId].tier] || CONFIG.UPGRADE_COSTS[10];
    const price = owned[level] ? 0 : prices[level - 1];
    return { items, current, owned, price, locked: !owned[level] && !owned[level - 1] };
  }

  function percent(multiplier) {
    const n = Math.round((multiplier - 1) * 100);
    return (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0') + ' %';
  }
  function renderStats(before, after) {
    el('stats').replaceChildren(...bonuses[system].map(([key, title]) => {
      const row = document.createElement('tr'), label = document.createElement('th');
      label.scope = 'row'; label.textContent = title; row.append(label);
      row.insertCell().textContent = percent(before[key]);
      const value = row.insertCell(); value.textContent = percent(after[key]);
      const change = (after[key] - before[key]) * (key === 'reloadMul' ? -1 : 1);
      if (change !== 0) value.className = change > 0 ? 'refit-gain' : 'refit-loss';
      return row;
    }));
  }
  function refresh() {
    if (!desk.open) return;
    if (!available()) { desk.close(); return; }
    const { items, current, owned, price, locked } = offer();
    const short = Math.max(0, price - GameState.SILVER);
    el('wallet').textContent = amount(GameState.SILVER);
    for (const button of systems.querySelectorAll('button')) {
      const key = button.dataset.system;
      button.setAttribute('aria-pressed', String(key === system));
      const rank = roman(installed(key));
      button.querySelector('b').textContent = rank;
      button.setAttribute('aria-label', `${button.querySelector('span').textContent}: установлена ступень ${rank}`);
    }
    Array.from(steps.children).forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === level));
      const status = i === current ? 'На машине' : owned[i] ? 'Куплена' : owned[i - 1] ? 'К покупке' : 'Закрыта';
      button.querySelector('small').textContent = status;
      button.setAttribute('aria-label', `Ступень ${roman(i)}: ${status}`);
    });
    const name = items[level].name;
    el('item').textContent = system === 'turret' && DB[tankId].turretArmor == null ? name.replace('башня', 'рубка') : name;
    renderStats(items[current], items[level]);
    el('price').textContent = owned[level] ? 'Бесплатно' : amount(price);
    apply.disabled = current === level || locked || short > 0;
    apply.textContent = current === level ? 'Установлено' : owned[level] ? 'Установить' : 'Купить и установить';
    el('note').textContent = current === level ? 'Эта ступень уже установлена.' : owned[level] ? 'Повторная установка бесплатна.' :
      locked ? `Сначала купите ступень ${roman(level - 1)}.` : short ? `Не хватает серебра: ${amount(short)}.` : 'Покупка сразу установит выбранную ступень.';
  }

  function chooseSystem(key) {
    system = key;
    level = Math.min(installed(key) + 1, CONFIG.UPGRADES[key].length - 1);
    steps.replaceChildren(...CONFIG.UPGRADES[key].map((_, i) => {
      const button = document.createElement('button'), badge = document.createElement('b');
      button.type = 'button'; badge.textContent = roman(i);
      button.append(badge, document.createElement('small'));
      button.onclick = () => { level = i; refresh(); };
      return button;
    }));
    refresh();
  }
  for (const button of systems.querySelectorAll('button')) {
    button.onclick = () => chooseSystem(button.dataset.system);
  }
  el('open').onclick = () => {
    if (desk.open) return;
    tankId = GameState.selected;
    if (!available()) return;
    const t = DB[tankId], rental = HangarSlots.rentalTerm(tankId);
    el('vehicle').textContent = t.n;
    el('meta').textContent = `${CONFIG.NATIONS[t.nat]} · ${CONFIG.TIER_ROMAN[t.tier]} уровень · ${CONFIG.TANK_CLASSES[t.cls]}`;
    setVehicleCardArt(el('art'), t);
    el('rental').hidden = !rental;
    el('rental').textContent = rental ? `Аренда: ${rental}. После окончания аренды улучшения снимаются без компенсации.` : '';
    systems.querySelector('[data-system="turret"] span').textContent = t.turretArmor == null ? 'Рубка' : 'Башня';
    desk.showModal();
    desk.scrollTop = 0;
    chooseSystem('gun');
    systems.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  };
  apply.onclick = () => {
    if (!desk.open || !available()) return;
    const { current, owned, price, locked } = offer();
    if (current === level || locked || GameState.SILVER < price) { refresh(); return; }
    GameState.SILVER -= price;
    owned[level] = true;
    (GameState.upgradesBought[tankId] ??= {})[system] = owned;
    (GameState.upgrades[tankId] ??= {})[system] = level;
    saveProgress(); updateResources(); renderCarousel();
    el('note').textContent = `Установлено: ${el('item').textContent}. ${price ? `Списано ${amount(price)} серебра.` : 'Без списания серебра.'}`;
    steps.children[level].focus({ preventScroll: true });
  };
  return { refresh };
})();
