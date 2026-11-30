const test=require('node:test'), assert=require('node:assert/strict');
const {openGame}=require('./winter-harness.cjs'), nextMap=require('./fixtures/sortie-map.cjs');
const id='BOB_SEMPLE', name='Bob Semple "Tank"';
async function redeem(page,click,code) {
  await click('Код'); await page.locator('#promo-input').fill(code); await click('АКТИВИРОВАТЬ');
  const text=await page.locator('#promo-result').textContent(); await click('ЗАКРЫТЬ');return text;
}

test('Bob promo: full depot queues one permanent vehicle; reload, duplicate code and delivery do not duplicate or rent it',async t=>{
  const ten=['MS1','T26','T46','T28_USSR','KV1','KV1S','IS','IS3','OBJ257','IS7'];
  const {page,click,saved}=await openGame(t,{seed:{owned:ten,selected:'MS1'}});
  assert.match(await redeem(page,click,' Bob '),/ожидает слота.*навсегда/);
  const full=await saved();assert.deepEqual(full.pendingVehicles,[id]);assert.deepEqual(full.owned,ten);
  assert.deepEqual(full.usedPromos,['BOB']);assert.deepEqual(full.rentalBattles,{});
  await page.reload();assert.match(await redeem(page,click,'bOb'),/Уже использован/);assert.deepEqual(await saved(),full);
  await click('Продать: МС-1');await click('Подтвердить продажу');await page.reload();
  const delivered=await saved();assert.deepEqual(delivered.owned,ten.slice(1).concat(id));assert.deepEqual(delivered.pendingVehicles,[]);assert.deepEqual(delivered.rentalBattles,{});
  await click('Выбрать для боя: '+name);assert.equal(await page.locator('#dispatch-name').innerText(),name);
});

test('mobile: actual Bob OBJ in hangar and training, independent atlas, automatic lists, eight-shot clip and no training payout on win or loss',async t=>{
  const {page,click,saved}=await openGame(t,{mobile:true,webgl:true,seed:{GOLD:9}});
  assert.match(await redeem(page,click,'Bob'),/Bob Semple "Tank".*навсегда/);
  await click('Выбрать для боя: '+name);await page.waitForFunction(()=>DepotView.stats()?.id==='BOB_SEMPLE');
  assert.match(await page.locator('#bay-meta').innerText(),/Новая Зеландия.*8 × 8/);
  assert.equal(await page.locator('#map-select').count(),0);
  const draws=await page.evaluate(()=>Object.keys(BattleMaps.specs).map((id,i,a)=>[id,BattleMaps.randomId(()=>i/a.length),BattleMaps.randomId(()=>(i+.9999999)/a.length)]));
  assert.equal(draws.length,10);assert.ok(draws.every(([a,b,c])=>a===b&&a===c));
  await page.locator('#sector-atlas summary').click();await page.selectOption('#atlas-sector','airfield');await page.locator('#sector-atlas summary').click();
  await click('ТРЕНИРОВКА');await page.selectOption('#train-nat-select','new-zealand');assert.equal(await page.locator('#enemy-select').inputValue(),id);
  const before=await saved();
  await nextMap(page,'quarry');
  await page.evaluate(()=>{GameState.controlMode='mobile';window.depart=startTraining();});
  await page.locator('#deploy-roster').waitFor();assert.match(await page.locator('#deploy-allies .own-seat').innerText(),/I · Bob Semple "Tank".*вы/);
  assert.match(await page.locator('#deploy-enemies').innerText(),/^I · Bob Semple "Tank"$/);
  // With no interaction the list gives way to the normal touch HUD.
  const stats=await page.evaluate(async()=>{
    if(!await depart)throw Error(document.querySelector('#battle-notice-text').textContent);
    stopBattleLoop();const u=GameState.player,a=u.modelAsset;
    const values=[GameState.arena.id,BattleInput.state,u.maxHp,u.dmg,u.magSize,u.reloadTime,u.pen,u.armor,u.turretArmor,DB[u.id].speed,a.sourceTriangles,a.nativeWheels.length];
    const clock=BattleClock.now;let ms=20000;try {BattleClock.now=()=>ms;
      GameState.bullets=[];for(let i=0;i<8;i++){if(!u.fire())throw Error('Missing clip shot '+i);ms+=u.shotDelay;}
      values.push(GameState.bullets.map(b=>b.dmg),u.isReloading,u.nextShot-(ms-u.shotDelay));
    }finally{BattleClock.now=clock;}
    endBattle(true);endBattle(true);return values;
  });
  assert.deepEqual(stats,['quarry','touch',150,8,8,3800,30,13,13,18,19848,8,Array(8).fill(8),true,3800]);
  assert.deepEqual((await saved()).inventory,{});assert.equal((await saved()).GOLD,before.GOLD);
  await page.locator('#result-screen button').click();await nextMap(page,'desert');
  await page.evaluate(()=>{window.depart=startTraining();});await page.locator('#deploy-skip').click();
  assert.ok(await page.evaluate(async()=>{if(!await depart)return false;stopBattleLoop();endBattle(false);return GameState.arena.id==='desert';}));
  await page.reload();const done=await saved();assert.deepEqual([done.GOLD,done.SILVER,done.XP],[before.GOLD,before.SILVER,before.XP]);assert.deepEqual(done.owned,['MS1',id]);assert.deepEqual(done.rentalBattles,{});assert.deepEqual(done.inventory,{});
});

test('PC: both full 15×15 teams shown before input capture are the actual teams; a cancelled briefing does not settle a battle',async t=>{
  const {page,saved}=await openGame(t,{webgl:true});const before=await saved();
  const [allies,enemies,own,visible]=await page.evaluate(()=>{
    window.go=startBattle(15);
    const list=s=>[...document.querySelectorAll(s+' li')].map(n=>n.dataset.tankId);
    const report=[list('#deploy-allies'),list('#deploy-enemies'),document.querySelector('#deploy-allies .own-seat')?.dataset.tankId,
      document.querySelector('#deploy-roster').getBoundingClientRect().height>0];
    document.querySelector('#deploy-skip').click();return report;
  });
  assert.equal(allies.length,15);assert.equal(enemies.length,15);assert.equal(own,allies[0]);assert.ok(visible);
  assert.ok(await page.evaluate(()=>go));
  assert.deepEqual(await page.evaluate(()=>GameState.units.map(u=>u.id)),allies.concat(enemies));assert.equal(await page.evaluate(()=>BattleInput.state),'waiting');
  await page.evaluate(()=>backToGarage());assert.equal(await page.evaluate(()=>{
    const go=startBattle(7);document.querySelector('#battle-notice .btn').click();return go;
  }),false);assert.deepEqual(await saved(),before);
});

test('mobile optics ×2: TET-100 observes an intact and a wrecked VK 90; yaw, incline and bounded recoil keep its rendered gun on the joint',async t=>{
  const {page,click}=await openGame(t,{mobile:true,webgl:true,seed:{owned:['TET-100'],selected:'TET-100'}});
  await page.setViewportSize({width:800,height:360});await click('ТРЕНИРОВКА');await page.selectOption('#train-nat-select','germany');await page.selectOption('#enemy-select','NAT034');
  await nextMap(page,'city');await page.evaluate(()=>{
    const build=buildBattleWorld;buildBattleWorld=(s,g)=>{window.stage=s;return build(s,g);};
    GameState.controlMode='mobile';window.go=startTraining();document.querySelector('#deploy-skip').click();
  });
  const report=await page.evaluate(async()=>{
    if(!await go)throw Error(document.querySelector('#battle-notice-text').textContent);stopBattleLoop();
    const [p,u]=GameState.units,a=u.modelAsset,local=new THREE.Vector3(...a.gunPivot);let gun,own;
    stage.traverse(o=>{if(o.geometry===a.gun)gun=o;if(o.geometry===p.modelAsset.gun)own=o;});
    BattleView.toggleScope();BattleView.syncCamera();BattleView.aim();const info=[];
    for(const dead of [false,true])for(const pitch of [-.14,.24])for(const when of [-200,0,5000]){
      u.dead=dead;u.angle=.75;u.tAngle=-.4;u.groundPitch=-.06;u.groundRoll=.045;u.aimPitch=pitch;u.lastShot=BattleClock.date()+when;
      BattleView.syncCamera();BattleView.draw();
      const tip=gun.localToWorld(new THREE.Vector3(...a.muzzle)), expected=u.muzzle();
      const shift=gun.position.clone().sub(local), direction=new THREE.Vector3(0,0,-1).applyQuaternion(gun.quaternion);
      info.push([!own.parent.parent.visible,gun.parent.geometry===a.turret,gun.parent.parent.visible,
        shift.length(),shift.clone().cross(direction).length(),tip.distanceTo(new THREE.Vector3(expected.x,expected.h,expected.y)),dead===!gun.material.vertexColors]);
    }
    const zoom=document.querySelector('#zoom-btn').textContent;backToGarage();return {zoom,info};
  });
  assert.equal(report.zoom,'×2');assert.equal(report.info.length,12);
  for(const [i,[hidden,parent,visible,travel,offAxis,tipError,wreck]] of report.info.entries()){
    assert.ok(hidden&&parent&&visible&&wreck);assert.ok(offAxis<1e-6);assert.ok(Math.abs(travel-(i%3===0?0:.12))<1e-6);
    assert.ok(tipError<(i%3===0?.0001:1.1));
  }
});
