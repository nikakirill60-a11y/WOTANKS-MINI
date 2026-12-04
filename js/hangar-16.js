// Command station (UI only). GarageViewer owns the original winter renderer and camera.
const Hangar16 = (() => {
  const el = (id) => document.getElementById(id),
    fmt = (n) => n.toLocaleString('ru-RU');
  const icon = (name) => `<svg class="ct-icon" aria-hidden="true"><use href="#ico-${name}"></use></svg>`;
  let active = false,
    selected = 7,
    draft = 7,
    stockTab = 'shells',
    lastWindow = null;
  const label = (choice, cycle) =>
    choice === 'train'
      ? 'Тренировка'
      : choice === 'scav'
        ? 'Мусорщики'
      : choice === 'event'
        ? cycle.mode.name
        : `Обычный · ${choice} × ${choice}`;
  const countDown = (ms) => {
    const min = Math.max(0, Math.ceil(ms / 60000)),
      d = Math.floor(min / 1440),
      h = Math.floor((min % 1440) / 60);
    return (d ? `${d} д ` : '') + `${h} ч ${String(min % 60).padStart(2, '0')} мин`;
  };
  function schedule() {
    if (!active || GameState.gameActive || document.hidden) return;
    const now = ArcadeOps.now(),
      cycle = ArcadeOps.current(now),
      remaining = countDown(cycle.end - now);
    if (lastWindow !== cycle.end) {
      lastWindow = cycle.end;
      el('event-glyph').innerHTML = icon(cycle.mode.icon);
      el('station-event').textContent = cycle.mode.name;
      el('event-tile').setAttribute(
        'aria-label',
        'Особый режим: ' + cycle.mode.name + '. Открыть выбор режима.'
      );
      el('mode-current').textContent = cycle.mode.name + ' · 7 × 7';
      el('mode-info').textContent = cycle.mode.info;
      el('mode-following').textContent = 'Далее: ' + cycle.next.name;
      el('mode-rules').replaceChildren(
        ...Array.from({ length: ArcadeOps.modes.length }, (_, i) => {
          const mode = ArcadeOps.modes[(cycle.index + i) % ArcadeOps.modes.length],
            li = document.createElement('li');
          const title = document.createElement('b');
          title.textContent = mode.name + ' / ' + mode.en;
          li.append(title, ' — ' + mode.info);
          return li;
        })
      );
    }
    const display = 'Смена через ' + remaining;
    if (el('station-clock').textContent !== remaining) {
      el('station-clock').textContent = remaining;
      el('mode-clock').textContent = display;
    }
    el('launch-format').textContent = label(selected, cycle);
    el('launch-selected').title = 'В бой: ' + label(selected, cycle);
    if (el('mode-desk').open) el('chosen-mode').textContent = 'Выбрано: ' + label(draft, cycle);
  }
  function markMode() {
    for (const b of el('mode-desk').querySelectorAll('[data-mode]'))
      b.setAttribute('aria-pressed', String(b.dataset.mode === String(draft)));
    el('training-panel').hidden = draft !== 'train';
    el('scav-workshop').hidden = draft !== 'scav';
    schedule();
  }
  function renderStock() {
    const g = GameState,
      t = DB[g.selected];
    el('stock-tank').textContent = t ? t.n : 'Общий склад';
    el('stock-wallet').textContent = fmt(g.SILVER) + ' ₽';
    for (const b of el('stock-desk').querySelectorAll('[data-stock-tab]'))
      b.setAttribute('aria-pressed', String(b.dataset.stockTab === stockTab));
    const keys = stockTab === 'kits' ? [...FieldStores.kitKeys, 'smoke'] : FieldStores.kinds(t);
    const count = Number(el('stock-quantity').value),
      host = el('stock-list');
    const focusKey = document.activeElement?.dataset.buyItem;
    host.replaceChildren(
      ...keys.map((key) => {
        const it = FieldStores.item(key),
          row = document.createElement('div');
        row.className = 'stock-row';
        row.innerHTML = `<span class="stock-stamp">${it.short}</span><span><strong>${it.name}</strong><small>${fmt(it.price)} ₽ / шт. · В запасе: <b>${fmt(g.fieldStores[key])}</b></small></span>`;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'desk-action';
        b.dataset.buyItem = key;
        b.textContent = `+${count} · ${fmt(it.price * count)} ₽`;
        b.setAttribute('aria-label', `Купить ${it.name}, ${count} шт. за ${fmt(it.price * count)} серебра`);
        b.disabled = g.SILVER < count * it.price || g.fieldStores[key] + count > 99999;
        b.onclick = () => {
          if (!FieldStores.buy(g, key, count)) return;
          saveProgress();
          updateResources();
          el('stock-receipt').textContent =
            `Куплено: ${it.name} × ${count}. В запасе: ${fmt(g.fieldStores[key])}.`;
        };
        row.append(b);
        return row;
      })
    );
    if (focusKey) host.querySelector(`[data-buy-item="${focusKey}"]`)?.focus({ preventScroll: true });
  }
  function open(id) {
    if (GameState.gameActive || battleLaunch) return;
    const dialog = el(id);
    if (!dialog || dialog.open) return;
    if (id === 'stock-desk') {
      stockTab = 'shells';
      el('stock-quantity').value = '10';
      el('stock-receipt').textContent = '';
      renderStock();
    }
    if (id === 'mode-desk') draft = selected;
    if (id === 'atlas-desk') {
      el('sector-atlas').open = true;
    }
    dialog.showModal();
    if (id === 'mode-desk') markMode();
  }
  function profile(prize) {
    const g = GameState,
      tuples = [
        ['Машины', g.owned.length],
        ['Выезды', g.totalBattles],
        ['Победы', g.lifetimeWins],
        ['Уничтожено', g.lifetimeKills],
        ['Свободные слоты', HangarSlots.free()],
        ['Контейнеры', getInvTotal()]
      ];
    el('review-stats').innerHTML = tuples
      .map(([label, n]) => `<div><dt>${label}</dt><dd>${fmt(n || 0)}</dd></div>`)
      .join('');
    ProfileDesk.open(prize);
    open('review-profile');
    el('review-profile').scrollTop=0;
  }
  function refresh() {
    if (!active) return;
    const g = GameState,
      t = DB[g.selected];
    el('bay-flag').hidden = !t;
    if (t) el('bay-flag').src = `assets/flags/${t.nat}.webp`;
    for (const [id, v] of [
      ['xp-val', g.XP],
      ['gold-val', g.GOLD],
      ['silver-val', g.SILVER]
    ])
      el(id).textContent = fmt(v);
    if (el('stock-desk').open) renderStock();
    el('empty-berth').hidden = !!t;
    schedule();
  }
  function scrollKeys() {
    const host = el('tank-carousel');
    el('fleet-prev').disabled = host.scrollLeft < 2;
    el('fleet-next').disabled = host.scrollLeft + host.clientWidth >= host.scrollWidth - 2;
  }
  function init() {
    if (active) return;
    active = true;
    ProfileDesk.init();
    document
      .querySelectorAll('[data-desk]')
      .forEach((b) => b.addEventListener('click', () => open(b.dataset.desk)));
    el('launch-selected').onclick = () => showControlModal(selected);
    el('restock-before-battle').onclick = () => {
      el('control-modal').classList.remove('show');
      open('stock-desk');
    };
    for (const box of el('scav-workshop').querySelectorAll('input[data-armor]'))
      box.addEventListener('change', () => {
        GameState.scavArmor = [...el('scav-workshop').querySelectorAll('input[data-armor]:checked')].map((b) => b.dataset.armor);
      });
    el('accept-mode').onclick = () => {
      selected = draft;
      el('mode-desk').close();
      schedule();
    };
    el('mode-desk')
      .querySelectorAll('[data-mode]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            draft = Number(b.dataset.mode) || b.dataset.mode;
            markMode();
          })
      );
    for (const b of el('services-desk').querySelectorAll('.desk-tiles button'))
      b.addEventListener('click', () => el('services-desk').close(), true);
    el('platoon-open').addEventListener('click', () => el('mode-desk').close(), true);
    el('lesson-open').onclick = () => {
      el('mode-desk').close();
      el('first-sortie').showModal();
    };
    el('stock-desk')
      .querySelectorAll('[data-stock-tab]')
      .forEach(
        (b) =>
          (b.onclick = () => {
            stockTab = b.dataset.stockTab;
            el('stock-quantity').value = stockTab === 'kits' ? '1' : '10';
            el('stock-receipt').textContent = '';
            renderStock();
          })
      );
    el('stock-quantity').onchange = renderStock;
    el('rail-home').onclick = () => el('bay-inspect-tab').click();
    el('empty-berth').onclick = () => el('bay-research-tab').click();
    for (const b of el('bay-angles').querySelectorAll('button'))
      b.addEventListener('click', () => {
        b.closest('details').open = false;
      });
    const fleet = el('tank-carousel');
    fleet.addEventListener('scroll', scrollKeys, { passive: true });
    new ResizeObserver(scrollKeys).observe(fleet);
    new MutationObserver(scrollKeys).observe(fleet, { childList: true });
    for (const [id, dir] of [
      ['fleet-prev', -1],
      ['fleet-next', 1]
    ])
      el(id).onclick = () =>
        fleet.scrollBy({
          left: dir * Math.max(145, fleet.clientWidth * 0.72),
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
        });
    el('op-power').onclick = () => GameState.operation?.activate(GameState.player);
    el('op-jump').onclick = () => GameState.operation?.jump(GameState.player);
    for (const [i, id] of ['op-up1', 'op-up2'].entries())
      el(id).onclick = () => GameState.operation?.choose(GameState.player, i);
    const sync = () => {
      if (!document.hidden) {
        ArcadeOps.syncClock()?.then(schedule);
        schedule();
      }
    };
    document.addEventListener('visibilitychange', sync);
    sync();
    setInterval(sync, 900000);
    setInterval(schedule, 1000);
  }
  let lastHUD = '';
  function combatHUD() {
    const g = GameState,
      op = g.operation,
      p = g.player,
      box = el('event-hud');
    box.hidden = !op;
    if (!op) {
      lastHUD = '';
      return;
    }
    const s = p.op,
      wait = (t) => Math.max(0, Math.ceil(t - op.time)),
      key = [
        op.mode.id,
        op.score.join('/'),
        s.active,
        s.passive,
        s.lives,
        s.blood,
        p.dead,
        wait(s.backAt) || 0,
        s.choices.join('/'),
        wait(s.ready),
        wait(s.jumpReady),
        s.double
      ].join(':');
    if (key === lastHUD) return;
    lastHUD = key;
    el('op-mode').textContent = op.mode.name;
    el('op-score').textContent =
      op.mode.id === 'boss'
        ? `${op.score[0]} : ${op.score[1]} / 30`
        : Number.isFinite(s.lives)
          ? `Жизни: ${s.lives}`
          : '';
    el('op-status').textContent = [
      op.mode.id === 'boss' ? ArcadeOps.roles[s.active] : null,
      s.passive && ArcadeOps.names[s.passive],
      op.upgrades ? `Кровь: ${s.blood}` : null,
      p.dead ? (s.lives > 0 ? 'Возврат: ' + wait(s.backAt) + ' с' : 'Наблюдение · команда в бою') : null
    ]
      .filter(Boolean)
      .join(' · ');
    const power = el('op-power'),
      jump = el('op-jump');
    power.hidden = !s.active || p.dead;
    power.disabled = s.ready > op.time || s.double;
    power.textContent =
      'T · ' +
      (ArcadeOps.names[s.active] || '') +
      (s.double ? ' · готово' : wait(s.ready) ? ' · ' + wait(s.ready) + ' с' : '');
    jump.hidden = !op.canJump(p) || p.dead;
    jump.disabled = s.jumpReady > op.time;
    jump.textContent = 'J · Прыжок' + (wait(s.jumpReady) ? ' · ' + wait(s.jumpReady) + ' с' : '');
    for (const [i, id] of ['op-up1', 'op-up2'].entries()) {
      const b = el(id),
        a = s.choices[i];
      b.hidden = !a;
      b.disabled = !a || s.blood < ArcadeOps.cost[a];
      if (a) b.textContent = `${i + 1} · ${ArcadeOps.names[a]} · ${ArcadeOps.cost[a]} кр.`;
    }
  }
  return { init, open, refresh, profile, combatHUD };
})();
