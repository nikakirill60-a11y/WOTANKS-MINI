const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {garage} = require('./preview-harness.cjs');
const root = path.dirname(process.env.CITY_TANKS_INDEX || path.resolve(__dirname,'../index.html'));
const text = name => fs.readFileSync(path.join(root,name),'utf8');
// Transcription of the supplied 19-row sheet, independent of the game catalogue.
const sheet = text('docs/british-special-vehicles.tsv').trim().split('\n').slice(1).map(line => {
  const [key,source,name,cls,tier,hp,damage,reload,pen,hull,turret,speed,tri] = line.split('\t');
  const [shot,mag=1] = damage.split('x').map(Number);
  return {id:'GBS-'+key,key,source,name,cls,tier:+tier,hp:+hp,shot,mag,ms:Math.round(1000*reload),
    pen:+pen,hull:+hull,turret:turret==='-'?null:+turret,speed:+speed,tri:+tri};
});
const collectors = sheet.slice(0,15), premiums = sheet.slice(15);
const uk = 'national-uk';

test('UK19: exact combat sheet, no research aliases, one fitted mesh and thumbnail per archive serial', () => {
  const ctx = vm.createContext({window:{addEventListener(){}},console:{log(){}}});
  for (const src of ['models/catalog','models/running-gear','js/tree-event','js/field-stores','js/profile-collection','js/config','js/battle-space','js/tank'])
    vm.runInContext(text(src+'.js'),ctx);
  const {DB,BRANCHES,WHEEL_FITS,LISTED_TANKS,Tank,m} = vm.runInContext('({DB,BRANCHES,WHEEL_FITS,LISTED_TANKS,Tank,m:BATTLE_UNITS_PER_METRE})',ctx);
  assert.equal(sheet.length,19);
  assert.equal(new Set(LISTED_TANKS.map(t=>t.id)).size,LISTED_TANKS.length);
  assert.deepEqual(Array.from(BRANCHES.uk.tanks,t=>t.id).sort(),Array.from({length:55},(_,i)=>'GB-'+String(i+1).padStart(3,'0')));
  assert.equal(BRANCHES.uk.routes.length,10);
  assert.deepEqual([DB['GB-042'].n,DB['GB-036'].n],['Valentine AT','FV215b']);
  for (const r of sheet) {
    const t=DB[r.id], slug='british-special-'+r.key, premium=r.source==='premium';
    assert.deepEqual([t.n,t.nat,t.cls,t.tier,t.alpha,t.supplyBox,t.source,t.price,t.xp,t.parent,t.file,t.thumbnail],
      [r.name,'uk',r.cls,r.tier,r.shot*r.mag,premium?undefined:uk,premium?'premium':'collection',premium?7200:undefined,
        undefined,undefined,slug+'.mesh.js',slug+'.webp'],r.name);
    assert.ok(LISTED_TANKS.includes(t) && !BRANCHES.uk.tanks.includes(t));
    for (const team of ['player','enemy']) {
      const u = new Tank(r.id,0,0,team);
      assert.deepEqual([u.maxHp,u.dmg,u.magSize,u.salvoSize,u.reloadTime,u.pen,u.armor,u.turretArmor,Math.round(u.baseSpeed*60*3.6/m)],
        [r.hp,r.shot,r.mag,1,r.ms,r.pen,r.hull,r.turret,r.speed],r.name);
      if(r.turret===null) assert.ok(u.maxYaw<Math.PI/2 && u.minYaw > -Math.PI/2);
      if(r.mag>1) assert.ok(u.shotDelay>0 && u.shotDelay<r.ms);
    }
    const mesh = JSON.parse(text('models/'+t.file).slice('BattleModels.receive('.length,-3));
    assert.deepEqual([mesh.id,mesh.triangles,mesh.color,mesh.tracks],[r.id,r.tri,'#c7b28d','#544b3d']);
    assert.match(mesh.source,new RegExp('^british-tank-viewers-19\\.zip / '+r.key+'-.+ · https://github.com/unicum-gg/wot.models/tree/WG/vehicles/british/'));
    const [axles,mask]=WHEEL_FITS[t.id], guides=mesh.meshes.findIndex(m=>m[0]==='wheels');
    assert.equal(mask[guides],true); assert.ok(mask[0].length && axles.length>=6);
    assert.equal(axles.length*32*6,Buffer.from(mesh.meshes[guides][2],'base64').length);
    assert.equal(fs.readFileSync(path.join(root,'models',t.thumbnail)).toString('ascii',8,12),'WEBP');
  }
});

test('UK victory crate: 15 advertised prizes, actual single/bulk receipts, overflow queue and no premium or tree drops', async t => {
  const p=await garage(t,{mobile:true});
  const start=await p.evaluate(() => {
    const g=GameState, won={player:{id:'GB-016'},inventory:g.inventory}, roll=()=>.199999;
    if(nationalVictoryBox(won,false,roll) || nationalVictoryBox({...won,training:true},true,roll) || nationalVictoryBox(won,true,()=>.2)) throw Error('unearned crate');
    for(let i=0;i<16;i++) if(nationalVictoryBox(won,true,roll)!=='national-uk') throw Error('missing victory crate');
    saveProgress();
    return {stock:g.inventory['national-uk'],owned:g.owned,slots:g.garageSlots,silver:g.SILVER,
      pool:CONTAINERS['national-uk'].vehicles,others:Object.entries(CONTAINERS).filter(([k])=>k!=='national-uk').flatMap(([,b])=>b.vehicles||[]),
      eligible:WinterSeason.saleDates(WinterSeason.now()).map(r=>r.tank.id),wheel:Roulette907.boxes};
  });
  assert.deepEqual(start.pool,collectors.map(r=>r.id)); assert.equal(start.stock,16);
  assert.ok(!start.others.some(id=>id.startsWith('GBS-')));
  assert.ok(!start.eligible.some(id=>start.pool.includes(id)) && !start.wheel.includes(uk));
  await p.getByRole('button',{name:'Магазин',exact:true}).click();
  const card=p.locator('#national-grid .national-card').filter({has:p.getByRole('button',{name:'Осмотреть модель: Ящик Британии'})});
  assert.equal(await p.locator('#national-grid .national-card').count(),8);
  assert.equal(await p.locator('#container-grid .c-card').count(),5);
  await card.locator('summary').click();
  assert.match(await card.innerText(),/12,35% на танк/); assert.equal(await card.locator('ul li').count(),18);
  for(const r of collectors) assert.ok((await card.locator('ul').textContent()).includes(' · '+r.name+' —'),r.name);
  await card.getByRole('button',{name:'Осмотреть модель: Ящик Британии'}).click();
  await p.locator('#unpack-demo').click(); await p.locator('#unpack-back').click();
  assert.equal(await p.evaluate(()=>GameState.inventory['national-uk']),16);
  await p.locator('[data-supply=inventory]').click();
  const stock=p.locator('.inv-card').filter({hasText:'Ящик Британии'});
  // Zero always selects the first remaining vehicle; after exhausting the manifest it gives silver.
  async function open(button) {
    await stock.locator(button).evaluate(b=>{const rng=Math.random;try{Math.random=()=>0;b.click();}finally{Math.random=rng;}});
    await p.locator('#reward-display:not([hidden])').waitFor();
  }
  await open('.inv-open'); assert.match(await p.locator('#reward-lines').innerText(),/Light Mk\. VIC/);
  await p.locator('#unpack-collect').click();
  p.once('dialog',d=>d.accept()); await open('.inv-open-all');
  assert.match(await p.locator('#reward-lines').innerText(),/FV215b \(183\)/);
  assert.match(await p.locator('#reward-lines').innerText(),/Ожидает слота/);
  await p.locator('#unpack-collect').click(); await p.reload(); await p.locator('.tank-slot.selected').waitFor();
  const got=await p.evaluate(()=>({owned:GameState.owned,waiting:GameState.pendingVehicles,boxes:GameState.inventory,
    silver:GameState.SILVER,bands:vehicleBands(CONTAINERS['national-uk']),researched:GameState.researched}));
  const all=[...got.owned,...got.waiting].filter(id=>id.startsWith('GBS-'));
  assert.deepEqual(all,collectors.map(r=>r.id)); assert.equal(got.waiting.length,start.owned.length+15-start.slots);
  assert.deepEqual(got.bands,[]); assert.equal(got.boxes[uk],undefined); assert.equal(got.silver,start.silver+5000);
  assert.ok(!got.researched.some(id=>all.includes(id)));
});

test('all four UK premiums appear on schedule, show clip sizes and can be bought exactly once at the normal tier-VIII price', async t => {
  const p=await garage(t);
  const day=86400000, start=Date.UTC(2026,9,1,12);
  await p.clock.setFixedTime(new Date(start));
  const dates=await p.evaluate(()=>{
    GameState.GOLD=4*7200; saveProgress();
    return WinterSeason.saleDates(WinterSeason.now()).map(({tank,when})=>[tank.id,when]);
  });
  assert.equal(dates.length,33); assert.ok(dates.every(([,when])=>when>=start && when<=start+10*day));
  await p.getByRole('button',{name:'Магазин',exact:true}).click(); await p.locator('[data-supply=tanks]').click();
  await p.locator('.premium-rotation > summary').click();
  const roster=p.locator('#premium-roster section').filter({has:p.getByRole('heading',{name:'Британия',exact:true})});
  assert.deepEqual(await roster.locator('li span').allTextContents(),premiums.map(r=>r.name+' · 7 200 G'));
  for (const r of premiums) {
    const when=new Map(dates).get(r.id); await p.clock.setFixedTime(new Date(when)); await p.evaluate(()=>renderPremiumShop());
    const card=p.locator(`#premium-cards [data-id="${r.id}"]`), buy=card.locator('button');
    assert.equal(await p.locator('#premium-cards .offer-card').count(),3); assert.equal(await card.locator('h3').innerText(),r.name);
    if(r.mag>1) assert.ok((await card.innerText()).includes(`${r.shot} × ${r.mag}`));
    const image=await card.locator('img').evaluate(async i=>{await i.decode();return i.naturalWidth;}); assert.equal(image,640);
    const gold=await p.evaluate(()=>GameState.GOLD); await buy.click(); assert.ok(await buy.isDisabled());
    await p.evaluate(id=>buyPremium(id,WinterSeason.dateKey(WinterSeason.now())),r.id);
    assert.equal(await p.evaluate(()=>GameState.GOLD),gold-7200);
  }
  await p.reload(); await p.locator('.tank-slot.selected').waitFor();
  assert.deepEqual(await p.evaluate(()=>[GameState.GOLD,GameState.owned.filter(id=>id.startsWith('GBS-'))]),[0,premiums.map(r=>r.id)]);
});

test('WebGL: mount all 19 supplied actors, fire from each mesh through its full reload, settle a UK victory once', async t => {
  const p=await garage(t,{webgl:true});
  await p.evaluate(()=>{openContainerDirect('national-uk',()=>0); renderCarousel();});
  await p.locator('[data-tank-id="GBS-001"] .slot-select').click();
  await p.waitForFunction(()=>DepotView.stats()?.id==='GBS-001');
  await p.locator('#spec-open').click();
  assert.equal(await p.locator('#dispatch-dmg').innerText(),'96 (8 × 12)');
  assert.equal(await p.locator('#dispatch-reload').innerText(),'4,5 с'); await p.locator('#spec-desk .desk-close').click();
  const result=await p.evaluate(async ids=>{
    const g=GameState, deal=makeRosters, clock=BattleClock.now, random=Math.random;
    // Force only the test roster and clock; use the actual loader, battle, ammo and result paths.
    const seats=[...ids,'GB-036']; makeRosters=()=>[seats.slice(0,10),seats.slice(10)];
    try {
      if(!await launchBattle(10)) throw Error(document.getElementById('battle-notice-text').textContent);
      stopBattleLoop(); BattleView.draw(); let ms=clock.call(BattleClock); BattleClock.now=()=>ms;
      const stock=g.fieldStores.ap, shots={};
      for(const u of g.units.filter(u=>ids.includes(u.id))){
        const a=u.modelAsset;
        if(!a.axles.length || !a.hull.boundingBox || !a.gun.boundingBox || !a.muzzle.every(Number.isFinite)) throw Error('incomplete actor: '+u.id);
        g.bullets.length=0; const delays=[];
        for(let i=0;i<u.magSize;i++) {
          const rim=u.muzzle(a.muzzle);
          if(!u.fire(0)) throw Error('missing round: '+u.id);
          const b=g.bullets.at(-1); if(Math.hypot(rim.x-b.x,rim.y-b.y,rim.h-b.h)>1e-6) throw Error('wrong muzzle: '+u.id);
          delays.push(u.nextShot-ms); ms=u.nextShot-1; if(u.fire(0)) throw Error('early shot: '+u.id); ms++;
        }
        shots[u.id]=[a.sourceTriangles,g.bullets.map(b=>b.dmg),delays,u.curMag,u.isReloading];
        u.updateReload(ms); if(u.curMag!==u.magSize || u.isReloading) throw Error('clip not restored: '+u.id);
      }
      const used=stock-g.fieldStores.ap; Math.random=()=>.19; endBattle(true); endBattle(true);
      return {shots,used,crates:g.inventory['national-uk'],note:document.getElementById('result-tree').textContent};
    } finally {Math.random=random; makeRosters=deal; BattleClock.now=clock; backToGarage();}
  },sheet.map(r=>r.id));
  const intervals={'001':130,'013':1500,'018':3750,'019':2000};
  for(const r of sheet) assert.deepEqual(result.shots[r.id],[r.tri,Array(r.mag).fill(r.shot),[...Array(r.mag-1).fill(intervals[r.key]),r.ms],0,true],r.name);
  assert.equal(result.used,8); assert.equal(result.crates,1); assert.match(result.note,/получен «Ящик Британии»/);
});
