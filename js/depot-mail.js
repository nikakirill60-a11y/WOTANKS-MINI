// Online deliveries ride the profile's existing revision-checked save and offline draft.
// A fetch does not consume anything. Only a committed recipient save acknowledges tickets.
const DepotMail = (() => {
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  const currencies = ['GOLD','SILVER','XP'];
  function validItem(item) {
    if (!item || !uuid.test(item.ticket) || !Number.isInteger(item.units)) return false;
    const {kind,vehicle,units} = item;
    if (kind === 'tank') return units === 1 && typeof vehicle === 'string' && Object.hasOwn(DB,vehicle);
    return (currencies.includes(kind) || kind === 'slot') && vehicle === null &&
      units >= 1 && units <= (kind === 'slot' ? 100 : 1000000);
  }
  function receive(items) {
    if (!Array.isArray(items) || items.length > 32) return;
    const g = GameState, seen = new Set(g.depotReceipts), tickets = [];
    for (const item of items) {
      if (!validItem(item) || tickets.includes(item.ticket)) continue;
      const {ticket, kind, units, vehicle} = item;
      tickets.push(ticket);
      if (seen.has(ticket)) continue; // includes a recovered, not-yet-acknowledged local draft
      if (kind === 'tank') HangarSlots.issue(vehicle);
      else if (kind === 'slot') { g.garageSlots = Math.min(Number.MAX_SAFE_INTEGER,g.garageSlots+units); HangarSlots.deliver(); }
      else g[kind] = Math.min(Number.MAX_SAFE_INTEGER,g[kind]+units);
    }
    if (!tickets.some(id => !seen.has(id))) return;
    g.depotReceipts = tickets; // bounded to one batch; the durable history stays on the server
    saveProgress(); updateResources(); renderTree(); renderCarousel(); updateInvCount();
  }
  let deskScript;
  function loadDesk() {
    if (!deskScript) deskScript = new Promise((resolve,reject) => {
      const script = document.createElement('script'); script.src = 'js/depot-desk.js';
      script.onload = resolve;
      script.onerror = () => { deskScript = null; script.remove(); reject(Error('load')); };
      document.head.append(script);
    });
    return deskScript;
  }
  function connect(id, rpc, synced) {
    let alive = true, allowed = false, reading, removeDesk;
    const idle = () => alive && !Accounts.switching && !GameState.gameActive && !battleLaunch && !document.hidden;
    async function privileged(route,args) {
      if (!allowed || !idle()) throw Error('unavailable');
      try { return await rpc(route,args); }
      catch (e) { if (e.status === 401 || e.status === 403) access(false); throw e; }
    }
    async function access(value) {
      allowed = value === true && alive;
      if (!allowed) { removeDesk?.(); removeDesk = null; return; }
      if (removeDesk) return;
      try { await loadDesk(); } catch { return; }
      if (!alive || !allowed || removeDesk) return;
      removeDesk = mountDepotDesk(id, () => privileged('roster',{}), async order => {
        const ok = await privileged('send',order);
        if (ok !== true) throw Error('no receipt');
        if (order.recipient === id && alive) { await reading; await refresh(); }
      });
    }
    function refresh() {
      if (reading || !idle()) return reading;
      reading = (async () => {
        let box;
        try { box = await rpc('inbox',{}); } catch { if (alive) access(false); return; }
        if (!alive) return;
        access(box?.dispatch);
        if (!box?.items?.length || !idle() || !await synced() || !idle()) return;
        // Do not change a shop, a sale quote or a sortie underneath the player.
        if (document.querySelector('dialog[open]:not(#account-modal):not(#depot-desk)')) return;
        receive(box.items);
      })().catch(() => { /* Leave the delivery on account for the next visit. */ }).finally(() => { reading = null; });
      return reading;
    }
    const timer = setInterval(refresh,20000);
    window.addEventListener('focus',refresh); window.addEventListener('online',refresh);
    return {refresh, dispose() {
      alive = false; access(false); clearInterval(timer);
      window.removeEventListener('focus',refresh); window.removeEventListener('online',refresh);
    }};
  }
  return {connect, validItem, validTicket: id => typeof id === 'string' && uuid.test(id)};
})();
