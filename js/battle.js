// ========== БОНУСЫ ==========
function getModBonuses(tankId, mods = GameState.modules[tankId] || []) {
  const b = { hp: 0, dmg: 0, vr: 0, camo: 0, reload: 0, shell_speed: 0, speed: 0, armor: 0 };
  mods.forEach((m) => {
    if (m && CONFIG.MODULES[m]) {
      const mod = CONFIG.MODULES[m];
      b[mod.stat] = (b[mod.stat] || 0) + mod.value;
    }
  });
  return b;
}

function getUpgradeBonuses(tankId, u = GameState.upgrades[tankId] || {}) {
  const gun = CONFIG.UPGRADES.gun[u.gun] || CONFIG.UPGRADES.gun[0];
  const eng = CONFIG.UPGRADES.engine[u.engine] || CONFIG.UPGRADES.engine[0];
  const tur = CONFIG.UPGRADES.turret[u.turret] || CONFIG.UPGRADES.turret[0];
  return {
    dmgMul: gun.dmgMul,
    reloadMul: gun.reloadMul,
    speedMul: eng.speedMul,
    hpMul: tur.hpMul,
    vrMul: tur.vrMul
  };
}

function getAllBonuses(tankId) {
  return {
    mod: getModBonuses(tankId),
    upg: getUpgradeBonuses(tankId)
  };
}

// The notice covers loading and recoverable failures. A cancelled/failed sortie never
// starts simulation, spends a booster or runs the end-of-match reward hooks.
let battleLaunch = null, soloRank = null, resultVisit = 0;
function battleNotice(title, text) {
  document.getElementById('deploy-roster').hidden = true;
  document.getElementById('battle-notice-title').textContent = title;
  document.getElementById('battle-notice-text').textContent = text;
  document.getElementById('battle-notice').hidden = false;
}
// The loading sheet uses the very same deal as the formation, even on a
// platoon guest. Allow a moment to read a cached load, or skip just the sheet.
function showDeploymentRoster(arena, teams, net, signal) {
  const el = id => document.getElementById(id);
  battleNotice(arena.spec.name, `Сектор ${arena.spec.sector} · ${teams[0].length} × ${teams[1].length} · Готовим выезд…`);
  for (const [side, ids] of teams.entries()) {
    const list = el(side ? 'deploy-enemies' : 'deploy-allies');
    list.replaceChildren(...ids.map((id, i) => {
      const vehicle = DB[id], row = document.createElement('li'), label = document.createElement('span');
      const me = !side && i === (net?.me ?? 0), nick = !side && (net?.drivers.get(i)?.nick || (me && Accounts.callsign));
      row.dataset.tankId = id;
      row.classList.toggle('own-seat', me);
      label.textContent = `${CONFIG.TIER_ROMAN[vehicle.tier]} · ${vehicle.n}${nick ? ' · '+nick : ''}${me ? ' · вы' : ''}`;
      row.append(vehicleThumbnail(vehicle), label);
      return row;
    }));
  }
  el('deploy-roster').hidden = false;
  const skip = el('deploy-skip'); skip.hidden = false;
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer); signal.removeEventListener('abort', done);
      skip.removeEventListener('click', done); skip.hidden = true; resolve();
    };
    const timer = setTimeout(done, teams[0].length === 1 ? 1800 : 4000);
    skip.addEventListener('click', done, {once:true}); signal.addEventListener('abort', done, {once:true});
  });
}
function battleFailed(message) {
  backToGarage();
  battleNotice('3D-бой недоступен', message);
}
function startBattle(mode) {
  if (mode==='scav') return launchBattle(7,null,null,true);
  if (mode==='event') return launchBattle(7,null,ArcadeOps.current().mode.id);
  return launchBattle(mode === 15 || mode === 10 ? mode : 7);
}
function startTraining() {
  return launchBattle(1);
}
// Eligibility (also used by the platoon lobby) is not the match-level band roll.
const MATCH_TOP_TIER = Math.max(...Object.values(DB).map(t => t.tier));
function matchBand(ids) {
  const tiers = ids.map(id => DB[id]?.tier);
  const low = Math.min(...tiers), high = Math.max(...tiers);
  return tiers.length && high-low <= 1 ? [Math.max(1,high-1), Math.min(MATCH_TOP_TIER,low+1)] : null;
}
function makeRosters(playerId, size, random = Math.random, seats = [playerId]) {
  const humans = seats.filter(Boolean), legal = matchBand(humans);
  if (!legal) throw Error('Во взводе нужны машины одного или соседних уровней.');
  const tier = DB[playerId].tier;
  let [low, high] = legal;
  // A mixed platoon already fixes the match band. Otherwise draw once for the
  // whole match. At I/X the unavailable neighbour folds into same-tier.
  if (humans.every(id => DB[id].tier === tier)) {
    const roll = random();
    if (roll < .5) low = high = tier;
    else if (roll < .75) high = tier;
    else low = tier;
  }
  const pool = LISTED_TANKS.filter(t => t.tier >= low && t.tier <= high &&
    (!t.source || t.source === 'premium' || t.source === 'collection'));
  const count = (m, key) => m.get(key) || 0;
  const roleKey = id => TankRoles.matchKey(id) || DB[id].cls;
  const bucket = id => `${DB[id].tier}:${roleKey(id)}`;
  const index = length => Math.min(length - 1, Math.floor(random() * length));
  function shuffle(values) {
    for (let i=values.length-1; i>0; i--) {
      const j=Math.min(i,Math.floor(random()*(i+1)));
      [values[i],values[j]]=[values[j],values[i]];
    }
    return values;
  }
  function tierPlan(fixed, target = null) {
    const team = Array.from({length:size}, (_, i) => fixed[i] || null),
      open = team.map((id,i) => id ? -1 : i).filter(i => i >= 0),
      remaining = new Map();
    let choices = [];
    if (target) {
      for (const t of target) remaining.set(t,count(remaining,t)+1);
      for (const id of team.filter(Boolean)) {
        const t=DB[id].tier, n=count(remaining,t);
        if (!n) throw Error('Взвод не помещается в распределение уровней боя.');
        remaining.set(t,n-1);
      }
      for (const [t,n] of remaining) for (let i=0;i<n;i++) choices.push(t);
    } else if (low === high) choices = Array(open.length).fill(low);
    else {
      const fixedLow=team.filter(id=>id && DB[id].tier===low).length,
        fixedHigh=team.filter(id=>id && DB[id].tier===high).length,
        targetLow=Math.max(fixedLow,Math.min(size-fixedHigh,Math.floor(size/2)));
      choices=Array(targetLow-fixedLow).fill(low).concat(Array(size-targetLow-fixedHigh).fill(high));
    }
    if (choices.length !== open.length) throw Error('Не удалось распределить уровни команды.');
    shuffle(choices);
    const tiers=team.map(id=>id ? DB[id].tier : null);
    open.forEach((slot,i)=>tiers[slot]=choices[i]);
    return tiers;
  }
  function deal(fixed, tiers, opposing = null) {
    const team = Array.from({length:size}, (_, i) => fixed[i] || null),
      models = new Map(), nations = new Map(), roles = new Map();
    function seat(id) {
      const t=DB[id];
      models.set(id,count(models,id)+1); nations.set(t.nat,count(nations,t.nat)+1);
      roles.set(bucket(id),count(roles,bucket(id))+1);
    }
    // Keep human seats fixed, including a gap in the middle of a platoon.
    team.filter(Boolean).forEach(seat);
    for (let i=0; i<size; i++) if (!team[i]) {
      const want=tiers[i], candidates=pool.filter(t=>t.tier===want);
      if (!candidates.length) throw Error(`Нет доступной техники ${want} уровня для ростера.`);
      let options=candidates;
      if (opposing) {
        // Match the most under-represented class/role. Relax it only at the
        // last slots if nation coverage would otherwise become impossible.
        const byRole=new Map();
        for (const t of candidates) byRole.set(bucket(t.id),count(byRole,bucket(t.id))+1);
        const deficit=key=>count(opposing.roles,key)-count(roles,key);
        let bestDeficit=-Infinity;
        for (const key of byRole.keys()) bestDeficit=Math.max(bestDeficit,deficit(key));
        const unrepresented=candidates.filter(t=>!nations.has(t.nat));
        let rolePool=candidates.filter(t=>deficit(bucket(t.id))===bestDeficit);
        if (unrepresented.length) {
          const freshDeficit=Math.max(...unrepresented.map(t=>deficit(bucket(t.id)))),
            nationsNeeded=Math.min(size,PLAYABLE_NATIONS.length),
            mustAddNation=nations.size<nationsNeeded && size-i<=nationsNeeded-nations.size;
          if (freshDeficit===bestDeficit || mustAddNation) {
            rolePool=unrepresented.filter(t=>deficit(bucket(t.id))===freshDeficit);
          }
        }
        const byChoice=new Map();
        for (const t of rolePool) byChoice.set(bucket(t.id),count(byChoice,bucket(t.id))+1);
        const wanted=[...byChoice.keys()];
        const desired=wanted.length===1 ? wanted[0] : (()=>{
          let draw=random()*wanted.reduce((n,key)=>n+count(byChoice,key),0);
          for (const key of wanted) {draw-=count(byChoice,key);if(draw<0)return key;}
          return wanted.at(-1);
        })();
        options=rolePool.filter(t=>bucket(t.id)===desired);
        // Prefer a different model on the other side whenever the same role
        // has a reserve. Reuse remains possible, so identical matchups aren't banned.
        const unused=options.filter(t=>!models.has(t.id));
        const fresh=unused.filter(t=>!opposing.teamIds.has(t.id));
        if (fresh.length && random()<.8) options=fresh;
        else if (unused.length) options=unused;
      }
      let best=Infinity, choices=[];
      for (const t of options) {
        const score=(size+1)*count(models,t.id)+count(nations,t.nat);
        if (score<best) {best=score;choices=[];}
        if (score===best) choices.push(t.id);
      }
      const id=choices[index(choices.length)];
      team[i]=id;seat(id);
    }
    return team;
  }
  const alliesTiers=tierPlan(seats), allies=deal(seats,alliesTiers),
    alliedRoles=new Map();
  for (const id of allies) alliedRoles.set(bucket(id),count(alliedRoles,bucket(id))+1);
  const opposing={roles:alliedRoles,teamIds:new Set(allies)},
    enemiesTiers=tierPlan([],alliesTiers), enemies=deal([],enemiesTiers,opposing);
  if (enemies.every(id=>allies.includes(id))) {
    for (const t of pool) if (!allies.includes(t.id)) {
      let i=enemies.findIndex(id=>DB[id].tier===t.tier && bucket(id)===bucket(t.id));
      if (i<0) i=enemies.findIndex(id=>DB[id].tier===t.tier);
      if (i>=0) {enemies[i]=t.id;break;}
    }
  }
  return [allies,enemies];
}
async function launchBattle(teamSize, net = null, eventId = null, scav = false) {
  if (GameState.gameActive || battleLaunch || !GameState.owned.includes(GameState.selected)) return false;
  if(eventId && (net || teamSize!==7 || eventId!==ArcadeOps.current().mode.id))return false;
  AudioSystem.stopPreview();AudioSystem.unlock(); // before awaiting local meshes (mobile gesture gate)
  const ticket = (battleLaunch = new AbortController());
  GarageViewer.suspend();
  battleNotice('Выезд на позицию', 'Готовим модели и местность…');
  try {
    BattleView.open(() =>
      battleFailed('Графический контекст потерян. Вернитесь в ангар и запустите бой снова.')
    );
    const g = GameState,
      training = teamSize === 1;
    const map = net ? net.room.map : scav ? 'scavengers' : BattleMaps.randomId();
    const arena = BattleMaps.create(map),
      navigation = new BattleNavigation(arena);
    // «Мусорщики»: на выезд всегда стартовый корпус Gendron, даже если его нет в ангаре.
    const playerId = scav ? Scavengers.STARTER_HULL : net ? net.drivers.get(net.me).tank : g.selected;
    if (!scav && !g.owned.includes(playerId)) throw Error('Машина больше не в ангаре.');
    if (scav && !ScavengersRun.canLaunch(playerId)) throw Error('В Мусорном квартале доступна только стартовая техника.');
    const teams = net ? net.teams : training ? [[playerId], [document.getElementById('enemy-select').value]] : makeRosters(playerId, teamSize);
    const briefing = showDeploymentRoster(arena, teams, net, ticket.signal);
    const formation = battleFormation(arena, navigation, teams, net?.drivers);
    // Load only unique meshes, four at a time even with two different 15-vehicle teams.
    const assets = new Map(),
      ids = [...new Set(formation.map((slot) => modelKey(slot.id)))];
    for (let i = 0; i < ids.length; i += 4) {
      if (ticket.signal.aborted) return false;
      await Promise.all(
        ids.slice(i, i + 4).map(async (id) => assets.set(id, await BattleModels.load(id, ticket.signal)))
      );
    }
    await briefing;
    if (ticket.signal.aborted) return false;
    g.training = training;
    g.battleDmg = g.battleKills = g.battleKillXP = 0;
    g.bullets = [];
    g.tracks = [];
    g.particles = [];
    g.casings = [];
    g.consumables = Array(6).fill(false);
    g.adrenalineActive = g.fuelBoostActive = g.paiokActive = false;
    g.shakeTimer = 0;
    BattleClock.reset();
    CombatMechanics.smokeClouds = [];
    CombatMechanics.artilleryStrikes = [];
    g.arena = arena;
    g.navigation = navigation;
    g.walls = arena.walls;
    g.terrainZones = arena.zones;
    WeatherEngine.initWeatherForBattle(arena, net?.random);
    g.platoon = net;
    g.units = formation.map((slot, index) => {
      const driver = net?.drivers.get(index);
      const mine = index === (net?.me ?? 0);
      const u = new Tank(
        slot.id,
        slot.x,
        slot.y,
        mine ? 'player' : slot.team === 'player' ? 'ally' : slot.team,
        driver ? {mod:getModBonuses(slot.id,driver.mods), upg:getUpgradeBonuses(slot.id,driver.upgrades)} : mine ? getAllBonuses(slot.id) : null
      );
      u.angle = u.tAngle = u.lookYaw = slot.angle;
      u.formationSlot = slot;
      u.modelAsset = assets.get(modelKey(slot.id));
      TrackDrive.place(u);
      u.practiceTarget = !!slot.practice;
      u.visible = slot.team !== 'enemy' || training;
      if (driver) { u.driverSeat = index; u.callsign = driver.nick; u.fieldKit = {}; }
      else if (mine) u.callsign = Accounts.callsign;
      else if (!u.practiceTarget) BotAI.attach(u, slot, navigation);
      return u;
    });
    g.player = g.units[net?.me ?? 0];
    g.operation = eventId ? new ArcadeOps.Match(eventId,g.units,g.player) : null;
    g.scav = scav ? ScavengersRun.start(arena, g.player) : null;
    navigation.recon?.sample(g.units, 0);
    updateScale();
    const drum = g.player.usesMagazine;
    document.body.classList.toggle('drum-equipped', drum);
    document.body.classList.toggle('spg-equipped', g.player.isSPG);
    document.getElementById('scope-btn').textContent = g.player.isSPG ? 'Арт-прицел' : 'Прицел';
    ShellUI.start(g.player);
    document.getElementById('ui').style.display = 'none';
    BattleView.build();
    document.querySelectorAll('.cons-btn').forEach((b) => {
      b.classList.remove('used');
      b.classList.add('ready');
    });
    document.querySelectorAll('.m-cons').forEach((b) => b.classList.remove('used'));
    document.getElementById('hud').style.display = 'block';
    document.getElementById('result-screen').classList.remove('show');
    document.getElementById('mobile-controls').classList.toggle('show', g.controlMode === 'mobile');
    document.getElementById('combat-sector').textContent =
      `СЕКТОР ${arena.spec.sector}  /  ${net ? 'ВЗВОД · 7 × 7' : training ? 'ТРЕНИРОВКА' : teamSize + ' × ' + teamSize}`;
    document.getElementById('combat-map').textContent = arena.spec.name;
    document.getElementById('combat-tank').textContent = DB[playerId].n;
    const nameplate = document.getElementById('combat-callsign');
    nameplate.hidden = !g.player.callsign; nameplate.textContent = g.player.callsign || '';
    if (g.operation) document.getElementById('combat-sector').textContent = g.operation.mode.name + ' · 7 × 7';
    if (!net && !training && !g.operation && Accounts.active) {
      const rank = await Accounts.startRanked(map,teams);
      if (ticket.signal.aborted) { rank?.cancel(); return false; }
      soloRank = rank;
    }
    if (net) battleNotice('Сбор взвода', 'Местность готова. Ждём загрузки остальных участников…');
    else beginSortie();
    return true;
  } catch (error) {
    if (!ticket.signal.aborted) battleFailed(error.message || 'Не удалось открыть поле боя.');
    return false;
  } finally {
    if (battleLaunch === ticket) battleLaunch = null;
  }
}

// For a platoon, all drivers must have loaded their assets AND joined their private
// channels. Waiting at the barrier (or a failed partner load) never spends a rental.
function beginSortie() {
  const g = GameState, playerId = g.player.id;
  document.getElementById('battle-notice').hidden = true;
  g.gameActive = true;
  updateScoreboard();
  updateHUD();
  startPerfMonitor();
  BattleInput.begin();
  startBattleLoop();
  // Count a successfully launched match, not a click, failed load, result or exit.
  // Persist now so closing the tab cannot refund it. The fourth match plays normally.
  if (HangarSlots.useRentalBattle(playerId)) {
    g.player.rented = true;
    saveProgress();
  }
}

// Both practice modes use training=true. Skip the entire payout, before spending
// a booster, applying kill XP or ornaments, or drawing a container.
function settleBattleRewards(g, won) {
  // Тренировка и «Мусорщики» не платят обычные награды: лут идёт через ведомость вывоза.
  if (g.training || g.scav) return null;
  let silver = Math.floor(g.battleDmg * 0.5 + g.battleKills * 200);
  let xpReward = Math.floor(g.battleKills * 500 + (won ? 300 : 100));
  let xpMul = 1,
    goldMul = 1,
    silverMul = 1;

  if (g.boosters.xp > 0) {
    xpMul = CONFIG.BOOSTERS.xp.multiplier;
    g.boosters.xp--;
  }
  if (g.boosters.gold > 0) {
    goldMul = CONFIG.BOOSTERS.gold.multiplier;
    g.boosters.gold--;
  }
  if (g.boosters.silver > 0) {
    silverMul = CONFIG.BOOSTERS.silver.multiplier;
    g.boosters.silver--;
  }

  silver = Math.floor(silver * silverMul);
  // The per-kill tier award isn't multiplied by the consumable XP booster. It is
  // battle XP, though: settle it once, with the tree bonus, for solo and platoon alike.
  xpReward = Math.floor(xpReward * xpMul) + g.battleKillXP;
  let goldReward = Math.floor((won ? 100 : 10) * goldMul);
  const tree = TreeEvent.settle(g, { silver, xp:xpReward, gold:goldReward });
  const nationalBox = nationalVictoryBox(g, won);
  silver += tree.extra.silver; xpReward += tree.extra.xp; goldReward += tree.extra.gold;

  g.SILVER += silver;
  g.XP += xpReward;
  g.GOLD += goldReward;
  return { silver, xpReward, goldReward, xpMul, silverMul, goldMul, tree, nationalBox };
}

// ========== КОНЕЦ БОЯ ==========
function endBattle(won) {
  if (!GameState.gameActive) return;
  GameState.gameActive = false;
  BattleInput.end();
  if (tutorialPollHandle !== null) closeTutorial();
  stopPerfMonitor();
  document.getElementById('mobile-controls').classList.remove('show');
  GameState.totalBattles = (GameState.totalBattles || 0) + 1;

  const rewards = settleBattleRewards(GameState, won);

  const rank=soloRank; soloRank=null;
  const note=document.getElementById('result-ranked'), visit=++resultVisit;
  note.hidden=true;
  if (won && !GameState.training && !Accounts.active) GameState.lifetimeWins++; // offline guest only
  if (won && !GameState.training && !GameState.operation && Accounts.active && !GameState.platoon) {
    note.hidden=false;
    note.textContent=rank ? 'Проверяем победу для рейтинга…' : 'Бой без рейтинга: сервер не подтвердил выезд. Награды сохранены.';
    rank?.finish(GameState.player,GameState.units).then(status=>{
      if(visit!==resultVisit) return;
      note.textContent=status==='credited' ? 'Победа засчитана в рейтинг.' : status==='pending' ?
        'Нет подтверждения. Повторим при подключении или открытии топов.' : 'Сервер не подтвердил рейтинговую победу.';
    });
  } else rank?.cancel();
  GameState.lifetimeKills += GameState.battleKills;
  saveProgress();

  document.getElementById('result-screen').classList.add('show');
  document.getElementById('result-title').innerText = GameState.training ? 'ИТОГ ТРЕНИРОВКИ' : won ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ';
  document.getElementById('result-title').style.color = won ? '#2ecc71' : '#e74c3c';

  const lines = [`Урон: ${Math.floor(GameState.battleDmg)}`, `Фрагов: ${GameState.battleKills}`];
  if (GameState.scav) {
    const s = ScavengersRun.summary();
    lines.unshift(s.outcome === 'extracted' ? `Мусорщики · вывезено ${s.count}` : `Мусорщики · сгорело ${s.count}`);
  }
  if(GameState.operation){const op=GameState.operation;lines.unshift(op.mode.name+(op.mode.id==='boss'?` · ${op.score.join(' : ')}`:''));}
  const resultNote = document.getElementById('result-tree');
  if (rewards) {
    const { silver, xpReward, goldReward, xpMul, silverMul, goldMul, tree, nationalBox } = rewards;
    lines.push(`Серебро: +${silver}₽`, `Опыт: +${xpReward} XP`, `Золото: +${goldReward} G`);
    if (xpMul > 1) lines.push(`<span style="color:#3498db">⭐ Бустер XP x${xpMul}</span>`);
    if (silverMul > 1) lines.push(`<span style="color:#bdc3c7">💰 Бустер ₽ x${silverMul}</span>`);
    if (goldMul > 1) lines.push(`<span style="color:#f1c40f">🪙 Бустер G x${goldMul}</span>`);
    const {silver:s, xp:x, gold:g} = tree.extra;
    resultNote.textContent = [
      (s || x || g) ? `В награду вошёл бонус ёлки: +${s} ₽, +${x} XP, +${g} G.` : '',
      nationalBox ? `За победу получен «${CONTAINERS[nationalBox].name}». Откройте его в инвентаре.` : '',
      tree.dropped ? 'Получен ёлочный ларец! Откройте его в ангаре → «Ёлка».' : `Ёлочный ларец не выпал (шанс ${tree.chance}%).`
    ].filter(Boolean).join(' ');
  } else {
    resultNote.textContent = 'Тренировка и обучение — без наград: золото, серебро, опыт и контейнеры не выдаются. Победы не засчитываются, бустеры не расходуются.';
  }
  if (GameState.player?.rented) {
    const term = HangarSlots.rentalTerm(GameState.player.id);
    lines.push(term ? `Остаток аренды: ${term}.` : `Аренда ${DB[GameState.player.id].n} завершена.`);
  }
  document.getElementById('result-stats').innerHTML = lines.join('<br>');
  updateInvCount(); updateBoosterUI();
}

function backToGarage() {
  ++resultVisit; soloRank?.cancel(); soloRank=null;
  if (typeof Platoons !== 'undefined') Platoons.detach();
  GameState.platoon = null; GameState.operation=null;
  document.getElementById('event-hud').hidden=true;
  document.body.classList.remove('drum-equipped', 'spg-equipped');
  if (battleLaunch) {
    battleLaunch.abort();
    battleLaunch = null;
  }
  GameState.gameActive = false;
  stopBattleLoop();
  BattleInput.end();
  if (tutorialPollHandle !== null) closeTutorial();
  stopPerfMonitor();
  BattleView.dispose();
  GameState.aim = { x: 0, y: 0, h: 0 };
  if (GameState.player?.calibration) GameState.curShell = 0; // KPz slots are a different loadout
  GameState.player = null;
  GameState.units = [];
  GameState.arena = GameState.navigation = null;
  GameState.walls = [];
  GameState.terrainZones = [];
  WeatherEngine.waterBodies = [];
  WeatherEngine.ground = null;
  MapChart.reset();
  GameState.bullets = [];
  GameState.particles = [];
  GameState.tracks = [];
  CombatMechanics.smokeClouds = [];
  CombatMechanics.artilleryStrikes = [];
  document.getElementById('hud').classList.remove('photo-mode');
  document.getElementById('battle-notice').hidden = true;
  document.body.classList.remove('mobile-mode');
  document.getElementById('result-screen').classList.remove('show');
  document.getElementById('ui').style.display = '';
  Hangar16.refresh();
  document.getElementById('hud').style.display = 'none';
  document.getElementById('mobile-controls').classList.remove('show');

  updateResources();
  if (typeof updateBoosterUI === 'function') updateBoosterUI();
  renderTree();
  renderCarousel();
  WinterSeason.refresh(true);
}

function leaveBattle() {
  if (GameState.gameActive && confirm(GameState.platoon ? 'Покинуть взвод? Общий бой завершится для всех без награды.' : 'Выйти в ангар без награды за бой?')) backToGarage();
}

// ========== ЭФФЕКТЫ ==========
function spawnParticles(x, y, color, count, speed, life, h = surfaceHeight(x, y) + 4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2,
      s = Math.random() * speed;
    GameState.particles.push({
      x,
      y,
      h,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life,
      ml: life,
      color,
      sz: 2 + Math.random() * 3
    });
  }
}

function boom(x, y) {
  spawnParticles(x, y, '#ff6600', 25, 5, 40);
  spawnParticles(x, y, '#ffcc00', 15, 3, 30);
  spawnParticles(x, y, '#ff0000', 10, 4, 35);
  spawnParticles(x, y, '#333', 8, 2, 50);
}

function sparks(x, y, h) {
  spawnParticles(x, y, '#ffcc00', 6, 4, 15, h);
  spawnParticles(x, y, '#fff', 3, 3, 10, h);
}

function smoke(x, y) {
  GameState.particles.push({
    x: x + (Math.random() - 0.5) * 5,
    y: y + (Math.random() - 0.5) * 5,
    vx: (Math.random() - 0.5) * 0.5,
    vy: (Math.random() - 0.5) * 0.5 - 0.3,
    life: 30,
    ml: 30,
    color: '#555',
    sz: 4 + Math.random() * 4
  });
}

console.log('✅ battle.js загружен');
