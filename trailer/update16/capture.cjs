// Photograph the shipping preview with a disposable, offline Playwright profile. No accounts or cloud calls.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('../../tests/node_modules/playwright-core');
const root=path.resolve(__dirname,'../..'),[work,...units]=process.argv.slice(2);if(!work)throw Error('Specify an external rushes directory');
const dir=(...names)=>{const d=path.resolve(work,...names);fs.mkdirSync(d,{recursive:true});return d;};
const modes=['boss','gravity','uprising','hybrid','mad','burn'];
const routes=['B25-015','B25-020','B25-025','GB-010','GB-014','GB-019','GB-020','GB-026','GB-035','GB-036','GB-040','GB-049','GB-055'];
async function still(p,what,name){await p.evaluate(()=>document.fonts.ready);await (what?p.locator(what):p).screenshot({path:path.join(dir('ui'),name+'.png'),animations:'disabled'});}
async function film(p,name,n,ext='jpg'){const d=dir('rush',name);for(let i=0;i<n;i++){const data=await p.evaluate(([i,n])=>shot(i/(n-1),i),[i,n]);fs.writeFileSync(path.join(d,`${String(i).padStart(3,'0')}.${ext}`),Buffer.from(data,'base64'));}}
async function ui(p){
  await still(p,null,'gate');await p.locator('#entry-login').click();await still(p,'#account-modal','login');await p.locator('#account-back').click();
  await p.locator('#entry-guest').click();await p.waitForFunction(()=>DepotView.stats()?.calls>0);await still(p,null,'hangar');
  const wallet=await p.evaluate(()=>GameState.SILVER);
  await p.locator('[data-desk="stock-desk"]').click();await still(p,'#stock-desk','shells');await p.locator('[data-buy-item=ap]').click();await still(p,'#stock-desk','shells-paid');
  await p.locator('[data-stock-tab=kits]').click();await p.locator('[data-buy-item=repair]').click();await still(p,'#stock-desk','kits');
  const receipt=await p.evaluate(()=>[GameState.SILVER,GameState.fieldStores.ap,GameState.fieldStores.repair]);assert.deepEqual(receipt,[wallet-600,40,2]);await p.locator('#stock-desk .desk-close').click();
  // Already collected in the filming guest. Try-on and equip below use the real desks.
  await p.evaluate(()=>{for(const id of ['badge-fox','banner-aurora']){const pool=ProfileCollection.missing(GameState.appearance),i=pool.findIndex(x=>x.id===id);ProfileCollection.draw(GameState.appearance,()=>(i+.5)/pool.length);}});
  await p.getByRole('button',{name:'Профиль',exact:true}).click();await still(p,'#identity-card','card-stock');
  await p.locator('[data-item=badge-fox]').click();await p.locator('#identity-equip').click();await still(p,'#identity-card','card-fox');await still(p,'#identity-grid','badges');
  await p.locator('#identity-tabs [data-kind=banner]').click();await p.locator('[data-item=banner-aurora]').click();await p.locator('#identity-equip').click();await still(p,'#identity-card','card-aurora');await still(p,'#identity-grid','banners');await still(p,'#review-profile','profile');
  await p.locator('#review-profile .desk-close').click();
  const data=await p.evaluate(ids=>({modes:ArcadeOps.modes,period:ArcadeOps.windowMs,finish:DB['B25-003'].n,routes:ids.map(id=>{const t=DB[id],r=BRANCHES[t.nat].routes.find(r=>r.at(-1).id===id);if(!r||t.tier!==10)throw Error(id);return {id,name:t.n,nat:t.nat,country:CONFIG.NATIONS[t.nat],cls:t.cls,hp:t.hp,speed:t.speed,shot:shotDamage(t),mag:t.mag||1,salvo:t.salvo||1,ms:t.reload,route:r.slice(-3).map(x=>x.n)};}),
    boxes:['golden','national-hungary','national-uk'].map(id=>({id,name:CONTAINERS[id].name,title:CrateExhibits.catalog[id].kind,count:CONTAINERS[id].vehicles.length})),gold:CONTAINERS.golden.cost.gold,chance:NATIONAL_BOX_CHANCE,appearance:[GameState.appearance.badge,GameState.appearance.banner]}),routes);
  assert.deepEqual(data.boxes.map(b=>b.count),[12,4,15]);assert.deepEqual(data.appearance,['badge-fox','banner-aurora']);assert.equal(data.gold,1000);assert.equal(data.chance,.2);fs.writeFileSync(path.join(dir(),'ledger.json'),JSON.stringify({...data,receipt},null,2));
}
async function gold(p){
  // Capture the actual gold material and polar hangar lights; change only the camera for the shot.
  await p.evaluate(()=>{const old=THREE.Scene.prototype.onAfterRender;THREE.Scene.prototype.onAfterRender=function(r,s,c){old.apply(this,arguments);if(r.domElement.id==='depot-canvas')window.stage16=[r,s,c];};});
  await p.locator('#entry-guest').click();await p.locator('[data-tank-id="B25-003"] .slot-select').click();await p.waitForFunction(()=>DepotView.stats()?.id==='B25-003'&&window.stage16);
  await p.evaluate(()=>{const [r,s,c]=stage16,cam=c.clone();cam.clearViewOffset();cam.aspect=16/9;cam.zoom=1.03;cam.updateProjectionMatrix();r.setPixelRatio(1);r.setSize(1024,576,false);const v=new THREE.Vector3();
    window.shot=u=>{const a=.62+.73*u,d=8.5+1.4*u;cam.position.set(Math.sin(a)*d,2.05+u*.96,Math.cos(a)*d-.4);cam.lookAt(v.set(0,1.05,-.35));r.render(s,cam);return r.domElement.toDataURL('image/jpeg',.93).split(',')[1];};});await film(p,'gold-depot',92);
}
async function crate(p,id){await p.evaluate(id=>{const T=THREE,r=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(840,512,false);r.setClearColor(0,0);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.16;
  const s=new T.Scene(),rig=CrateModel.build(id);CrateModel.light(s);s.add(rig.group);const cam=new T.PerspectiveCamera(27,840/512,.05,60),v=new T.Vector3();const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  window.shot=u=>{const lid=ease((u-.19)/.39),a=.69-.41*u,d=5.48+lid*.67;rig.hinge.rotation.x=CrateMotion.angle*lid;cam.position.set(Math.sin(a)*d,2.19+lid*1.85,Math.cos(a)*d);cam.lookAt(v.set(0,.69+lid*.19,-.24*lid));r.render(s,cam);return r.domElement.toDataURL('image/webp',.95).split(',')[1];};
},id);await film(p,id,82,'webp');}
async function drive(p,id,event=null){
  // Use each *actual* window of the offline UTC calendar; never patch the match rules.
  await p.evaluate(id=>{const state=previewGarage();state.owned.push(id);state.selected=id;localStorage.setItem(LOCAL_SAVE_KEY,JSON.stringify(state));},id);
  await p.locator('#entry-guest').click();await p.waitForFunction(()=>DepotView.stats()?.calls>0);
  if(event){await p.locator('#select-mode').click();await p.locator('[data-mode=event]').click();await still(p,'.mode-feature','menu-'+event);if(event==='boss')await still(p,'#mode-desk','modes');await p.locator('#accept-mode').click();}
  const n=event?42:64;await p.evaluate(async({id,n,event})=>{const g=GameState;g.controlMode='mobile';
    const map={boss:'city',gravity:'frost',uprising:'quarry',hybrid:'desert',mad:'port',burn:'field'}[event]||(id==='GB-040'?'field':'frost');BattleMaps.randomId=()=>map;
    const weather=WeatherEngine.initWeatherForBattle;WeatherEngine.initWeatherForBattle=function(...args){weather.apply(this,args);this.currentWeather='clear';};
    document.getElementById('enemy-select').value='MS1';if(event&&ArcadeOps.current().mode.id!==event)throw Error('wrong UTC window');if(!(await (event?startBattle('event'):launchBattle(1))))throw Error(document.getElementById('battle-notice-text').textContent);stopBattleLoop();stopPerfMonitor();const tank=g.player;
    const fn=THREE.Scene.prototype.onAfterRender;let r;THREE.Scene.prototype.onAfterRender=function(renderer){fn.apply(this,arguments);if(renderer.domElement.id==='game')r=renderer;};BattleView.draw();THREE.Scene.prototype.onAfterRender=fn;if(!r)throw Error('No game camera');
    const cam=new THREE.PerspectiveCamera(34,16/9,.65,18000),draw=r.render.bind(r);r.setPixelRatio(1);r.setSize(896,504,false);r.render=s=>draw(s,cam);
    const time=BattleClock.now(),date=BattleClock.date(),x=tank.x,y=tank.y;let tick=0,spent=0,jump=false;BattleClock.now=()=>time+tick*1000/60;BattleClock.date=()=>date+tick*1000/60;
    window.shot=(u,i)=>{g.keys.KeyW=u<.71;while(tick<Math.round(i*60/12)){tick++;update();}
      if(i===12&&event&&g.operation.gravity)jump=g.operation.jump(tank);
      if(!event&&id==='GB-040'&&i===36){const pre=g.fieldStores.ap;if(!tank.fire(0))throw Error('no salvo');spent=pre-g.fieldStores.ap;}
      const ground=surfaceHeight(tank.x,tank.y),above=Math.max(0,tank.rideHeight-ground),flying=event==='gravity'||event==='hybrid';
      const a=tank.angle+(id==='GB-010'?1.29:.92)+.55*u,d=(id==='GB-010'?104:132)-12*u+(flying?.42*above:0);
      cam.position.set(tank.x+Math.cos(a)*d,ground+32+u*12+(flying?.72*above:0),tank.y+Math.sin(a)*d);cam.lookAt(tank.x+Math.cos(tank.angle)*3,ground+11+above*(flying?1:.47),tank.y+Math.sin(tank.angle)*3);cam.updateMatrixWorld();BattleView.draw();return r.domElement.toDataURL('image/jpeg',.93).split(',')[1];};
    window.slate=()=>({id,event:g.operation?.mode.id||null,units:g.units.length,metres:Math.hypot(tank.x-x,tank.y-y)/BATTLE_UNITS_PER_METRE,spent,jump,frames:n});
  },{id,n,event});if(event)await still(p,'#event-hud','hud-'+event);const name=event||id;await film(p,name,n);const log=await p.evaluate(()=>slate());assert.equal(log.event,event);assert.equal(log.units,event?14:2);assert.ok(log.metres>.1);assert.equal(log.spent,!event&&id==='GB-040'?2:0);assert.equal(log.jump,event==='gravity'||event==='hybrid');fs.writeFileSync(path.join(dir('rush',name),'slate.json'),JSON.stringify(log));}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
 for(const key of units.length?units:['ui','gold','golden','national-hungary','national-uk','GB-010','GB-040',...modes]){
  const ctx=await b.newContext({offline:true,viewport:{width:1280,height:800},reducedMotion:'reduce'});try{const p=await ctx.newPage(),issues=[];p.setDefaultTimeout(25000);p.on('pageerror',e=>issues.push(e.message));await p.route(/^https?:/,r=>{issues.push(r.request().url());return r.abort();});await p.clock.setFixedTime(new Date(Date.UTC(2026,10,22,1)+Math.max(0,modes.indexOf(key))*72*3600000));await p.goto(pathToFileURL(path.join(root,'index.html')).href);
   if(key==='ui')await ui(p);else if(key==='gold')await gold(p);else if(modes.includes(key))await drive(p,key==='boss'?'GB-040':'GB-010',key);else if(key==='GB-010'||key==='GB-040')await drive(p,key);else await crate(p,key);assert.deepEqual(issues,[]);console.log(key,'OK');
  }finally{await ctx.close();}
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
