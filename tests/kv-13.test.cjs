const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {createHash} = require('node:crypto');
const {openGame} = require('./winter-harness.cjs');
const root = process.env.CITY_TANKS_INDEX ? path.dirname(process.env.CITY_TANKS_INDEX) : path.resolve(__dirname,'..');
const asset = name => fs.readFileSync(path.join(root,'models',name));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('the original rig and cut-out are preserved; the regular turret sits on the actual circular deck rim',()=>{
  const old = asset('kv-13-pt.mesh.js').toString();
  assert.equal(sha(old.replace('"id":"KV13_PT"','"id":"NAT009"')),'78e23a8fe28b2594f18459dcee35a5aed1a616635d49cec930086dbc214683a0');
  assert.equal(sha(asset('kv-13-pt.webp')),'87c29fc7b1dc32f67920fdb8656eac5de8a4935ec3c5ecf52e0908b591907361');
  assert.ok(!asset('national-009.webp').equals(asset('kv-13-pt.webp')));
  const d = JSON.parse(asset('national-009.mesh.js').toString().slice('BattleModels.receive('.length,-3));
  const body = Buffer.from(d.meshes.find(([part])=>part==='body')[1],'base64');
  const rimAt = height => {
    const points = new Set();
    for(let i=0;i<body.length;i+=6) if(body.readInt16LE(i+2)===height) points.add([body.readInt16LE(i),body.readInt16LE(i+4)].join(','));
    return [...points].map(p=>p.split(',').map(Number));
  };
  const lower = rimAt(1570).concat(rimAt(1571));
  const rim = rimAt(1602).filter(([x,z])=>lower.some(([a,b])=>Math.hypot(a-x,b-z)<2));
  assert.equal(rim.length,20);
  const [x,y,z] = d.pivot.map(v=>v*1000);
  assert.equal(y,1602);
  for(const [rx,rz] of rim) assert.ok(Math.abs(Math.hypot(rx-x,rz-z)-803)<1,'ring concentric with yaw axis');
});

test('offline hangar and battle: existing ownership stays put; two distinct mounts, one locked, both fire from the rendered barrel',async t=>{
  const {page,click,saved} = await openGame(t,{webgl:true,seed:{owned:['MS1','NAT009'],selected:'NAT009',modules:{NAT009:['optics']},upgrades:{NAT009:{engine:1}}}});
  await page.context().setOffline(true);
  await page.waitForFunction(()=>DepotView.stats()?.id==='NAT009');
  assert.deepEqual((await saved()).owned,['MS1','NAT009']);
  assert.equal(await page.locator('.tank-slot[data-tank-id="KV13_PT"]').count(),0);
  const available = await page.evaluate(()=>{
    const boxes = id=>Object.keys(CONTAINERS).filter(k=>CONTAINERS[k].vehicles?.includes(id));
    const other = 'KV13_PT';
    return [DB[other].cls, DB[other].yawLimits, boxes(other), boxes('NAT009'), LISTED_TANKS.includes(DB[other]),
      Object.values(BRANCHES).some(b=>b.tanks.includes(DB[other])), WinterSeason.saleDates(Date.now()).some(x=>x.tank.id===other),
      Object.values(CONFIG.PROMOCODES).some(p=>p.vehicle===other)];
  });
  assert.deepEqual(available,['td',[0,0],[],['national-ussr'],false,false,false,false]);
  // Explicit issue in this isolated profile, not a conversion or an automatic gift.
  await page.evaluate(()=>{HangarSlots.issue('KV13_PT');saveProgress();renderCarousel();});
  await click('Выбрать для боя: КВ-13 ПТ');
  await page.waitForFunction(()=>DepotView.stats()?.id==='KV13_PT');
  await click('ТРЕНИРОВКА');await page.selectOption('#train-nat-select','ussr');
  assert.equal(await page.locator('#enemy-select option[value="KV13_PT"]').count(),0);
  await page.selectOption('#enemy-select','NAT009');
  await require('./fixtures/sortie-map.cjs')(page,'city');
  const report = await page.evaluate(async()=>{
    const build=buildBattleWorld;let scene;
    buildBattleWorld=(s,g)=>{scene=s;return build(s,g);};
    try {
      const go=startTraining();document.getElementById('deploy-skip').click();
      if(!await go) throw Error(document.getElementById('battle-notice-text').textContent);
      stopBattleLoop();const [fixed,regular]=GameState.units;
      const start=fixed.angle;
      for(let i=0;i<40;i++) TrackDrive.step(fixed,0,1,false);
      const turn=Math.abs(wrapAngle(fixed.angle-start));
      const poses=[fixed,regular].map(u=>{
        u.setLook(u.angle+Math.PI/2,.12);u.slewSight(Math.PI,Math.PI);BattleView.draw();
        let gun;scene.traverse(o=>{if(o.geometry===u.modelAsset.gun) gun=o;});
        const tip=gun.localToWorld(new THREE.Vector3(...u.modelAsset.muzzle));
        const dir=gun.getWorldDirection(new THREE.Vector3());
        if(!u.fire()) throw Error('No shot: '+u.id);
        const b=GameState.bullets.at(-1);
        return [u.id,wrapAngle(u.tAngle-u.angle),wrapAngle(gun.parent.rotation.y),u.aimPitch,
          tip.distanceTo(new THREE.Vector3(b.x,b.h,b.y)),dir.distanceTo(new THREE.Vector3(b.dx,b.dh,b.dy))];
      });
      return {turn,poses,rise:regular.modelAsset.height-fixed.modelAsset.height};
    } finally {buildBattleWorld=build;backToGarage();}
  });
  assert.ok(report.turn>.1 && report.rise>.6);
  for(const [i,[id,simYaw,meshYaw,pitch,tipError,headingError]] of report.poses.entries()) {
    const wanted=i?Math.PI/2:0;
    assert.equal(id,i?'NAT009':'KV13_PT');assert.ok(Math.abs(simYaw-wanted)<1e-8 && Math.abs(meshYaw+wanted)<1e-8);
    assert.ok(Math.abs(pitch-.12)<1e-8 && tipError<1e-5 && headingError<1e-6);
  }
  await page.reload();await page.waitForFunction(()=>DepotView.stats()?.id==='KV13_PT');
  const s=await saved();assert.deepEqual(s.owned,['MS1','NAT009','KV13_PT']);assert.equal(s.selected,'KV13_PT');
  assert.deepEqual(s.modules.NAT009,['optics']);assert.deepEqual(s.upgrades.NAT009,{engine:1});
});
