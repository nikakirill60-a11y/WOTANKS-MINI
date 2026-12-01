// Loaded for a server-confirmed session. Nothing from this desk goes into a player's game save.
function mountDepotDesk(owner, roster, send) {
  const button = document.createElement('button'), dialog = document.createElement('dialog');
  button.type = 'button'; button.className = 'rail-key'; button.id = 'depot-open'; button.innerHTML = '<svg class="ct-icon" aria-hidden="true"><use href="#ico-box"></use></svg><span>Выдача</span>';
  button.setAttribute('aria-haspopup','dialog'); button.setAttribute('aria-controls','depot-desk');
  dialog.id = 'depot-desk'; dialog.className = 'winter-dialog'; dialog.setAttribute('aria-labelledby','depot-heading');
  dialog.innerHTML = `<header class="winter-dialog-head"><div><p class="season-kicker">АНГАР / СНАБЖЕНИЕ</p>
    <h2 id="depot-heading">Выдача</h2></div><button type="button" class="winter-back" data-close>В ангар</button></header>
    <form><fieldset><label>Получатель<select name="recipient" required></select></label>
    <label>Что выдать<select name="kind"><option value="GOLD">Золото</option><option value="SILVER">Серебро</option>
    <option value="XP">Опыт</option><option value="tank">Танк навсегда</option><option value="slot">Слоты ангара</option></select></label>
    <label data-amount>Количество<input name="units" type="number" inputmode="numeric" min="1" max="1000000" step="1" value="100" required></label>
    <label data-vehicle hidden>Машина<select name="vehicle"></select></label></fieldset>
    <p class="profile-foot">Доставка в ангар при подключении к игре. Если для танка нет места, он дождётся свободного слота.</p>
    <p class="winter-message" data-summary></p><div class="profile-actions"><button type="submit" class="winter-action">Проверить выдачу</button>
    <button type="button" class="winter-back" data-edit hidden>Изменить</button></div></form>
    <p class="winter-message" role="status" aria-live="polite"></p>`;
  document.getElementById('rail-profile').after(button); document.body.append(dialog);
  const $ = s => dialog.querySelector(s), form = $('form'), fields = $('fieldset'), close = $('[data-close]');
  const {recipient,kind,units,vehicle} = form.elements, submit = $('[type=submit]'), edit = $('[data-edit]');
  const summary = $('[data-summary]'), status = $('[role=status]'), key = 'ct_depot_ticket:'+owner;
  const unitNames = {GOLD:'золото', SILVER:'серебро', XP:'опыт', slot:'слоты'};
  const tanks = Object.values(DB).sort((a,b) => a.n.localeCompare(b.n,'ru') || a.id.localeCompare(b.id));
  vehicle.replaceChildren(...tanks.map(t => new Option(`${t.n} · ${CONFIG.TIER_ROMAN[t.tier]} · ${CONFIG.NATIONS[t.nat]} (${t.id})`,t.id)));
  let order, attempted = false, sending = false, alive = true, visit = 0;
  // If a reply is lost (even across reload), retry the same immutable ticket. Never
  // count opening, reviewing, double tapping or retrying a delivery as a second issue.
  try {
    const cached = JSON.parse(sessionStorage.getItem(key));
    if (DepotMail.validItem(cached) && DepotMail.validTicket(cached.recipient)) { order = cached; attempted = true; }
  } catch { /* optional retry cache */ }
  function remember(value) {
    try { if (value) sessionStorage.setItem(key,JSON.stringify(value)); else sessionStorage.removeItem(key); } catch { /* in-memory retry */ }
  }
  function layout() {
    const tank = kind.value === 'tank';
    $('[data-amount]').hidden = tank; units.disabled = tank; units.max = kind.value === 'slot' ? 100 : 1000000;
    $('[data-vehicle]').hidden = !tank; vehicle.disabled = !tank;
    fields.disabled = !!order || !recipient.value; submit.disabled = sending || !recipient.value;
    submit.textContent = sending ? 'Отправляем…' : !order ? 'Проверить выдачу' : attempted ? 'Повторить с тем же номером' : 'Подтвердить выдачу';
    edit.hidden = !order || attempted; close.disabled = sending;
    summary.textContent = order ? description(order) : '';
  }
  function description(o) {
    const to = Array.from(recipient.options).find(v=>v.value===o.recipient)?.textContent || 'игрок';
    return `${to} ← ${o.kind==='tank' ? DB[o.vehicle]?.n || 'машина' : `${unitNames[o.kind]}: ${o.units.toLocaleString('ru-RU')}`}`;
  }
  kind.onchange = layout;
  edit.onclick = () => { order = null; status.textContent = ''; layout(); recipient.focus(); };
  form.onsubmit = async e => {
    e.preventDefault(); if (sending || !alive || !dialog.open || submit.disabled) return;
    if (!order) {
      if (!form.reportValidity()) return;
      order = {ticket:crypto.randomUUID(), recipient:recipient.value, kind:kind.value,
        units:kind.value==='tank' ? 1 : units.valueAsNumber, vehicle:kind.value==='tank' ? vehicle.value : null};
      status.textContent = ''; layout(); submit.focus(); return;
    }
    sending = attempted = true; remember(order); status.textContent = ''; layout();
    try {
      await send(order);
      remember(null); if (!alive) return;
      status.textContent = 'Отправлено: ' + description(order) + '.'; order = null; attempted = false;
    } catch (e) {
      if (!alive) return;
      if ([400,404,409,422].includes(e.status)) {
        order = null; attempted = false; remember(null); status.textContent = 'Выдача отклонена. Проверьте игрока и параметры.';
      } else status.textContent = 'Нет подтверждения. При повторе награда не удвоится.';
    } finally { sending = false; if (alive) layout(); }
  };
  button.onclick = async () => {
    if (dialog.open || GameState.gameActive || battleLaunch || Accounts.switching) return;
    const n = ++visit;
    recipient.replaceChildren(); layout(); status.textContent = 'Загружаем позывные…'; dialog.showModal();
    try {
      const list = await roster();
      if (!alive || visit !== n || !dialog.open) return;
      recipient.replaceChildren(...list.map(p => new Option(p.callsign,p.player_id)));
      recipient.value = order?.recipient || owner;
      if (order) { kind.value = order.kind; units.value = order.units; if (order.vehicle) vehicle.value = order.vehicle; }
      // If a saved ticket's recipient disappeared, the server cannot accept a new delivery to that ID.
      if (order && !recipient.value) { order = null; attempted = false; remember(null); recipient.value = owner; }
      status.textContent = attempted ? 'Для прошлой отправки ещё нет подтверждения.' : ''; layout();
      (order ? submit : recipient).focus();
    } catch { if (alive && visit === n) status.textContent = 'Не удалось загрузить игроков. Откройте выдачу ещё раз при подключении.'; }
  };
  close.onclick = () => dialog.close();
  dialog.oncancel = e => { if (sending) e.preventDefault(); };
  dialog.onclose = () => { visit++; if (!attempted) order = null; };
  return () => { alive = false; visit++; if (dialog.open) dialog.close(); dialog.remove(); button.remove(); };
}
