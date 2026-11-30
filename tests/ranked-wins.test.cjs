const test=require('node:test'), assert=require('node:assert/strict');
const {database}=require('./fixtures/referral-db.cjs');
const {randomUUID}=require('node:crypto');
const saves='public.city_tanks_saves_v1', domain='@players.citytanks.invalid';
const roster=n=>[Array(n).fill('MS1'),Array.from({length:n},(_,i)=>i%2?'MS1':'T26')];
const start=(pg,u,teams,sector='city')=>pg.rpc(u,'city_tanks_ranked_start_v1',[sector,JSON.stringify(teams)]);
const report=(pg,u,t,action,data={})=>pg.rpc(u,'city_tanks_ranked_report_v1',[t,action,JSON.stringify(data)]);
const outcome=teams=>({survivor:teams[0][0],wrecks:teams[1]});
const age=(pg,t,interval)=>pg.rows('update city_tanks_private.ranked_sorties set opened=now()-$2::interval where ticket=$1',[t,interval]);
const read=async(pg,id)=>(await pg.rows(`select confirmed_wins,revision,progress from ${saves} where player_id=$1`,[id]))[0];

test('atomic legacy baseline; stale PATCH, explicit replacement and first INSERT can save everything except a ranked delta',async t=>{
  const ids=[], legacy=[17,3.75,-7,'9000',1e30,null];
  const pg=await database(t,{beforeRanking:async pg=>{
    for(const [i,wins] of legacy.entries()) {
      const id=await pg.identity('before'+i+domain); ids.push(id);
      await pg.rows(`insert into ${saves} values ($1,12,$2)`,[id,JSON.stringify({GOLD:61,lifetimeWins:wins,owned:['MS1']})]);
    }
  }});
  for(const [i,id] of ids.entries()) {
    const n=[17,3,0,0,0,0][i]; const row=await read(pg,id);
    assert.equal(row.confirmed_wins,n); assert.equal(row.revision,12); assert.equal(row.progress.GOLD,61);
    assert.equal((await pg.as(id,"select score from public.city_tanks_standings_v1() where category='wins' and is_self"))[0].score,n);
  }
  const id=ids[0];
  for(const [i,forged] of [9001,0,undefined].entries()) {
    const progress={GOLD:70+i,owned:['MS1','T26'],lifetimeWins:forged};
    await pg.as(id,`update ${saves} set progress=$1,revision=$2 where player_id=$3 and revision=$4`,[JSON.stringify(progress),13+i,id,12+i]);
    assert.deepEqual(await read(pg,id),{confirmed_wins:17,revision:13+i,progress:{...progress,lifetimeWins:17}});
  }
  const newbie=await pg.identity('new_cadet'+domain);
  await pg.as(newbie,`insert into ${saves}(player_id,revision,progress) values ($1,1,$2)`,[newbie,JSON.stringify({lifetimeWins:250,GOLD:50})]);
  assert.deepEqual((await read(pg,newbie)).progress,{GOLD:50,lifetimeWins:0});
  await assert.rejects(pg.as(newbie,`update ${saves} set confirmed_wins=10 where player_id=$1`,[newbie]),e=>e.code==='42501');
  await assert.rejects(pg.as(newbie,`insert into ${saves}(player_id,revision,progress,confirmed_wins) values ($1,1,'{}',10)`,[newbie]),e=>e.code==='42501');
  await assert.rejects(pg.as(newbie,'select * from city_tanks_private.win_receipts'),e=>e.code==='42501');
});

test('rank tickets bind a real team roster, owner, observed wreck and terminal result; expired, abandoned and duplicate finishes are harmless',async t=>{
  const pg=await database(t); const [u,v]=await Promise.all(['pilot','other'].map(s=>pg.identity(s+domain)));
  for(const id of [u,v]) await pg.as(id,`insert into ${saves}(player_id,revision,progress) values($1,1,'{"owned":["MS1"]}')`,[id]);
  const teams=roster(7), begin=async(r=teams)=>{const id=await start(pg,u,r);assert.match(id,/^[\da-f-]{36}$/);await age(pg,id,'30s');return id;};
  const contact=async(tk,r=teams)=>assert.deepEqual(await report(pg,u,tk,'contact',{slot:0,tank:r[1][0]}),{status:'observed'});
  for(const r of [roster(1),roster(8),[teams[0],[]],null,{},[teams[0].map(()=> 'T67'),teams[1]],[teams[0],Array(7).fill('NOT_A_TANK')]]) assert.equal(await start(pg,u,r),null);
  assert.equal(await start(pg,u,teams,'nowhere'),null);
  await assert.rejects(start(pg,null,teams),e=>e.code==='42501');
  await pg.rows("update auth.users set banned_until=now()+interval '1 day' where id=$1",[v]);await assert.rejects(start(pg,v,teams),e=>e.code==='42501');
  await pg.rows('update auth.users set banned_until=null,is_anonymous=true where id=$1',[v]);await assert.rejects(start(pg,v,teams),e=>e.code==='42501');
  await pg.rows('update auth.users set is_anonymous=false where id=$1',[v]);
  let tk=await begin();assert.equal((await report(pg,v,tk,'finish',outcome(teams))).status,'closed');
  assert.equal((await report(pg,u,tk,'contact',{slot:7,tank:'T26'})).status,'invalid');
  assert.equal((await report(pg,u,tk,'contact',{slot:0,tank:'MS1'})).status,'invalid');
  assert.equal((await report(pg,u,tk,'finish',outcome(teams))).status,'closed'); // no confirmed contact
  for(const end of [{won:true},{survivor:null,wrecks:teams[1]}, {survivor:'MS1',wrecks:teams[1].slice(1)}]) {
    tk=await begin();await contact(tk);assert.equal((await report(pg,u,tk,'finish',end)).status,'closed');
  }
  for(const time of ['25 hours','0 seconds']) {tk=await begin();await contact(tk);await age(pg,tk,time);assert.equal((await report(pg,u,tk,'finish',outcome(teams))).status,'closed');}
  tk=await begin();await contact(tk);await report(pg,u,tk,'cancel');assert.equal((await report(pg,u,tk,'finish',outcome(teams))).status,'closed');
  tk=await begin();await contact(tk);await begin();assert.equal((await report(pg,u,tk,'finish',outcome(teams))).status,'closed');
  assert.equal((await read(pg,u)).confirmed_wins,0);
  for(const [i,n] of [7,10,15].entries()) {
    const r=roster(n);tk=await begin(r);await contact(tk,r);
    for(let retry=0;retry<2;retry++) assert.deepEqual(await report(pg,u,tk,'finish',outcome(r)),{status:'credited',wins:i+1});
  }
  assert.equal((await report(pg,u,randomUUID(),'finish',outcome(teams))).status,'closed');
  assert.deepEqual(await read(pg,u),{revision:1,progress:{owned:['MS1'],lifetimeWins:3},confirmed_wins:3});
  assert.deepEqual(await pg.rows('select kind,team_size from city_tanks_private.win_receipts order by team_size'),[7,10,15].map(n=>({kind:'solo',team_size:n})));
  // Old tab still holds its original revision. Its garage edit survives without undoing any receipt.
  await pg.as(u,`update ${saves} set revision=2, progress='{"GOLD":47,"lifetimeWins":5000}' where player_id=$1 and revision=1`,[u]);
  assert.deepEqual(await read(pg,u),{revision:2,progress:{GOLD:47,lifetimeWins:3},confirmed_wins:3});
  assert.equal((await read(pg,v)).confirmed_wins,0);
});
