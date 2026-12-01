const test=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),{url,epoch}=require('./preview-harness.cjs'),{service}=require('./account-service.cjs');
const local='ct_progress_16_preview',auth='/auth/v1/',register='/functions/v1/city-tanks-register';
async function checkpoint(t,mobile) {
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-webgl']});
  const p=await b.newPage({viewport:mobile?{width:360,height:640}:{width:1280,height:720},hasTouch:mobile,reducedMotion:'reduce'});
  const api=service(),requests=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await b.close();assert.deepEqual(errors,[]);assert.deepEqual(api.forbidden,[]);assert.equal(api.writes,0);});
  await p.route(/^https?:/,r=>{const u=new URL(r.request().url());if(u.origin===new URL(url).origin)return r.continue();
    requests.push(u.pathname);if(!u.pathname.startsWith(auth)&&u.pathname!==register){errors.push(u.pathname);return r.abort();}return api.route(r);});
  await p.addInitScript(()=>{
    localStorage.setItem('ct_progress_v1','{"GOLD":111}');sessionStorage.setItem('ct_account_tab_v1','other-tab');
    sessionStorage.setItem('ct_auth_v1_other-tab','do-not-read');sessionStorage.setItem('ct_guest_tab_v1','1');
  });await p.clock.setFixedTime(new Date(epoch+60000));await p.goto(url);p.setDefaultTimeout(8000);
  assert.ok(await p.locator('#entry-screen').isVisible());assert.equal(await p.locator('#ui').isVisible(),false);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),local),null);assert.deepEqual(requests,[]);
  return {p,api,requests};
}
async function leave(p){await p.getByRole('button',{name:'Профиль',exact:true}).click();await p.locator('#identity-leave').click();await p.locator('#entry-screen:not([hidden]) #entry-guest:enabled').waitFor();}
async function submit(p,handle,pw){await p.locator('#profile-handle').fill(handle);await p.locator('#profile-pass').fill(pw);await p.locator('#account-submit').click();await p.waitForFunction(()=>!Accounts.switching);}
const selected=p=>p.locator('.tank-slot.selected').waitFor();

test('entry: original registration and login, private 1.6 garages and same-tab resume; no cloud data or guest overwrite',async t=>{
  const {p,requests,api}=await checkpoint(t,false);const user='station_16',pass='sample password';
  await p.locator('#entry-register').click();assert.equal(await p.locator('#account-form').getAttribute('data-mode'),'register');
  await submit(p,'!?',pass);assert.match(await p.locator('#account-message').textContent(),/Позывной/);assert.deepEqual(requests,[]);
  await submit(p,user,pass);await selected(p);assert.deepEqual(requests.filter(s=>s===register||s===auth+'token'),[register,auth+'token']);
  const id=api.users.get(user+'@players.citytanks.invalid').id,key=local+':account:'+id;
  assert.deepEqual(await p.evaluate(([k,l])=>[Accounts.callsign,Accounts.active,JSON.parse(localStorage[k]).GOLD,localStorage.getItem(l)], [key,local]),[user,false,12000,null]);
  await p.evaluate(()=>{GameState.GOLD=31;saveProgress();});assert.equal(await p.evaluate(k=>JSON.parse(localStorage[k]).GOLD,key),31);
  if(url.startsWith('file:')) {
    // Deliberately lose just the primary copy once during navigation. An offline browser
    // may reopen a file origin before its previous renderer has committed localStorage.
    await p.addInitScript(k=>{if(sessionStorage.getItem('simulate-reload')){sessionStorage.removeItem('simulate-reload');localStorage.removeItem(k);}},key);
    await p.evaluate(()=>sessionStorage.setItem('simulate-reload','1'));
  }
  await p.reload();await p.waitForFunction(name=>Accounts.callsign===name&&!Accounts.switching,user);await selected(p);assert.equal(await p.evaluate(()=>GameState.GOLD),31);
  await leave(p);await p.locator('#entry-guest').click();await selected(p);assert.equal(await p.evaluate(()=>GameState.GOLD),12000);
  await p.evaluate(()=>{GameState.GOLD=19;saveProgress();});await leave(p);await p.locator('#entry-register').click();await submit(p,user,pass);assert.match(await p.locator('#account-message').textContent(),/занят/);
  await p.locator('#account-switch').click();await submit(p,user,'bad password');assert.match(await p.locator('#account-message').textContent(),/Проверьте позывной/);
  await submit(p,user,pass);await selected(p);assert.equal(await p.evaluate(()=>GameState.GOLD),31);await leave(p);
  await p.locator('#entry-register').click();await submit(p,'station_alt','another password');await selected(p);assert.equal(await p.evaluate(()=>GameState.GOLD),12000);
  assert.deepEqual(await p.evaluate(k=>[JSON.parse(localStorage[k]).GOLD,localStorage.ct_progress_v1,sessionStorage['ct_auth_v1_other-tab']],local),[19,'{"GOLD":111}','do-not-read']);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage})),/sample password|another password|bad password/);
});
test('touch: cancel registration, network error and offline guest, reload, then return to entrance',async t=>{
  const {p,api}=await checkpoint(t,true);const view=()=>p.evaluate(()=>document.getElementById('entry-screen').scrollWidth<=innerWidth);
  assert.ok(await view());if(url.startsWith('file:')) {
    await p.locator('#entry-film').tap();assert.ok(await p.locator('#film-screen').isVisible());assert.match(await p.locator('#film-hint').textContent(),/MP4|mp4/);assert.equal(await p.locator('#film-player').getAttribute('src'),null);
    await p.locator('#film-screen button').tap();assert.equal(api.rows.size,0);
  }await p.locator('#entry-register').tap();await p.locator('#account-back').tap();
  await p.locator('#entry-login').tap();api.offline=true;await submit(p,'no_network','test password');assert.match(await p.locator('#account-message').innerText(),/интернет/);
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),local),null);await p.locator('#account-back').tap();
  if(url.startsWith('file:'))await p.context().setOffline(true);await p.locator('#entry-guest').tap();await selected(p);await p.reload();await selected(p);
  await leave(p);assert.ok(await view());assert.equal(await p.locator('#entry-guest').isEnabled(),true);
});
