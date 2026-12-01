const test = require('node:test'), assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const fs = require('node:fs'), path = require('node:path');
const {openGame} = require('./winter-harness.cjs'), {bridge} = require('./fixtures/referral-db.cjs'), {service} = require('./account-service.cjs');
const local = 'ct_progress_v1', preview = 'ct_progress_16_preview';
const active = p => p.waitForFunction(() => Accounts.active && !Accounts.switching);
const synced = p => p.waitForFunction(() => document.getElementById('save-status').textContent === 'Прогресс сохранён в облаке');
const tank = p => p.locator('.tank-slot.selected').waitFor();
async function login(p, name, password) {
  await p.locator('#entry-login').click();
  await p.locator('#profile-handle').fill(name); await p.locator('#profile-pass').fill(password);
  await p.locator('#account-submit').click(); await active(p);
}
async function account(p) {
  await p.locator('#rail-profile').click(); await p.locator('#identity-account').click();
  assert.ok(await p.locator('#cloud-profile').isVisible());
}

test('site release: no game archive on disk or in the public receipt; the trailer stays available', () => {
  const dir=path.dirname(path.resolve(process.env.CITY_TANKS_INDEX || path.join(__dirname,'../dist/index.html')));
  const archives=fs.readdirSync(dir,{recursive:true}).filter(name=>/\.zip$/i.test(name));
  assert.deepEqual(archives.sort(),['CITY-TANKS-1.3-TRAILER.zip','CITY-TANKS-TRAILER.zip']);
  const {files}=JSON.parse(fs.readFileSync(path.join(dir,'release.json'),'utf8'));
  assert.ok(!files.some(f=>/\.zip$/i.test(f.path)));
  assert.ok(files.some(f=>f.path==='CITY-TANKS-1.6-TRAILER.mp4' && fs.statSync(path.join(dir,f.path)).size===f.bytes));
});

test('production gate: old guest keeps fleet, equipment, balance and research; preview data is never imported or overwritten', async t => {
  const old = {owned:['MS1','TAS'], selected:'TAS', researched:['MS1','TAS'], modules:{TAS:['optics']}, GOLD:87, SILVER:7654, XP:98, usedPromos:['BOB'], lifetimeWins:21};
  const {page:p, saved} = await openGame(t,{seed:old, enterGuest:false, mobile:true});
  await p.evaluate(k=>{localStorage.setItem(k,'{"GOLD":12000}'); sessionStorage.setItem('ct_guest_tab_16_preview','1');}, preview);
  await p.reload(); await p.locator('#entry-guest:enabled').waitFor();
  assert.equal(await p.evaluate(()=>[document.documentElement.dataset.channel,PREVIEW_16,LOCAL_SAVE_KEY].join('/')), 'production/false/ct_progress_v1');
  assert.deepEqual(await saved(), old); assert.equal(await p.locator('a[href*=".zip" i]').count(),0);
  assert.ok(await p.locator('#entry-film').isVisible());
  assert.doesNotMatch(await p.locator('#entry-screen').innerText(), /ПРЕДПРОСМОТР/);
  await p.locator('#entry-register').click(); assert.match(await p.locator('#account-intro').innerText(), /облачн/);
  await p.locator('#account-back').click(); await p.locator('#entry-guest').click(); await tank(p);
  assert.equal(await p.locator('a[href*=".zip" i]').count(),0);
  assert.ok(await p.locator('.station-footer a[href$="TRAILER.mp4"]').isVisible());
  const s = await saved(); assert.deepEqual([s.owned,s.selected,s.modules,s.researched,s.GOLD,s.SILVER,s.XP,s.lifetimeWins,s.usedPromos],
    [old.owned,'TAS',old.modules,['MS1','TAS44'],87,7654,98,21,['BOB']]);
  assert.equal(s.fieldStores.ap,12); assert.equal(s.appearance.badge,'badge-chevron');
  await p.locator('[data-desk="stock-desk"]').click(); await p.locator('[data-buy-item="ap"]').click();
  await p.locator('#stock-desk .desk-close').click(); await p.reload(); await tank(p);
  const bought = await saved(); assert.deepEqual([bought.GOLD,bought.SILVER,bought.fieldStores.ap],[87,7554,22]);
  assert.equal(await p.evaluate(k=>localStorage[k],preview),'{"GOLD":12000}');
  await p.locator('#select-mode').click(); assert.equal(await p.locator('#mode-rules li').count(),6);
  await p.locator('#platoon-open').click(); assert.ok(await p.locator('#platoon-guest').isVisible()); await p.locator('#platoon-back').click();
  await p.locator('#rail-profile').click(); assert.ok(await p.locator('#identity-account').isVisible());
  await p.locator('#identity-leave').click(); await p.locator('#entry-screen:not([hidden]) #entry-guest:enabled').waitFor();
  assert.deepEqual(await saved(),bought);
});

test('new and pre-v1 guests: normal starter economy and original single-account migration, without a demo top-up', async t => {
  const {page:p,saved} = await openGame(t,{enterGuest:false});
  await p.evaluate(k=>localStorage.setItem(k,'{"GOLD":12000}'),preview);
  await p.locator('#entry-guest').click(); await p.locator('#first-sortie-skip').click();
  const fresh = await saved(); assert.deepEqual([fresh.owned,fresh.GOLD,fresh.SILVER,fresh.XP],[['MS1'],0,5000,500]);
  await p.locator('#rail-profile').click(); await p.locator('#identity-leave').click(); await p.locator('#entry-guest:enabled').waitFor();
  await p.evaluate(k=>{localStorage.removeItem(k);localStorage.setItem('ct_users',JSON.stringify({previous:{data:{owned:['MS1','TIGER1'],selected:'TIGER1',GOLD:63,fieldStores:{ap:0}}}}));},local);
  await p.locator('#entry-guest').click(); await tank(p); const legacy = await saved();
  assert.deepEqual([legacy.owned,legacy.selected,legacy.GOLD,legacy.fieldStores.ap],[['MS1','TIGERI'],'TIGERI',63,0]);
});

test('original cloud account resumes its migrated garage, saves supplies and badge, reads own ranking, creates a platoon and logs out to the original guest', async t => {
  const {route,pg} = await bridge(t,{platoons:true,standings:true,depot:true});
  const old = {owned:['MS1','TAS'], selected:'TAS', researched:['MS1','TAS'], GOLD:431, SILVER:11111, XP:33, modules:{TAS:['optics']}, totalBattles:20};
  const savedRow=async()=>(await pg.rows('select revision,progress from public.city_tanks_saves_v1 where player_id=$1',[pg.keeper]))[0];
  await pg.as(pg.keeper,'insert into public.city_tanks_saves_v1 (player_id,revision,progress) values ($1,9,$2)',[pg.keeper,JSON.stringify(old)]);
  const guest={GOLD:55,selected:'MS1',owned:['MS1']}, {page:p,saved}=await openGame(t,{route,enterGuest:false,seed:guest});
  await login(p,'fixture_keeper','fixture depot pass'); await synced(p); await tank(p);
  const migrated=await savedRow(); assert.deepEqual([migrated.revision,migrated.progress.GOLD,migrated.progress.owned,migrated.progress.researched,migrated.progress.modules.TAS,migrated.progress.fieldStores.ap],
    [10,431,['MS1','TAS'],['MS1','TAS44'],['optics'],12]); assert.deepEqual(await saved(),guest);
  // A cosmetic earned by this fixture is equipped through the actual profile, not an account preference.
  await p.evaluate(()=>{ProfileCollection.draw(GameState.appearance,()=>0);saveProgress();});
  await p.locator('#rail-profile').click(); assert.equal(await p.locator('#account-mode').innerText(),'fixture_keeper');
  assert.equal(await p.locator('#identity-leave').isVisible(),false);
  await p.locator('[data-item="badge-fox"]').click(); await p.locator('#identity-equip').click(); await p.locator('#review-profile .desk-close').click();
  await p.locator('[data-desk="stock-desk"]').click(); await p.locator('[data-buy-item="ap"]').click(); await p.locator('#stock-desk .desk-close').click();
  await synced(p); await p.reload(); await active(p); await synced(p);
  const s=(await savedRow()).progress; assert.deepEqual([s.appearance.badge,s.fieldStores.ap,s.SILVER,s.GOLD],['badge-fox',22,11011,431]);
  assert.match(await p.locator('#rail-badge').getAttribute('src'),/badge-fox/);
  await p.locator('#leaderboard-open').click(); await p.locator('#standings-table .standings-self').first().waitFor();
  await p.locator('#leaderboard-modal').getByRole('button',{name:'В ангар',exact:true}).click();
  const ranked=await p.evaluate(async()=>{const ticket=await Accounts.startRanked('city', [['TAS',...Array(6).fill('GB-055')],['TAS44','CSABA','NIMROD','ZRINYI2','GBS-019','B25-025','MS1']]); ticket?.cancel(); return !!ticket;});
  assert.equal(ranked,true);
  await p.locator('#select-mode').click(); await p.locator('#platoon-open').click(); await p.locator('#platoon-create').click();
  await p.locator('#platoon-code').waitFor(); assert.match(await p.locator('#platoon-code').inputValue(),/^[\da-f]{8}$/i); await p.locator('#platoon-back').click();
  await account(p); await p.locator('#referral-desk summary').click(); await p.locator('#invite-create').click(); await p.locator('#invite-url').waitFor();
  assert.match(await p.locator('#invite-url').inputValue(),/^https:\/\/wotanks-mini\.vercel\.app\/\?ref=/);
  await p.getByRole('button',{name:'Выйти в гостевой ангар'}).click(); await p.waitForFunction(()=>!Accounts.active&&!Accounts.switching);
  assert.equal((await saved()).GOLD,55); assert.match(await p.locator('#rail-badge').getAttribute('src'),/badge-chevron/);
  assert.equal((await savedRow()).progress.appearance.badge,'badge-fox'); assert.equal(await p.evaluate(k=>localStorage.getItem(k),preview),null);
});

test('conflicting pre-release draft stays private until the player chooses a version',async t=>{
  const api=service(); api.time='2026-11-22T10:30:00Z'; const id=randomUUID(),email='saved_crew@players.citytanks.invalid';
  api.users.set(email,{id,email,password:'fixture pass'});api.rows.set(id,{revision:8,progress:{GOLD:999,owned:['MS1','IS3'],selected:'IS3'}});
  const {page:p,saved}=await openGame(t,{route:api.route,enterGuest:false,seed:{GOLD:81}});
  await p.evaluate(id=>localStorage.setItem('ct_cloud_draft_v1:'+id+':old-tab',JSON.stringify({rev:7,at:42,data:{GOLD:111,owned:['MS1']}})),id);
  await login(p,'saved_crew','fixture pass'); await p.locator('#cloud-conflict').waitFor(); assert.equal(api.writes,0);
  await p.locator('#cloud-keep').click(); await p.locator('#review-local').waitFor(); assert.match(await p.locator('#review-local').innerText(),/111/); assert.match(await p.locator('#review-cloud').innerText(),/999/);
  await p.locator('#cloud-cancel').click(); assert.equal(api.rows.get(id).revision,8);
  p.once('dialog',d=>d.accept()); const file=p.waitForEvent('download'); await p.locator('#cloud-recover').click(); assert.equal((await file).suggestedFilename(),'city-tanks-progress.json'); await synced(p);
  assert.equal(await p.evaluate(()=>GameState.GOLD),999); assert.equal(api.rows.get(id).progress.GOLD,999); assert.deepEqual(await saved(),{GOLD:81});
});
