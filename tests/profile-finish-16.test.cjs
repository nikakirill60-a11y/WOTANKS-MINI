const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const {garage}=require('./preview-harness.cjs');
const root=process.env.CITY_TANKS_INDEX?path.dirname(path.resolve(process.env.CITY_TANKS_INDEX)):path.join(__dirname,'..');
const api=vm.runInNewContext(fs.readFileSync(path.join(root,'js/profile-collection.js'),'utf8')+'; ProfileCollection');
const starters=['badge-chevron','banner-depot'], count=10;

test('field post: 12 local designs, two starters, valid equipped keys only, uniform missing-item intervals',()=>{
  const all=Array.from(api.items),start=api.restore();
  assert.deepEqual(Array.from(start.owned),starters); assert.deepEqual([start.badge,start.banner],starters);
  assert.deepEqual(['badge','banner'].map(k=>all.filter(v=>v.kind===k).length),[6,6]);
  assert.equal(new Set(all.map(v=>fs.readFileSync(path.join(root,v.art),'utf8'))).size,12);
  const missing=Array.from(api.missing(start)); assert.equal(missing.length,count);
  for(const [i,v] of missing.entries()) for(const u of [.001,.999]) {
    const s=api.restore();assert.equal(api.equip(s,v.id),false);
    assert.equal(api.draw(s,()=>(i+u)/count).cosmetic,v.id);assert.equal(api.equip(s,v.id),true);assert.equal(s[v.kind],v.id);
  }
  const bad=api.restore({owned:['unknown','badge-fox','badge-fox','constructor',{},12],badge:'banner-depot',banner:'banner-aurora'});
  assert.deepEqual(Array.from(bad.owned),['badge-chevron','badge-fox','banner-depot']);assert.deepEqual([bad.badge,bad.banner],starters);
  const s=api.restore();for(let i=0;i<count;i++)api.draw(s,()=>.5);
  assert.equal(new Set(s.owned).size,12);assert.equal(api.draw(s,()=>{throw Error('empty lottery');}),null);
});

const profile=p=>p.getByRole('button',{name:'Профиль',exact:true}).click();
const box=(p,inventory=false)=>p.locator((inventory?'#inventory-grid':'#container-grid')+' [data-box="insignia"]');
const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('ct_progress_16_preview')));
async function openPrize(p,roll) {
  await box(p,true).locator('.inv-open').evaluate((b,n)=>{
    const old=Math.random;let first=true;
    try { Math.random=()=>first?(first=false,n):old();b.click(); }finally{Math.random=old;}
  },roll);
  await p.locator('#reward-display:not([hidden])').waitFor();
}

test('touch: try-on is read-only; buy cases, receive a badge and panorama, equip independently and restore both after reload',async t=>{
  const p=await garage(t,{mobile:true}), before=await saved(p);
  await profile(p); assert.equal(await p.locator('#identity-count').textContent(),'2 / 12');
  await p.locator('[data-item="badge-fox"]').tap();assert.ok(await p.locator('#identity-equip').isDisabled());
  await p.locator('#review-profile .desk-close').tap();await profile(p);
  assert.equal(await p.locator('#identity-mode').textContent(),'КАРТОЧКА ИГРОКА'); assert.deepEqual((await saved(p)).appearance,before.appearance);
  await p.locator('#identity-crate').tap();assert.ok(await p.locator('#container-modal').isVisible());
  const card=box(p);await card.locator('summary').tap();assert.equal(await card.locator('li').count(),10);
  assert.match(await card.locator('.c-desc').innerText(),/1 из 10/);
  await card.locator('.crate-art').tap();await p.locator('#unpack-demo').tap();await p.locator('#unpack-back').tap();
  assert.equal((await saved(p)).SILVER,before.SILVER);
  await card.locator('.c-buy').tap();await card.locator('.c-buy').tap();
  const charged=await saved(p);assert.equal(charged.SILVER,before.SILVER-10000);assert.equal(charged.inventory.insignia,2);
  await p.locator('[data-supply=inventory]').tap();await openPrize(p,0);
  assert.equal(await p.locator('#reward-lines strong').textContent(),'Полярная лиса');
  assert.equal((await saved(p)).appearance.badge,'badge-chevron');assert.equal((await saved(p)).inventory.insignia,1);
  await p.locator('#unpack-profile').tap();assert.equal(await p.locator('#identity-mode').textContent(),'ПРИМЕРКА');
  await p.locator('#identity-equip').tap(); assert.match(await p.locator('#rail-badge').getAttribute('src'),/badge-fox\.svg$/);
  await p.locator('#identity-crate').tap();assert.ok(await box(p,true).isVisible());await openPrize(p,.999);
  assert.equal(await p.locator('#reward-lines strong').textContent(),'Ночной экспресс');
  await p.locator('#unpack-profile').tap();assert.equal(await p.locator('#identity-card').getAttribute('data-banner'),'banner-express');
  assert.equal((await saved(p)).appearance.banner,'banner-depot');await p.locator('#identity-equip').tap();
  await p.reload();await p.locator('.tank-slot.selected').waitFor();await profile(p);
  const done=await saved(p);assert.equal(done.appearance.badge,'badge-fox');assert.equal(done.appearance.banner,'banner-express');
  assert.equal(await p.locator('#identity-card').getAttribute('data-banner'),'banner-express');assert.match(await p.locator('#identity-badge').getAttribute('src'),/badge-fox\.svg$/);
  assert.equal(await p.locator('#identity-count').textContent(),'4 / 12');
  assert.deepEqual([done.SILVER,done.GOLD,done.XP,done.garageSlots,done.owned,done.inventory],
    [before.SILVER-10000,before.GOLD,before.XP,before.garageSlots,before.owned,before.inventory]);
  for(const k of ['badge','banner']){
    await p.locator(`#identity-tabs [data-kind=${k}]`).tap();assert.ok(await p.locator('#identity-grid img').evaluateAll(async images=>{
      await Promise.all(images.map(i=>i.decode()));return images.length===6 && images.every(i=>i.naturalWidth>0);
    }));
  }
  assert.ok(await p.locator('#review-profile').evaluate(d=>d.scrollWidth<=d.clientWidth));
});

test('cosmetic case: old preview save migrates without a top-up; full/broke/covered orders are rejected and bulk receipts cannot reroll',async t=>{
  const p=await garage(t);
  await p.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem(LOCAL_SAVE_KEY));delete s.appearance;s.SILVER=0;
    localStorage.setItem(LOCAL_SAVE_KEY,JSON.stringify(s));
  });
  await p.reload();await p.locator('.tank-slot.selected').waitFor();await profile(p);
  assert.deepEqual((await saved(p)).appearance,{owned:starters,badge:starters[0],banner:starters[1]});
  await p.locator('#identity-crate').click(); assert.ok(await box(p).locator('.c-buy').isDisabled());
  const receipt=await p.evaluate(()=>{
    const g=GameState;buyContainer('insignia');if(g.inventory.insignia || g.SILVER!==0)throw Error('bought without silver');
    g.SILVER=60000;updateResources();for(let i=0;i<12;i++)buyContainer('insignia');
    return [g.SILVER,g.inventory.insignia,slotChance(CONTAINERS.insignia),g.owned.length,g.garageSlots];
  });
  assert.deepEqual(receipt,[10000,10,0,6,10]); assert.match(await box(p).locator('.c-buy').innerText(),/уже в инвентаре/);
  await p.locator('[data-supply=inventory]').click();await box(p,true).locator('.inv-open-all').click();
  await p.locator('#reward-display:not([hidden])').waitFor();const imageCount=await p.locator('#reward-lines img').count();assert.equal(imageCount,count);
  const old=await saved(p);assert.equal(new Set(old.appearance.owned).size,12);assert.equal(old.inventory.insignia,undefined);
  await p.locator('#unpack-replay').click();await p.locator('#unpack-skip').click();await p.locator('#unpack-collect').click();
  await p.locator('[data-supply=shop]').click();assert.equal(await box(p).locator('.c-buy').innerText(),'Коллекция собрана');
  await p.evaluate(()=>buyContainer('insignia'));assert.deepEqual(await saved(p),old);
  assert.equal(await p.evaluate(()=>{GameState.inventory.insignia=2;unpack('insignia',true);return GameState.inventory.insignia;}),2);
  assert.equal(await p.evaluate(()=>localStorage.getItem('ct_progress_v1')),'{"GOLD":111,"owned":["MS1"]}');
});

test('WebGL: hinged portfolio and polished gold on exactly the twelve collectors in depot and battle; wrecks lose and recover their finish',async t=>{
  const p=await garage(t,{webgl:true});
  await p.evaluate(()=>{
    const original=THREE.Scene.prototype.onAfterRender;
    // Observe the actual materials attached to meshes sent to the renderer, not a UI flag.
    window.finishFrames={};
    const describe=m=>[m.name,m.isMeshStandardMaterial===true,m.metalness,m.roughness,!!m.envMap];
    THREE.Scene.prototype.onAfterRender=function(r,s,c){
      original.apply(this,arguments);
      const model=s.getObjectByName('Mars');if(model?.isGroup && model.children[0]?.isMesh) finishFrames.depot=describe(model.children[0].material);
      const lid=s.getObjectByName('LidHinge');if(lid?.parent.name==='Футляр «Личное дело»')finishFrames.angle=lid.rotation.x;
      if(!GameState.gameActive)return;
      const materials=new Map();s.traverse(o=>{if(o.isMesh)materials.set(o.geometry,o.material);});
      if(!materials.has(GameState.player.modelAsset.hull))return;
      finishFrames.battle=Object.fromEntries(GameState.units.map(u=>[u.id,['hull','turret','gun'].map(k=>describe(materials.get(u.modelAsset[k])))]));
    };
  });
  await profile(p);await p.locator('#identity-crate').click();await box(p).locator('.crate-art').click();
  await p.locator('#unpack-demo').click();await p.waitForFunction(()=>finishFrames.angle===CrateMotion.angle);
  await p.locator('#unpack-back').click();await p.locator('#container-modal').getByRole('button',{name:'В ангар',exact:true}).click();
  await p.locator('[data-tank-id="B25-003"] .slot-select').click();await p.waitForFunction(()=>finishFrames.depot?.[0]==='Polished gold');
  const frames=await p.evaluate(async()=>{
    const g=GameState, deal=makeRosters, gold=GOLDEN_TANKS.map(t=>t.id),seats=[g.selected,...gold.filter(id=>id!==g.selected),'IS3','GB-016'];
    makeRosters=()=>[seats.slice(0,7),seats.slice(7)];
    try {
      if(!await launchBattle(7))throw Error(document.getElementById('battle-notice-text').textContent);
      stopBattleLoop();BattleView.draw();const alive=finishFrames.battle;g.player.dead=true; BattleView.draw();
      const wreck=finishFrames.battle[g.player.id];g.player.dead=false; BattleView.draw();
      return {ids:LISTED_TANKS.filter(t=>t.finish==='gold').map(t=>t.id),gold,alive,wreck,returned:finishFrames.battle[g.player.id],depot:finishFrames.depot};
    }finally{makeRosters=deal;backToGarage();}
  });
  const metal=['Polished gold',true,.92,.21,true]; assert.deepEqual(frames.ids,frames.gold);assert.equal(frames.gold.length,12);
  assert.deepEqual(frames.depot,metal);
  for(const id of frames.gold)assert.deepEqual(frames.alive[id],[metal,metal,metal],id);
  for(const id of ['IS3','GB-016'])assert.ok(frames.alive[id].every(m=>m[0]!==metal[0] && !m[4]));
  assert.ok(frames.wreck.every(m=>!m[4]&&m[0]!==metal[0]));assert.deepEqual(frames.returned,[metal,metal,metal]);
});
