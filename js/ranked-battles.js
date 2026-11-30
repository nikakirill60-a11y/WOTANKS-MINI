// One account, one server-issued solo sortie. This is not part of the editable garage.
// The simulation is local; report its first wreck and actual terminal roster, not a win total.
function rankedDesk(playerId, rpc, acceptWins) {
  const prefix='ct_rank_finish_v1:'+playerId+':', pending=new Map(), sending=new Map();
  const uuid=id=>typeof id==='string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id);
  const report=(ticket,action,evidence={})=>rpc('report',{ticket,action,evidence});
  function restore() {
    try {
      for(let i=0;i<localStorage.length;i++) {
        const key=localStorage.key(i); if(!key?.startsWith(prefix)) continue;
        const id=key.slice(prefix.length); if(!uuid(id) || pending.has(id)) continue;
        try {const r=JSON.parse(localStorage.getItem(key)); if(r?.contact && Array.isArray(r.wrecks)) pending.set(id,r);} catch { /* invalid local copy */ }
      }
    } catch { /* keep the in-memory outbox if storage is unavailable */ }
  }
  function send(id,observed) {
    if(sending.has(id)) return sending.get(id);
    const r=pending.get(id);
    const job=(async()=>{
      if(!await observed) await report(id,'contact',r.contact);
      // Even if contact now says 'closed', a previous finish may have committed before its reply was lost.
      const reply=await report(id,'finish',{survivor:r.survivor,wrecks:r.wrecks});
      if(reply?.status==='credited' && Number.isSafeInteger(reply.wins)) acceptWins(reply.wins);
      else if(reply?.status!=='closed' && reply?.status!=='invalid') return 'pending';
      pending.delete(id); try {localStorage.removeItem(prefix+id);} catch { /* a replay is idempotent */ }
      return reply.status;
    })().catch(()=>'pending').finally(()=>sending.delete(id));
    sending.set(id,job); return job;
  }
  async function retry() {
    restore(); for(const id of [...pending.keys()]) if(await send(id)==='pending') return false;
    return true;
  }
  async function start(sector,teams) {
    if(!await retry()) return null; // don't replace a ticket while its terminal result is unsent
    const id=await rpc('start',{sector,teams}); if(!uuid(id)) return null;
    let first,observed,closed=false;
    function cancel() {
      if(closed) return; closed=true;
      report(id,'cancel').catch(()=>{}); // replaced by the next start, or expires, even if offline
    }
    return {
      cancel,
      observe(units) {
        if(first || closed) return;
        let slot=0;
        for(const u of units) if(u.team==='enemy') {
          if(u.dead) {first={slot,tank:u.id}; observed=report(id,'contact',first).then(r=>r.status==='observed',()=>false); break;}
          slot++;
        }
      },
      finish(pilot,units) {
        if(closed || !first || !pilot || pilot.dead) {cancel(); return Promise.resolve('closed');}
        closed=true;
        const r={contact:first,survivor:pilot.id,wrecks:units.filter(u=>u.team==='enemy' && u.dead).map(u=>u.id)};
        pending.set(id,r); try {localStorage.setItem(prefix+id,JSON.stringify(r));} catch { /* retry in this tab */ }
        return send(id,observed);
      }
    };
  }
  return {start,retry};
}
