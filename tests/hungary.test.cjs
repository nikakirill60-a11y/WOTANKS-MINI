const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {createHash} = require('node:crypto');
const {garage} = require('./preview-harness.cjs');
const line = require('./fixtures/hungary.cjs'), ids = line.map(r=>r[0]);
const box = 'national-hungary', prizes = ['CSABA','NIMROD','ZRINYI2','TAS'];
const root = path.dirname(process.env.CITY_TANKS_INDEX || path.resolve(__dirname,'../index.html'));
const file = name => fs.readFileSync(path.join(root,name));
const sheet = file('docs/hungarian-supply.tsv').toString().trim().split('\n').slice(1).map(row=>{
  const [id,source,name,cls,tier,hp,damage,reload,pen,hull,turret,speed,member,tri] = row.split('\t');
  const [shot,mag=1] = damage.split('x').map(Number);
  return {id,source,name,cls,tier:+tier,hp:+hp,shot,mag,ms:Math.round(reload*1000),pen:+pen,
    hull:+hull,turret:turret==='-'?null:+turret,speed:+speed,member,tri:+tri};
});
async function seed(p,profile) {
  await p.evaluate(s=>localStorage.setItem('ct_progress_16_preview',JSON.stringify(s)),profile);
  await p.reload(); await p.locator('.tank-slot.selected').waitFor();
}
const snapshot = p => p.evaluate(()=>JSON.parse(progressSnapshot()));
const saved = p => p.evaluate(()=>JSON.parse(localStorage.getItem('ct_progress_16_preview')));

test('Hungarian supply sheet: five identities, four archive members, the original casemate and real wheel banks',()=>{
  const c=vm.createContext({window:{addEventListener(){}},console:{log(){}}});
  for(const src of ['models/catalog','models/running-gear','js/tree-event','js/field-stores','js/profile-collection','js/config','js/battle-space','js/tank'])
    vm.runInContext(file(src+'.js').toString(),c);
  const {DB,BRANCHES,LISTED_TANKS,WHEEL_FITS,Tank,m}=vm.runInContext('({DB,BRANCHES,LISTED_TANKS,WHEEL_FITS,Tank,m:BATTLE_UNITS_PER_METRE})',c);
  assert.deepEqual(Array.from(BRANCHES.hungary.tanks,t=>t.id),ids);
  assert.equal(BRANCHES.hungary.routes.length,1); assert.deepEqual(ids.slice(5,8),['TURAN3','TAS44','T54A']);
  assert.deepEqual(Array.from(LISTED_TANKS.filter(t=>t.nat==='hungary'),t=>t.id),[...ids,...prizes]);
  assert.deepEqual(sheet.map(r=>r.id).sort(),['TAS44',...prizes].sort());
  const models=new Set(), cards=new Set();
  for(const r of sheet){
    const t=DB[r.id],isTree=r.source==='research';
    assert.deepEqual([t.n,t.nat,t.tier,t.cls,t.source,t.supplyBox,t.parent,t.xp,t.price,t.alpha],
      [r.name,'hungary',r.tier,r.cls,isTree?undefined:'collection',isTree?undefined:box,isTree?'TURAN3':undefined,isTree?25000:undefined,undefined,r.shot*r.mag]);
    for(const team of ['player','enemy']) {
      const u=new Tank(r.id,0,0,team);
      assert.deepEqual([u.hp,u.dmg,u.magSize,u.salvoSize,u.reloadTime,u.pen,u.armor,u.turretArmor,Math.round(u.baseSpeed*60*3.6/m),u.canTraverseTo(Math.PI)],
        [r.hp,r.shot,r.mag,1,r.ms,r.pen,r.hull,r.turret,r.speed,r.turret!==null],r.name);
    }
    const mesh=file('models/'+t.file),icon=file('models/'+t.thumbnail);
    const d=JSON.parse(mesh.toString().slice('BattleModels.receive('.length,-3));
    assert.equal(icon.toString('ascii',8,12),'WEBP'); assert.ok(icon[20]&16); cards.add(createHash('sha256').update(icon).digest('hex'));
    models.add(t.file); assert.deepEqual([d.id,d.triangles],[r.id,r.tri]);
    assert.equal(d.meshes.reduce((n,m)=>n+Buffer.from(m[2],'base64').length/6,0),r.tri);
    assert.equal(d.meshes.some(m=>m[0]==='turret'),r.turret!==null);
    if(r.id==='TAS') {
      assert.equal(createHash('sha256').update(mesh).digest('hex'),'51206f1f3d88d5e0dd02a6209a42b3fd8a597a3217a211ad0ef3bf3a003729d7');
      continue;
    }
    assert.equal(d.source,'hungrian_tanks.zip / '+r.member);
    const wheel=d.meshes.findIndex(m=>m[0]==='wheels'),[seats,mask,native]=WHEEL_FITS[r.id];
    const n={TAS44:16,CSABA:4,NIMROD:20,ZRINYI2:22}[r.id];
    assert.equal(seats.length,n); assert.equal(seats.filter(a=>a[0]>0).length,n/2);
    assert.equal(mask[wheel],true); assert.equal(d.wheelSegments.length,n);
    assert.ok(seats.every(([x,y,z,r,w])=>Math.abs(x)>300 && r>90 && w>100));
    assert.equal(d.wheelSegments.reduce((a,b)=>a+b),Buffer.from(d.meshes[wheel][2],'base64').length/6);
    assert.equal(d.meshes.some(m=>m[0]==='tracks'),r.id!=='CSABA');
    assert.equal(native?.wheels.length,r.id==='CSABA'?4:undefined);
  }
  assert.equal(models.size,5); assert.equal(cards.size,5);
});

test('phone: claim the Hungarian root, research the actual turreted VII in order and select all 14 training opponents',async t=>{
  const p=await garage(t,{mobile:true}),owned=['MS1','T54']; let xp=414000;
  await seed(p,{owned,selected:'T54',XP:xp,garageSlots:12});
  await p.locator('#bay-research-tab').click(); await p.locator('#nat-buttons [data-nation=hungary]').click();
  assert.deepEqual(await p.locator('#nodes .node').evaluateAll(ns=>ns.map(n=>n.dataset.tankId)),ids);
  assert.ok(await p.locator('#route-filter').isHidden());
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  const prior=await saved(p); await p.getByRole('button',{name:'Характеристики: T-54A',exact:true}).click();
  assert.equal(await p.locator('#tree-status').innerText(),'Сначала исследуйте 44M Tas'); assert.deepEqual(await saved(p),prior);
  const costs=[0,150,350,1500,4000,8000,25000,60000,120000,195000];
  for(const [i,[id,name,hp,shot,mag,ms,pen,hull,turret,speed]] of line.entries()) {
    await p.getByRole('button',{name:'Исследовать: '+name,exact:true}).click(); owned.push(id); xp-=costs[i];
    const s=await saved(p); assert.deepEqual([s.owned,s.selected,s.XP,s.curNat],[owned,id,xp,'hungary']);
    assert.deepEqual(await p.locator('#tree-stats dd').allTextContents(),[hp+' HP',mag===1?String(shot):'80 (4 × 20)',
      (ms/1000).toLocaleString('ru-RU')+' с',pen+' мм',`${hull} / ${turret} мм`,speed+' км/ч',...(id==='TOLDI1'?['0,5 с']:[])]);
  }
  await p.reload(); await p.locator('.tank-slot.selected').waitFor();
  assert.equal(await p.locator('#bay-name').innerText(),'T-55AM'); assert.equal((await snapshot(p)).XP,0);
  await p.locator('#select-mode').click(); await p.locator('[data-mode=train]').click();
  await p.locator('#train-nat-select').selectOption('hungary');
  assert.deepEqual(await p.locator('#enemy-select option').evaluateAll(ns=>ns.map(n=>n.value)),[...ids,...prizes]);
});

test('old VII migrates only its research right: Rohamlöveg keeps its place, selection and kit; the two tanks persist independently',async t=>{
  const p=await garage(t), oldPath=[...ids.slice(0,6),'TAS'];
  await seed(p,{owned:['MS1','TAS'],selected:'TAS',curNat:'hungary',researched:oldPath,
    SILVER:70000,XP:60000,modules:{TAS:['optics',null,'rammer']},upgrades:{TAS:{engine:2}},upgradesBought:{TAS:{engine:[true,true,true]}}});
  assert.equal(await p.locator('#bay-name').innerText(),'44M Tas Rohamlöveg');
  let s=await snapshot(p);
  assert.deepEqual([s.owned,s.selected,s.researched.includes('TAS44'),s.researched.includes('TAS')],[['MS1','TAS'],'TAS',true,false]);
  assert.deepEqual(await p.evaluate(()=>[researchState('T54A').kind,TankSales.quote(DB.TAS).field,
    vehicleBands(CONTAINERS['national-hungary']).flatMap(b=>b.vehicles)]),['available','GOLD',prizes.slice(0,3)]);
  await p.locator('#bay-research-tab').click(); await p.locator('#nat-buttons [data-nation=hungary]').click();
  await p.getByRole('button',{name:'Выкупить: 44M Tas',exact:true}).click(); await p.reload(); await p.locator('.tank-slot.selected').waitFor();
  s=await snapshot(p); assert.equal(await p.locator('#bay-name').innerText(),'44M Tas');
  assert.deepEqual([s.owned,s.selected,s.XP,s.SILVER],[['MS1','TAS','TAS44'],'TAS44',60000,0]);
  assert.deepEqual(s.modules,{TAS:['optics',null,'rammer']}); assert.deepEqual(s.upgrades,{TAS:{engine:2}});
  assert.deepEqual(s.upgradesBought.TAS.engine,[true,true,true]); assert.equal(s.upgradesBought.TAS44,undefined);
  // Older possession-only saves, sold research rights, new crate-only ownership and Soviet T-54.
  const other=await p.evaluate(()=>[
    {owned:['TAS'],selected:'TAS'}, {owned:['MS1'],researched:['TAS']},
    {owned:['TAS'],researched:[]}, {owned:['T54']}
  ].map(raw=>{const s=decodeProgress(raw);return [s.owned,s.researched.filter(id=>DB[id].nat==='hungary').sort()];}));
  assert.deepEqual(other,[[['TAS'],ids.slice(0,7).sort()],[['MS1'],['TAS44']],[['TAS'],[]],[['T54'],[]]]);
});

test('Hungarian victory crate: no sale or training drop, accurate four-vehicle odds, single/bulk receipts and a persistent queue',async t=>{
  const p=await garage(t,{mobile:true});
  const first=await p.evaluate(()=>{
    const g=GameState, id='national-hungary', won={player:{id:'TURAN1'},inventory:g.inventory};
    for(const key of ['T54','TURAN3','IS7']) HangarSlots.issue(key); // one berth left
    buyContainer(id); const invalid=[!!g.inventory[id],nationalVictoryBox(won,false,()=>0),nationalVictoryBox({...won,training:true},true,()=>0),nationalVictoryBox(won,true,()=>.20)];
    for(let i=0;i<5;i++)nationalVictoryBox(won,true,()=>.19999); saveProgress();
    return {invalid,count:g.inventory[id],owned:g.owned,silver:g.SILVER,slots:g.garageSlots,gold:g.GOLD,pool:CONTAINERS[id].vehicles,
      bands:vehicleBands(CONTAINERS[id]).map(b=>[b.vehicles,b.end]),elsewhere:Object.entries(CONTAINERS).filter(([k])=>k!==id).flatMap(([,b])=>b.vehicles||[]),
      roulette:Roulette907.boxes,premiums:WinterSeason.saleDates(WinterSeason.now()).map(r=>r.tank.id)};
  });
  assert.deepEqual(first.invalid,[false,null,null,null]); assert.equal(first.count,5); assert.deepEqual(first.pool,prizes);
  assert.deepEqual(first.bands,prizes.map((id,i)=>[[id],[.03,.054,.066,.071][i]]));
  assert.ok(!first.roulette.includes(box) && ![...prizes,'TAS44'].some(id=>first.elsewhere.includes(id)||first.premiums.includes(id)));
  await p.getByRole('button',{name:'Магазин',exact:true}).click(); await p.locator('#to-national').click();
  assert.equal(await p.locator('#national-grid .national-card').count(),8); assert.equal(await p.locator('#container-grid .c-buy').count(),5);
  const inspect=p.getByRole('button',{name:'Осмотреть модель: Ящик Венгрии',exact:true});
  const card=p.locator('#national-grid .national-card').filter({has:inspect}); await card.locator('summary').click();
  assert.match(await card.innerText(),/7,1% на танк/); assert.equal(await card.locator('ul li').count(),7);
  for(const r of sheet.filter(r=>r.source===box))assert.ok((await card.locator('ul').innerText()).includes(' · '+r.name+' —'));
  assert.doesNotMatch(await card.innerText(),/44M Tas —/); await inspect.click(); await p.locator('#unpack-demo').click();
  assert.ok(await p.locator('#reward-display').isHidden()); await p.locator('#unpack-back').click(); assert.equal((await saved(p)).inventory[box],5);
  await p.locator('[data-supply=inventory]').click(); const stock=p.locator('.inv-card[data-box=national-hungary]');
  async function open(button) {
    await stock.locator(button).evaluate(b=>{const old=Math.random;try{Math.random=()=>0;b.click();}finally{Math.random=old;}});
    await p.locator('#reward-display:not([hidden])').waitFor();
  }
  await open('.inv-open'); assert.match(await p.locator('#reward-lines').innerText(),/Csaba/); await p.locator('#unpack-collect').click();
  await open('.inv-open-all'); const lines=await p.locator('#reward-lines').innerText();
  for(const name of ['Nimród','43M Zrínyi II','44M Tas Rohamlöveg','Ожидает слота']) assert.ok(lines.includes(name),name);
  const before=await saved(p); await p.reload(); await p.locator('.tank-slot.selected').waitFor(); const s=await snapshot(p);
  assert.deepEqual(s,before); assert.deepEqual(s.owned,[...first.owned,'CSABA']); assert.deepEqual(s.pendingVehicles,prizes.slice(1));
  assert.equal(s.SILVER,first.silver+5000); assert.equal(s.GOLD,first.gold); assert.equal(s.garageSlots,first.slots);
  assert.ok(!s.owned.includes('TAS44') && !s.researched.some(id=>[...prizes,'TAS44'].includes(id))); assert.equal(s.inventory[box],undefined);
  assert.deepEqual(await p.evaluate(()=>vehicleBands(CONTAINERS['national-hungary'])),[]);
});

test('WebGL: deploy all 14 Hungarian actors, turn the real turret, keep casemates fixed, fire full magazines and settle one victory',async t=>{
  const p=await garage(t,{webgl:true});
  await p.evaluate(()=>{openContainerDirect('national-hungary',()=>0);renderCarousel();});
  await p.locator('.tank-slot[data-tank-id="CSABA"] .slot-select').click(); await p.waitForFunction(()=>DepotView.stats()?.id==='CSABA');
  await p.locator('#spec-open').click(); assert.equal(await p.locator('#dispatch-dmg').innerText(),'80 (4 × 20)');
  await p.locator('#spec-desk .desk-close').click();
  const res=await p.evaluate(async seats=>{
    const deal=makeRosters,clock=BattleClock.now,rng=Math.random,g=GameState;
    makeRosters=()=>[seats.slice(0,7),seats.slice(7)];
    try {
      if(!await launchBattle(7))throw Error(document.getElementById('battle-notice-text').textContent);
      stopBattleLoop(); BattleView.draw(); let ms=clock.call(BattleClock); BattleClock.now=()=>ms;
      const ap=g.fieldStores.ap,actors={};
      for(const u of g.units){
        const a=u.modelAsset,td=DB[u.id].cls==='td';
        if(!a.axles.length || a.hull.boundingBox.isEmpty() || a.gun.boundingBox.isEmpty() || !a.muzzle.every(Number.isFinite))throw Error('incomplete '+u.id);
        if(td!==a.turret.boundingBox.isEmpty() || (td && localBox(a.turret.boundingBox,1,0,0,0,1,1,1,500)!==Infinity))throw Error('turret volume '+u.id);
        u.setLook(u.angle+Math.PI/2,.1);u.slewSight(Math.PI,Math.PI);
        if(Math.abs(wrapAngle(u.tAngle-u.angle)-(td?Math.PI/18:Math.PI/2))>1e-6)throw Error('traverse '+u.id);
        if(['CSABA','NIMROD','TAS44','ZRINYI2'].includes(u.id) && (Math.hypot(...a.muzzle.slice(0,2))>.04 || a.muzzle[2]<1))throw Error('barrel axis '+u.id);
        if(u.id==='CSABA' && (a.nativeWheels?.length!==4 || a.nativeWheels.some(w=>w.attributes.position.count/3!==464)))throw Error('incomplete native tyres');
        g.bullets.length=0; const delays=[];
        for(let i=0;i<u.magSize;i++) {
          const rim=u.muzzle(a.muzzle); if(!u.fire(0))throw Error('no shot: '+u.id);
          const b=g.bullets.at(-1); if(Math.hypot(rim.x-b.x,rim.y-b.y,rim.h-b.h)>1e-6)throw Error('projectile did not start at the rim');
          delays.push(u.nextShot-ms);ms=u.nextShot-1;if(u.fire(0))throw Error('early shot');ms++;
        }
        actors[u.id]=[a.sourceTriangles,g.bullets.map(b=>b.dmg),delays,u.curMag,u.isReloading];
        u.updateReload(ms); if(u.isReloading || u.curMag!==u.magSize)throw Error('reload '+u.id);
      }
      Math.random=()=>.19;endBattle(true);endBattle(true);
      return {actors,ap:ap-g.fieldStores.ap,count:g.inventory['national-hungary'],message:document.getElementById('result-tree').textContent};
    } finally {Math.random=rng;makeRosters=deal;BattleClock.now=clock;backToGarage();}
  },['CSABA',...ids,...prizes.slice(1)]);
  const actors=[...line.map(([id,,,shot,mag,ms,,,,,tri])=>({id,shot,mag,ms,tri})),...sheet.filter(r=>r.source===box)];
  const interval={TOLDI1:500,CSABA:150,NIMROD:350};
  for (const {id,shot,mag,ms,tri} of actors) {
    assert.deepEqual(res.actors[id],[tri,Array(mag).fill(shot),[...Array(mag-1).fill(interval[id]),ms],0,true],id);
  }
  assert.equal(res.ap,4); assert.equal(res.count,1); assert.match(res.message,/получен «Ящик Венгрии»/);
  // Open that actual victory crate, not an exhibition prop. Csaba is already owned.
  await p.getByRole('navigation',{name:'Сервисы ангара'}).getByRole('button',{name:/^Инвентарь/}).click();
  await p.locator('.inv-card[data-box=national-hungary] .inv-open').evaluate(b=>{
    const rng=Math.random;try{Math.random=()=>0;b.click();}finally{Math.random=rng;}
  });
  await p.locator('#reward-display:not([hidden])').waitFor();
  assert.equal(await p.locator('#crate-canvas').getAttribute('aria-label'),'3D-модель: Ящик Венгрии');
  assert.match(await p.locator('#reward-lines').innerText(),/Nimród/);
  assert.equal((await saved(p)).inventory[box],undefined);
});
