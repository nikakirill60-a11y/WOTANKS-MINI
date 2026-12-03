// Hangar fleet tools: search, favourites and a side-by-side comparison of two owned tanks.
// Favourites are a progress field (config.js), so they save with the guest slot or the account.
// Pure helpers (matches, compareRows) load without a DOM and are covered by tests.
const FleetTools = (() => {
  const state = { query: '', favOnly: false };
  const COMPARE_ROWS = [
    ['Класс', (t) => TankRoles.classes[t.cls], null],
    ['Уровень', (t) => CONFIG.TIER_ROMAN[t.tier], null],
    ['Нация', (t) => CONFIG.NATIONS[t.nat], null],
    ['Роль', (t, id) => TankRoles.label(id) || '—', null],
    ['Здоровье', (t) => t.hp, 'max'],
    ['Урон за выстрел', (t) => shotDamage(t), 'max'],
    ['Пробитие, мм', (t) => t.pen, 'max'],
    ['Перезарядка, с', (t) => t.reload / 1000, 'min'],
    ['Скорость, км/ч', (t) => t.speed, 'max'],
    ['Броня корпуса, мм', (t) => t.armor, 'max'],
    ['Броня башни, мм', (t) => (t.turretArmor == null ? null : t.turretArmor), 'max'],
    ['Маскировка (меньше — лучше)', (t) => t.camo, 'min']
  ];

  const fold = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  const favourites = () => (Array.isArray(GameState.favorites) ? GameState.favorites : []);
  const isFavourite = (id) => favourites().includes(id);

  function haystack(id) {
    const t = DB[id];
    if (!t) return '';
    const role = TankRoles.of(id);
    return fold(
      [id, t.n, CONFIG.NATIONS[t.nat], TankRoles.classes[t.cls], TankRoles.shortClasses[t.cls],
        CONFIG.TIER_ROMAN[t.tier], role ? `${role.code} ${role.name}` : ''].join(' ')
    );
  }
  // Every typed word must appear somewhere in the tank's name, nation, class, tier or role.
  function matches(id) {
    if (state.favOnly && !isFavourite(id)) return false;
    const words = fold(state.query).split(' ').filter(Boolean);
    const text = haystack(id);
    return words.every((w) => text.includes(w));
  }
  function toggleFavourite(id) {
    if (!GameState.owned.includes(id) || !DB[id]) return false;
    const list = favourites();
    GameState.favorites = isFavourite(id) ? list.filter((x) => x !== id) : [...list, id].slice(-60);
    if (typeof saveProgress === 'function') saveProgress();
    return isFavourite(id);
  }
  // Rows for the comparison table. `better` says which direction wins for numeric values.
  function compareRows(idA, idB) {
    const a = DB[idA], b = DB[idB];
    return COMPARE_ROWS.map(([label, value, better]) => {
      const va = value(a, idA), vb = value(b, idB);
      let win = null;
      if (better && typeof va === 'number' && typeof vb === 'number' && va !== vb)
        win = (better === 'max') === (va > vb) ? 'a' : 'b';
      return { label, a: va == null ? '—' : String(va), b: vb == null ? '—' : String(vb), win };
    });
  }

  function decorate(slot, id) {
    const on = isFavourite(id);
    slot.classList.toggle('is-favourite', on);
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'fav-btn';
    star.setAttribute('aria-pressed', String(on));
    star.setAttribute('aria-label', (on ? 'Убрать из избранного: ' : 'В избранное: ') + DB[id].n);
    star.title = star.getAttribute('aria-label');
    star.textContent = on ? '★' : '☆';
    slot.appendChild(star);
  }

  function ownedSorted() {
    return [...GameState.owned].filter((id) => DB[id]).sort((x, y) => DB[y].tier - DB[x].tier || DB[x].n.localeCompare(DB[y].n, 'ru'));
  }
  function fillSelect(select, value) {
    select.replaceChildren(...ownedSorted().map((id) => {
      const o = document.createElement('option');
      o.value = id;
      o.textContent = `${CONFIG.TIER_ROMAN[DB[id].tier]} · ${DB[id].n}`;
      return o;
    }));
    select.value = value;
  }
  function renderCompare() {
    const a = document.getElementById('compare-a'), b = document.getElementById('compare-b'), table = document.getElementById('compare-table');
    if (!a || !b || !table) return;
    table.replaceChildren();
    if (a.value === b.value || !DB[a.value] || !DB[b.value]) {
      const p = document.createElement('p');
      p.textContent = 'Выберите две разные машины.';
      table.appendChild(p);
      return;
    }
    const head = document.createElement('tr');
    for (const text of ['', DB[a.value].n, DB[b.value].n]) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = text;
      head.appendChild(th);
    }
    const body = [head];
    for (const row of compareRows(a.value, b.value)) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = row.label;
      tr.appendChild(th);
      for (const side of ['a', 'b']) {
        const td = document.createElement('td');
        td.textContent = row[side];
        if (row.win === side) td.className = 'win';
        tr.appendChild(td);
      }
      body.push(tr);
    }
    const tbody = document.createElement('tbody');
    tbody.replaceChildren(...body.slice(1));
    const thead = document.createElement('thead');
    thead.appendChild(head);
    table.replaceChildren(thead, tbody);
  }
  function openCompare() {
    const dlg = document.getElementById('compare-dialog');
    if (!dlg) return;
    const a = document.getElementById('compare-a'), b = document.getElementById('compare-b');
    const first = GameState.selected && DB[GameState.selected] ? GameState.selected : ownedSorted()[0];
    fillSelect(a, first);
    fillSelect(b, ownedSorted().find((id) => id !== first) || first);
    renderCompare();
    if (typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
  }

  // Delegated listeners: the hangar re-renders the carousel, the controls outside it stay put.
  if (typeof document !== 'undefined') {
    document.addEventListener('input', (e) => {
      if (e.target.id !== 'fleet-search') return;
      state.query = e.target.value;
      renderCarousel();
    });
    document.addEventListener('change', (e) => {
      if (e.target.id === 'compare-a' || e.target.id === 'compare-b') renderCompare();
    });
    document.addEventListener('click', (e) => {
      const star = e.target.closest?.('.fav-btn');
      if (star) {
        toggleFavourite(star.closest('.tank-slot').dataset.tankId);
        renderCarousel();
        return;
      }
      const fav = e.target.closest?.('#fleet-fav-only');
      if (fav) {
        state.favOnly = !state.favOnly;
        fav.setAttribute('aria-pressed', String(state.favOnly));
        renderCarousel();
        return;
      }
      if (e.target.closest?.('#fleet-compare-open')) openCompare();
    });
  }

  return { matches, toggleFavourite, isFavourite, compareRows, decorate, openCompare, renderCompare, state, COMPARE_ROWS };
})();
