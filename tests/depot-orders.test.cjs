const test = require('node:test'), assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto'), fs = require('node:fs'), vm = require('node:vm');
const {database,bridge} = require('./fixtures/referral-db.cjs'), {openGame} = require('./winter-harness.cjs');
const inbox='city_tanks_depot_inbox_v1', roster='city_tanks_depot_roster_v1', send='city_tanks_depot_send_v1';

test('database: one bound identity, validated orders, private delivery and atomic acknowledgement',async t=>{
  const {keeper,identity,rpc,as,rows} = await database(t,{depot:true});
  const cadet=await identity('cadet@players.citytanks.invalid'), legacy=await identity('fixture@example.invalid'), ghost=await identity('anonymous');
  await rows('update auth.users set is_anonymous=true where id=$1',[ghost]);
  const dir = uid=>as(uid,`select * from public.${roster}()`);
  assert.deepEqual((await dir(keeper)).map(v=>v.callsign).sort(),['cadet','fixture_keeper','Танкист-'+legacy.slice(0,6)].sort());
  assert.equal((await rpc(keeper,inbox)).dispatch,true);
  const args=[randomUUID(),cadet,'GOLD',250,null];
  for(const uid of [null,cadet,legacy,ghost]) {
    await assert.rejects(dir(uid),{code:'42501'});await assert.rejects(rpc(uid,send,args),{code:'42501'});
    await assert.rejects(as(uid,'select * from city_tanks_private.depot_orders'),{code:'42501'});
  }
  await assert.rejects(rpc(null,inbox),{code:'42501'});assert.deepEqual(await rpc(cadet,inbox),{dispatch:false,items:[]});
  for(const [kind,n,vehicle] of [['GOLD',0,null],['XP',1000001,null],['SILVER',-1,null],['slot',101,null],['tank',2,'MAUS'],['tank',1,'NOT_IN_CATALOG'],['tank',1,null],['other',1,null],['GOLD',1,'MS1']])
    await assert.rejects(rpc(keeper,send,[randomUUID(),cadet,kind,n,vehicle]));
  for(const target of [ghost,randomUUID()])await assert.rejects(rpc(keeper,send,[randomUUID(),target,'GOLD',1,null]));
  assert.equal(await rpc(keeper,send,args),true);assert.equal(await rpc(keeper,send,args),true);
  await assert.rejects(rpc(keeper,send,[args[0],legacy,'GOLD',250,null]));
  const tickets=async uid=>(await rpc(uid,inbox)).items.map(i=>i.ticket);
  assert.deepEqual(await tickets(cadet),[args[0]]);assert.deepEqual(await tickets(legacy),[]);assert.deepEqual(await tickets(keeper),[]);
  const receipt=JSON.stringify({depotReceipts:[args[0]],GOLD:250});
  // Private receipts settle ONLY with the matching owner's successful save revision.
  await as(legacy,'insert into public.city_tanks_saves_v1 values($1,1,$2)',[legacy,receipt]);
  await as(cadet,"insert into public.city_tanks_saves_v1 values($1,1,'{}')",[cadet]);
  await as(cadet,'update public.city_tanks_saves_v1 set revision=2,progress=$1 where revision=9',[receipt]);
  assert.deepEqual(await tickets(cadet),[args[0]]);
  await as(cadet,'update public.city_tanks_saves_v1 set revision=2,progress=$1 where revision=1',[receipt]);
  assert.deepEqual(await tickets(cadet),[]);
  await as(cadet,"update public.city_tanks_saves_v1 set revision=3,progress=progress-'depotReceipts'");
  assert.equal(await rpc(keeper,send,args),true);assert.deepEqual(await tickets(cadet),[]);
  const catalogue=vm.runInNewContext(fs.readFileSync(require.resolve('../models/catalog.js'),'utf8')+'; Object.keys(DB).sort()');
  assert.deepEqual((await rows('select vehicle from city_tanks_private.depot_catalog')).map(v=>v.vehicle).sort(),Array.from(catalogue));
  // A replacement account using the same callsign does not inherit the pinned identity.
  await rows('delete from auth.users where id=$1',[keeper]);const replacement=await identity('fixture_keeper@players.citytanks.invalid');
  assert.equal((await rpc(replacement,inbox)).dispatch,false);await assert.rejects(rpc(replacement,send,args),{code:'42501'});
});

const active=p=>p.waitForFunction(()=>Accounts.active && !Accounts.switching);
const synced=p=>p.waitForFunction(()=>document.querySelector('#save-status').textContent==='Прогресс сохранён в облаке');
async function accountDesk(p) {
  await p.locator('#rail-profile').click();await p.locator('#identity-account').click();
}
async function login(p,name,register=false) {
  if (!await p.locator('#account-modal').isVisible()) {
    if (await p.locator('#entry-screen').isVisible()) await p.locator(register?'#entry-register':'#entry-login').click();
    else await accountDesk(p);
  }
  const form=p.locator('#account-form');
  if((await form.getAttribute('data-mode')==='register')!==register)await p.locator('#account-switch').click();
  await p.locator('#profile-handle').fill(name);await p.locator('#profile-pass').fill('fixture depot pass');await p.locator('#account-submit').click();await active(p);
  if(await p.locator('#first-sortie').isVisible())await p.locator('#first-sortie-skip').click();
  if(await p.locator('#account-modal').isVisible())await p.locator('#account-back').click();
  await synced(p);
}
async function logout(p) {
  await accountDesk(p);await p.getByRole('button',{name:'Выйти в гостевой ангар'}).click();
  await p.waitForFunction(()=>!Accounts.active&&!Accounts.switching);await p.locator('#account-back').click();
}

test('in-game issue to self and another player; mobile, offline pickup, lost reply and shared-device logout',async t=>{
  const {route,pg,state}=await bridge(t,{depot:true});
  const a=await openGame(t,{route,enterGuest:false,mobile:true}),b=await openGame(t,{route,seed:{GOLD:7}});
  const p=a.page,q=b.page,guest=await b.saved(),hidden=async page=>{
    assert.equal(await page.locator('#depot-open,#depot-desk').count(),0);
  };
  await hidden(p);await hidden(q);
  await login(q,'cadet',true);await hidden(q);
  assert.equal(await q.locator('script[src$="depot-desk.js"]').count(),0);
  await q.evaluate(()=>{
    Object.assign(GameState,{owned:['MS1','T26','T46','T28_USSR','KV1','KV1S','IS','IS3','IS4','GPZ'],selected:'GPZ',rentalBattles:{GPZ:3},usedPromos:['ARTA'],modules:{GPZ:['optics']}});saveProgress();
  });await synced(q);await logout(q);
  await login(p,'fixture_keeper');await p.locator('#depot-open').click();
  const d=p.locator('#depot-desk'),recipient=d.getByLabel('Получатель'),cadet=(await pg.rows("select id from auth.users where email='cadet@players.citytanks.invalid'"))[0].id;
  await d.getByRole('option',{name:'cadet'}).waitFor({state:'attached'});
  assert.equal(await recipient.inputValue(),pg.keeper);
  assert.ok(await d.evaluate(node=>node.scrollWidth<=node.clientWidth && node.getBoundingClientRect().right<=innerWidth));
  const prepare=async(target,kind,amount)=>{
    await recipient.selectOption(target);await d.getByLabel('Что выдать').selectOption(kind);
    if(kind==='tank')await d.getByLabel('Машина').selectOption(amount);else await d.getByLabel('Количество').fill(String(amount));
    await d.getByRole('button',{name:'Проверить выдачу'}).click();
  };
  const confirm=()=>d.getByRole('button',{name:'Подтвердить выдачу'}).click();
  const done=()=>d.locator('[role=status]').filter({hasText:'Отправлено:'}).waitFor();
  const issue=async(target,kind,amount)=>{await prepare(target,kind,amount);await confirm();await done();};
  await prepare(cadet,'GOLD',270);state.dropSend=true;await confirm();await d.locator('[role=status]').filter({hasText:'Нет подтверждения'}).waitFor();
  await p.reload();await active(p);await p.locator('#depot-open').click();await d.getByRole('button',{name:'Повторить с тем же номером'}).click();await done();
  assert.equal((await pg.rpc(cadet,inbox)).items.length,1);
  await issue(cadet,'tank','MAUS');await issue(cadet,'tank','GPZ');await issue(cadet,'tank','LOWE');
  await issue(pg.keeper,'tank','KV13_PT');await p.waitForFunction(()=>GameState.owned.includes('KV13_PT'));
  await issue(pg.keeper,'GOLD',115);assert.equal(await p.locator('#gold-val').innerText(),'115');
  await login(q,'cadet');await q.waitForFunction(()=>GameState.GOLD===270);await synced(q);await hidden(q);
  const fleet=()=>q.evaluate(()=>[GameState.pendingVehicles,GameState.rentalBattles,GameState.modules.GPZ,GameState.owned.filter(x=>x==='GPZ').length,GameState.researched.includes('MAUS')]);
  assert.deepEqual(await fleet(),[['MAUS','LOWE'],{},['optics'],1,true]);
  await q.reload();await active(q);await synced(q);assert.deepEqual(await fleet(),[['MAUS','LOWE'],{},['optics'],1,true]);assert.equal(await q.locator('#gold-val').innerText(),'270');
  // A player already online also receives orders in the hangar, without entering a code or seeing a notice.
  await issue(cadet,'slot',1);await issue(cadet,'XP',300);await issue(cadet,'SILVER',42);
  await q.evaluate(()=>window.dispatchEvent(new Event('focus')));await q.waitForFunction(()=>GameState.XP===800);await synced(q);
  assert.deepEqual(await q.evaluate(()=>[GameState.owned.at(-1),GameState.pendingVehicles,GameState.SILVER,GameState.garageSlots]),['MAUS',['LOWE'],5042,11]);
  assert.deepEqual((await pg.rpc(cadet,inbox)).items,[]);assert.deepEqual(await b.saved(),guest);
  await d.getByRole('button',{name:'В ангар'}).click();await logout(p);await hidden(p);
  await login(p,'cadet');await hidden(p);assert.equal(await p.locator('#gold-val').innerText(),'270');
});

test('a failed recipient save keeps the delivery and local draft together until reload; no second credit',async t=>{
  const {pg,route}=await bridge(t,{depot:true}), {page}=await openGame(t,{route,enterGuest:false});
  await login(page,'pilot',true);
  const uid=(await pg.rows("select id from auth.users where email='pilot@players.citytanks.invalid'"))[0].id;
  let offline=true;
  await page.route('**/city_tanks_saves_v1?*',async r=>{
    if(offline && r.request().method()==='PATCH' && r.request().postDataJSON().progress.depotReceipts.length)return r.abort('internetdisconnected');
    return r.fallback();
  });
  await pg.rpc(pg.keeper,send,[randomUUID(),uid,'GOLD',81,null]);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(()=>GameState.GOLD===81 && document.querySelector('#save-status').textContent.includes('Нет связи'));
  assert.equal((await pg.rpc(uid,inbox)).items.length,1);
  offline=false;await page.reload();await active(page);await synced(page);
  assert.equal(await page.locator('#gold-val').innerText(),'81');assert.deepEqual((await pg.rpc(uid,inbox)).items,[]);
  await page.reload();await active(page);assert.equal(await page.locator('#gold-val').innerText(),'81');
});

test('a late capability response cannot mount controls in the next guest session',async t=>{
  const {route}=await bridge(t,{depot:true});let release,seen;
  const gate=new Promise(r=>release=r), started=new Promise(r=>seen=r);
  const {page}=await openGame(t,{enterGuest:false,route:async r=>{
    if(r.request().url().endsWith('/'+inbox)){seen();await gate;}
    return route(r);
  }});
  try {
    await login(page,'fixture_keeper');await started;
    assert.equal(await page.locator('#depot-open').count(),0);await logout(page);
  } finally {release();}
  await page.waitForLoadState('networkidle');
  assert.equal(await page.locator('#depot-open,#depot-desk,script[src$="depot-desk.js"]').count(),0);
});
