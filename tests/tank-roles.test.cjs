const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=process.env.CITY_TANKS_INDEX?path.dirname(path.resolve(process.env.CITY_TANKS_INDEX)):path.join(__dirname,'..');
function catalog(){
  const ctx=vm.createContext({});
  for(const file of ['models/catalog.js','js/tank-roles.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
  return vm.runInContext('({DB,LISTED_TANKS,TankRoles})',ctx);
}

test('canonical role registry covers every eligible tier VI–X vehicle and keeps fallbacks explicit',()=>{
  const {DB,LISTED_TANKS,TankRoles}=catalog(),
    eligible=LISTED_TANKS.filter(t=>t.tier>=6&&t.tier<=10&&(!t.source||['premium','collection'].includes(t.source))),
    classNumber={lt:1,mt:2,ht:3,td:4,spg:5};
  assert.equal(Object.keys(TankRoles.explicit).length,294);
  assert.equal(eligible.length,392);
  assert.equal(eligible.filter(t=>TankRoles.explicit[t.id]).length,292);
  assert.equal(eligible.filter(t=>!TankRoles.explicit[t.id]).length,100);
  for(const tank of eligible){
    const role=TankRoles.of(tank.id);
    assert.ok(role,tank.id+' has no role');
    assert.equal(Number(role.code[0]),classNumber[tank.cls],tank.id+' role/class conflict');
    assert.equal(role.explicit,!!TankRoles.explicit[tank.id],tank.id+' source marker');
    assert.equal(TankRoles.matchKey(tank.id),role.code,tank.id+' high-tier matchup key');
  }
  assert.deepEqual({...TankRoles.defaults},{lt:'1.3',mt:'2.1',ht:'3.4',td:'4.4',spg:'5.1'});
  for(const id of ['GB-016','GB-010','B25-025','GBS-019','B25-020'])assert.equal(TankRoles.of(id).explicit,false,id);
  for(const id of ['MS1','BT7','GPZ']){
    assert.equal(TankRoles.of(id),null,id+' should not receive a VI–X role');
    assert.equal(TankRoles.matchKey(id),DB[id].cls,id+' lower-tier class key');
  }
});

test('aliases and the four catalogue-class corrections are canonical; the two excluded records stay out of bot rosters',()=>{
  const {DB,LISTED_TANKS,TankRoles}=catalog(),
    eligible=LISTED_TANKS.filter(t=>t.tier>=6&&t.tier<=10&&(!t.source||['premium','collection'].includes(t.source)));
  assert.equal(TankRoles.of('KV13_PT').code,'4.2');
  assert.equal(DB.KV13_PT.cls,'td');
  assert.equal(LISTED_TANKS.some(t=>t.id==='KV13_PT'),false);
  assert.equal(eligible.some(t=>t.id==='KV13_PT'),false);
  assert.equal(TankRoles.of('TL7OLEN').code,'4.3');
  assert.equal(DB.TL7OLEN.source,'advent');
  assert.equal(eligible.some(t=>t.id==='TL7OLEN'),false);

  assert.equal(TankRoles.of('TAS44').code,'2.3');
  assert.equal(TankRoles.of('TAS44').explicit,true);
  assert.equal(TankRoles.of('TAS').code,'4.4');
  assert.equal(TankRoles.explicit.TAS,undefined,'the separate Rohamlöveg is not the research-tree 44M Tas');
  assert.equal(TankRoles.of('NAT055').code,'4.2','TS-5 is a tank destroyer');
  assert.equal(TankRoles.of('NAT069').code,'3.3','Strv K is a heavy tank');
  assert.equal(TankRoles.of('NAT052').code,'3.4','T95E6 is a heavy tank');
  assert.equal(TankRoles.of('NAT068').code,'4.1','Object Kust alias resolves to the Swedish tank destroyer');
});
