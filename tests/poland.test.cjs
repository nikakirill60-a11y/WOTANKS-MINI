// Polish research tree: stats copied from the four supplied sheets (docs/polish-tanks-stats.md).
// Each row: name, HP, damage per shot, reload s, penetration, hull, turret (null = none), speed, mesh file.
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const root=path.join(__dirname,'..');
const ROWS={
  'PL-001':['4TP',115,15,3.6,36,13,13,48,'polish-001'],'PL-002':['7TP',180,45,2.3,52,17,15,37,'polish-002'],
  'PL-003':['10TP',260,50,2.4,62,20,20,56,'polish-003'],'PL-004':['14TP',380,65,2.6,80,50,50,50,'polish-004'],
  'PL-005':['25TP KSUST II',580,135,4.2,125,50,70,52,'polish-005'],'PL-006':['40TP Habicha',960,240,7.4,152,90,120,35,'polish-006'],
  'PL-007':['45TP Habicha',1350,320,9.2,192,110,180,35,'polish-007'],'PL-008':['53TP Markowskiego',1600,420,11.4,218,120,230,40,'polish-008'],
  'PL-009':['50TP Tyszkiewicza',2000,560,14.2,250,140,260,35,'polish-009'],'PL-010':['60TP Lewandowskiego',2600,750,17.5,250,160,280,35,'polish-010'],
  'PL-011':['DS PZInż',560,125,3.7,125,55,60,50,'polish-011'],'PL-012':['B.U.G.I.',800,280,8.2,155,70,90,50,'polish-012'],
  'PL-013':['CS-44',1120,300,8.0,185,90,140,48,'polish-013'],'PL-014':['CS-53',1380,300,7.2,212,95,170,50,'polish-014'],
  'PL-015':['CS-59',1680,390,8.6,252,110,200,50,'polish-015'],'PL-016':['CS-63',2000,390,7.2,258,110,240,70,'polish-016'],
  'PL-017':['SDP 40 Zadymka',480,135,3.6,145,70,null,45,'polish-017'],'PL-018':['SDP 44 Burza',700,260,6.8,180,100,null,45,'polish-018'],
  'PL-019':['SDP 57 Gowika',950,360,8.8,215,130,null,42,'polish-019'],'PL-020':['SDP 58 Kilana',1350,650,13.8,250,180,null,40,'polish-020'],
  'PL-021':['SDP 60 Gonkiewicza',1750,750,14.2,275,220,null,40,'polish-021'],'PL-022':['NC 70 Błyskawica',2100,800,13.8,290,260,null,40,'polish-022'],
  'PL-023':['Wz.40',470,130,3.5,148,65,null,48,'polish-017'],'PL-024':['Wz.44',680,240,6.2,188,95,null,48,'polish-018'],
  'PL-025':['Wz.57D',920,320,7.6,225,120,null,48,'polish-019'],'PL-026':['Wz.58T',1300,440,9.2,260,170,null,52,'polish-020'],
  'PL-027':['Wz.60 Niedźwiedź',1700,500,9.4,285,210,null,54,'polish-021'],'PL-028':['Wz.70 Żubr',2000,580,9.8,305,250,null,56,'polish-022'],
};
const ctx=vm.createContext({});
for(const file of ['models/catalog.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
const {BRANCHES,DB,LISTED_TANKS}=vm.runInContext('({BRANCHES,DB,LISTED_TANKS})',ctx);
const tree=BRANCHES.poland;

test('Poland is a playable nation with four routes sharing the 4TP–14TP root',()=>{
  assert.equal(tree.number,'09');
  assert.equal(tree.routes.length,4);
  assert.equal(tree.tanks.length,28);
  assert.equal(new Set(tree.tanks.map(t=>t.id)).size,28);
  const ids=route=>JSON.parse(JSON.stringify(route.map(t=>t.id)));
  const root=ids(tree.routes[0].slice(0,4));
  assert.deepEqual(root,['PL-001','PL-002','PL-003','PL-004']);
  for(const route of tree.routes){assert.deepEqual(ids(route.slice(0,4)),root);assert.equal(route.length,10);}
  assert.equal(LISTED_TANKS.filter(t=>t.nat==='poland').length,28);
});

test('every supplied row matches the catalogue entry (name, HP, damage, reload, pen, armour, speed, tier)',()=>{
  for(const [id,[name,hp,dmg,reload,pen,hull,turret,speed,model]] of Object.entries(ROWS)){
    const t=DB[id]; assert.ok(t,id+' missing');
    assert.equal(t.n,name,id);
    assert.equal(t.hp,hp,id+' hp');
    assert.equal(t.alpha/(t.mag||1),dmg,id+' damage');
    assert.equal(t.reload,reload*1000,id+' reload');
    assert.equal(t.pen,pen,id+' pen');
    assert.equal(t.armor,hull,id+' hull');
    assert.equal(t.turretArmor,turret,id+' turret');
    assert.equal(t.speed,speed,id+' speed');
    assert.equal(t.file,model+'.mesh.js',id+' mesh');
    assert.equal(t.thumbnail,model+'.webp',id+' thumbnail');
    assert.equal(t.nat,'poland',id);
  }
});

test('4TP fires five 15 mm rounds per load; the remaining lines are single-shot',()=>{
  assert.equal(DB['PL-001'].mag,5); assert.equal(DB['PL-001'].alpha,75);
  for(const id of Object.keys(ROWS).slice(1)) assert.equal(DB[id].mag,undefined,id);
});

test('every Polish mesh and thumbnail exists on disk',()=>{
  for(const id of Object.keys(ROWS)){
    const t=DB[id];
    assert.ok(fs.existsSync(path.join(root,'models',t.file)),t.file);
    assert.ok(fs.existsSync(path.join(root,'models',t.thumbnail)),t.thumbnail);
  }
});
