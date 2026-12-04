const test = require('node:test'),
  assert = require('node:assert/strict');
const {garage, url, epoch} = require('./preview-harness.cjs');
const period = 72 * 3600000;
const click = (p, s) => p.locator(s).click(),
  close = (p, id) => click(p, `#${id} .desk-close`);
// The roster closes on its own after 1.8–4 s. On a busy software renderer it
// can be gone by the click's next animation frame; the actual sortie is mandatory below.
const skipBriefing = (p) => p.locator('#deploy-skip').evaluate((b) => {
  if (b.getClientRects().length) b.click();
});
async function deploy(p, choice, type) {
  await click(p, '#select-mode');
  await click(p, `[data-mode="${choice}"]`);
  await click(p, '#accept-mode');
  await click(p, '#launch-selected');
  await click(p, `#control-modal [onclick="selectControl('${type}')"]`);
  await skipBriefing(p);
  await p.waitForFunction(
    () =>
      GameState.gameActive ||
      (!document.getElementById('battle-notice').hidden &&
        document.getElementById('battle-notice-title').textContent === '3D-бой недоступен')
  );
  assert.equal(
    await p.evaluate(() => GameState.gameActive),
    true,
    await p.locator('#battle-notice-text').innerText()
  );
}
for (const mobile of [false, true])
  test(
    (mobile ? 'touch' : 'desktop') +
      ': original live winter bay, rail and deck; orbit, switch UK tank and browse its routes',
    async (t) => {
      const p = await garage(t, { mobile, webgl: true });
      const state = await p.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        let canvas = box('depot-canvas'),
          deck = box('tank-carousel-container');
        const cy = canvas.y + canvas.height * 0.48,
          cx = canvas.x + canvas.width * 0.5;
        return {
          room: DepotView.stats().room,
          height: canvas.height,
          mid: document.elementFromPoint(cx, cy).id,
          bottom: deck.bottom,
          screen: innerHeight,
          rails: [...document.querySelectorAll('.rail-key')].map((b) => b.innerText),
          button: box('launch-selected').right <= box('select-mode').left,
          coords: [cx, cy],
          camera: DepotView.stats().camera,
          catalog: [
            LISTED_TANKS.length,
            Object.keys(DB).length,
            BRANCHES.uk.routes.length,
            PLAYABLE_NATIONS.length
          ]
        };
      });
      assert.match(state.room, /Полярная ночь/);
      assert.ok(state.height > 240);
      assert.equal(state.mid, 'depot-canvas');
      assert.ok(state.bottom <= state.screen);
      assert.ok(state.button);
      assert.deepEqual(state.rails, ['Профиль', 'Магазин', 'Инвентарь', 'Топы', 'Коды', 'Ещё', 'Настройки']);
      assert.deepEqual(state.catalog, [560, 561, 10, 9]);
      const [x, y] = state.coords;
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + 55, y + 20, { steps: 5 });
      await p.mouse.up();
      assert.notDeepEqual(await p.evaluate(() => DepotView.stats().camera), state.camera);
      await click(p, '[data-tank-id="GB-016"].tank-slot .slot-select');
      await p.waitForFunction(() => DepotView.stats()?.id === 'GB-016');
      assert.equal(await p.locator('#bay-name').textContent(), 'Cromwell');
      assert.equal(await p.locator('.tank-slot[data-tank-id="GB-016"] .slot-cls').innerText(), 'СТ · 2.1');
      assert.match(await p.locator('#bay-meta').innerText(), /Роль 2\.1 · Универсальный · типовой вариант/);
      await click(p, '#bay-research-tab');
      assert.ok(await p.locator('#bay-research').isVisible());
      assert.equal(await p.locator('#nat-buttons [aria-pressed=true]').getAttribute('data-nation'), 'uk');
      await click(p, '#bay-inspect-tab');
      await p.waitForFunction(() => DepotView.stats()?.id === 'GB-016');
      await click(p, '#spec-open');
      assert.match(await p.locator('#dispatch-name').innerText(), /Cromwell/);
      await close(p, 'spec-desk');
    }
  );
test('one store, two purchasable catalogues, inventory; paid stores persist, public standings are read-only', async (t) => {
  const p = await garage(t);
  await p.getByRole('button', { name: 'Магазин', exact: true }).click();
  await p.locator('#container-grid .c-card').last().waitFor();
  assert.equal(await p.locator('#container-grid .c-card').count(), 5);
  await click(p, '#container-grid [onclick="buyContainer(\'golden\')"]');
  await click(p, '[data-supply=tanks]');
  assert.equal(await p.locator('#premium-cards .offer-card').count(), 3);
  const buy = p.locator('#premium-cards button:enabled').first(),
    id = await buy.locator('..').getAttribute('data-id');
  await buy.click();
  assert.ok(await p.evaluate((id) => GameState.owned.includes(id), id));
  await click(p, '[data-supply=inventory]');
  assert.match(await p.locator('#inventory-grid').innerText(), /Золот/);
  await p.evaluate(() => hideContainerShop());
  await click(p, '[data-desk="stock-desk"]');
  await p.locator('#stock-quantity').selectOption('5');
  await click(p, '[data-buy-item=ap]');
  await click(p, '[data-stock-tab=kits]');
  await click(p, '[data-buy-item=smoke]');
  await close(p, 'stock-desk');
  const before = await p.evaluate(() => [
    GameState.SILVER,
    GameState.fieldStores.ap,
    GameState.fieldStores.smoke,
    GameState.inventory.golden,
    GameState.owned
  ]);
  assert.deepEqual(before.slice(0, 4), [44600, 35, 1, 1]);
  await p.reload();
  await p.locator('.tank-slot.selected').waitFor();
  assert.deepEqual(
    await p.evaluate(() => [
      GameState.SILVER,
      GameState.fieldStores.ap,
      GameState.fieldStores.smoke,
      GameState.inventory.golden,
      GameState.owned
    ]),
    before
  );
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.ct_progress_v1)), {
    GOLD: 111,
    owned: ['MS1']
  });
  await click(p, '#leaderboard-open');
  await p.getByText('Пока нет зарегистрированных игроков.').waitFor();
});
test('practice and tutorial: emitted rounds and one-use kits debit stock only; no rewards, crates, wins or booster use', async (t) => {
  const p = await garage(t, { webgl: true });
  await p.evaluate(() => {
    GameState.boosters = { xp: 2, silver: 2, gold: 2 };
    GameState.tree2026.bauble = 1;
    GameState.treeSlots2026[0] = 'bauble';
  });
  await deploy(p, 'train', 'pc');
  const result = await p.evaluate(() => {
    const g = GameState;
    stopBattleLoop();
    const p = g.player,
      old = g.fieldStores.ap,
      before = [g.SILVER, g.XP, g.GOLD, g.lifetimeWins];
    const a = p.fire(0),
      b = p.fire(0);
    useCons(0);
    useCons(0);
    g.fieldStores.smoke = 1;
    CombatMechanics.deploySmokeScreen(p);
    CombatMechanics.deploySmokeScreen(p);
    const s = [
      a,
      b,
      old - g.fieldStores.ap,
      g.bullets.length,
      g.fieldStores.repair,
      g.fieldStores.smoke,
      CombatMechanics.smokeClouds.length
    ];
    g.fieldStores.he = 0;
    p.isReloading = false;
    p.nextShot = 0;
    const dry = p.fire(1);
    g.battleKills = 2;
    g.battleDmg = 500;
    g.battleKillXP = 2500;
    endBattle(true);
    endBattle(true);
    return {
      s,
      dry,
      before,
      after: [g.SILVER, g.XP, g.GOLD, g.lifetimeWins],
      boost: g.boosters,
      boxes: g.inventory
    };
  });
  assert.deepEqual(result.s, [true, false, 1, 1, 0, 0, 1]);
  assert.equal(result.dry, false);
  assert.deepEqual(result.after, result.before);
  assert.deepEqual(result.boxes, {});
  assert.deepEqual(result.boost, { xp: 2, silver: 2, gold: 2 });
  await click(p, '#result-screen button');
  await click(p, '#select-mode');
  await click(p, '#lesson-open');
  await click(p, '#tutorial-start');
  await skipBriefing(p);
  await p.waitForFunction(() => document.body.classList.contains('in-tutorial'));
  assert.deepEqual(
    await p.evaluate(() => {
      const g = GameState;
      g.battleKillXP = 9000;
      endBattle(false);
      return [g.SILVER, g.XP, g.GOLD, g.lifetimeWins, g.boosters, g.inventory];
    }),
    [...result.before, { xp: 2, silver: 2, gold: 2 }, {}]
  );
});
test('all six calendar windows launch a real 7×7: mobile HUD, bots, authority death and respawn, return to ordinary battles', async (t) => {
  const p = await garage(t, { mobile: true, webgl: true, offlineClock: true });
  const ids = ['boss', 'gravity', 'uprising', 'hybrid', 'mad', 'burn'];
  for (const [i, id] of ids.entries()) {
    await p.clock.setFixedTime(new Date(epoch + i * period + 1000));
    await deploy(p, 'event', 'mobile');
    if (i === 0) {
      const n = await p.evaluate(() => GameState.fieldStores.ap);
      await p.locator('#fire-btn').tap();
      assert.equal(await p.evaluate(() => GameState.fieldStores.ap), n - 1);
    }
    const result = await p.evaluate(() => {
      const g = GameState,
        op = g.operation,
        me = g.player;
      stopBattleLoop();
      const before = me.op.lives;
      const bots = g.units.filter((u) => u.bot).length;
      // Exercise the fixed 60Hz simulation and the same wreck/restore path used by combat, fire and water.
      for (let i = 0; i < 16; i++) update();
      me.hp = 0;
      finishUnit(me, op.units.at(-1));
      update();
      updateHUD();
      BattleView.draw();
      const offers = me.op.choices?.length || 0;
      let bought = false;
      if (offers) {
        const b = [...document.querySelectorAll('#op-actions button:not([hidden]):enabled')].at(0);
        b?.click();
        bought = !!me.op.active;
      }
      op.tick(9);
      update();
      updateHUD();
      BattleView.draw();
      return {
        id: op.mode.id,
        units: g.units.length,
        bots,
        active: g.gameActive,
        reborn: !me.dead,
        should: before > 1,
        offers,
        bought,
        hud: !document.getElementById('event-hud').hidden
      };
    });
    assert.equal(result.id, id);
    assert.equal(result.units, 14);
    assert.equal(result.bots, 13);
    assert.ok(result.active && result.hud);
    assert.equal(result.reborn, result.should);
    if (['uprising', 'hybrid'].includes(id)) {
      assert.equal(result.offers, 2);
      assert.ok(result.bought);
    }
    const finished = await p.evaluate(() => {
      const g = GameState,
        win = g.lifetimeWins,
        battles = g.totalBattles,
        op = g.operation;
      for (let n = 0; n < 32 && g.gameActive; n++) {
        for (const u of g.units.filter((u) => u.team === 'enemy' && !u.dead)) {
          u.hp = 0;
          finishUnit(u, g.player);
        }
        update();
        if (g.gameActive) op.tick(9);
      }
      const paid = g.GOLD;
      endBattle(true);
      return [
        g.gameActive,
        g.lifetimeWins - win,
        g.totalBattles - battles,
        g.GOLD - paid,
        document.getElementById('result-screen').classList.contains('show')
      ];
    });
    assert.deepEqual(finished, [false, 1, 1, 0, true]);
    await click(p, '#result-screen button');
  }
  await deploy(p, '7', 'pc');
  assert.deepEqual(
    await p.evaluate(() => [
      !!GameState.operation,
      GameState.units.length,
      GameState.training,
      document.getElementById('event-hud').hidden
    ]),
    [false, 14, false, true]
  );
});
test('salvo, clip, SPG and calibrated shell account for the actual projectiles (bots never consume guest supplies)', async (t) => {
  const p = await garage(t, { webgl: true });
  await deploy(p, 'train', 'pc');
  const out = await p.evaluate(async () => {
    stopBattleLoop();
    const g = GameState,
      orig = g.player;
    g.fieldStores = { ...FieldStores.empty(), ap: 10, he: 10, fast: 10, heat: 10 };
    async function gun(id, team = 'player') {
      const u = new Tank(id, orig.x, orig.y, team);
      u.modelAsset = await BattleModels.load(id, new AbortController().signal);
      TrackDrive.place(u);
      return u;
    }
    const salvo = Object.values(DB).find((t) => t.salvo === 2);
    let u = (g.player = await gun(salvo.id));
    const pair = u.fire(0);
    u.isReloading = false;
    u.nextShot = 0;
    g.fieldStores.ap = 1;
    const failed = u.fire(0),
      left = g.fieldStores.ap;
    u = g.player = await gun('T46');
    g.fieldStores.ap = 3;
    u.fire(2);
    const magazine = [g.fieldStores.ap, g.fieldStores.fast, u.curMag];
    u = g.player = await gun('B25-018');
    u.fire(0);
    const he = g.fieldStores.he;
    u = g.player = await gun('KPZ-67');
    u.toggleCalibration();
    const blocked = u.fire(1);
    u.updateCalibration(BattleClock.now() + 1100);
    u.fire(1);
    const bot = await gun('MS1', 'enemy');
    bot.fire(0);
    g.player = orig;
    return {
      pair,
      failed,
      left,
      magazine,
      he,
      blocked,
      heat: g.fieldStores.heat,
      ap: g.fieldStores.ap,
      emitted: g.bullets.length
    };
  });
  assert.deepEqual(out, {
    pair: true,
    failed: false,
    left: 1,
    magazine: [2, 10, 5],
    he: 9,
    blocked: false,
    heat: 9,
    ap: 2,
    emitted: 6
  });
});
test('calendar crosses a UTC boundary without reloading, also while the mode desk is open', async (t) => {
  const p = await garage(t, { offlineClock: true });
  await p.clock.setFixedTime(new Date(epoch + period - 30000));
  await click(p, '#select-mode');
  await p.waitForFunction(() => document.getElementById('mode-clock').textContent.endsWith('1 мин'));
  assert.match(await p.locator('#mode-current').innerText(), /Большой босс/);
  assert.match(await p.locator('#mode-following').innerText(), /Гравитация/);
  await p.clock.setFixedTime(new Date(epoch + period + 10));
  await p.waitForFunction(() => document.getElementById('mode-current').textContent.includes('Гравитация'));
  assert.match(await p.locator('#mode-following').innerText(), /Возрождение/);
});
test('remaining services open from their visible controls, without intercepting the hangar canvas afterwards', async (t) => {
  const p = await garage(t, { mobile: true });
  const visible = async (s) => assert.ok(await p.locator(s).isVisible(), s);
  await p.getByRole('button', { name: 'Профиль', exact: true }).click();
  await visible('#review-profile');
  await close(p, 'review-profile');
  await p.getByRole('button', { name: 'Коды', exact: true }).click();
  await p.locator('#promo-input').fill('15_zar');
  await p.getByRole('button', { name: 'АКТИВИРОВАТЬ', exact: true }).click();
  assert.match(await p.locator('#promo-result').innerText(), /500G/);
  await click(p, '[onclick="hidePromo()"]');
  await p.getByRole('button', { name: 'Модули', exact: true }).click();
  await visible('#module-modal.show');
  await click(p, '[onclick="hideModules()"]');
  await p.getByRole('button', { name: 'Прокачка', exact: true }).click();
  await visible('#upgrade-modal[open]');
  await close(p, 'upgrade-modal');
  await click(p, '#rail-settings');
  await visible('#volume-slider');
  await click(p, '[onclick="hideSettings()"]');
  for (const [launch, modal] of [
    ['#tree-open', '#tree-modal'],
    ['#roulette-open', '#roulette-modal'],
    ['[onclick="openCalendar()"]', '#calendar-modal'],
    ['[data-desk="atlas-desk"]', '#atlas-desk']
  ]) {
    await click(p, '[data-desk="services-desk"]');
    await click(p, launch);
    await visible(modal);
    assert.equal(await p.locator('#services-desk').isVisible(), false);
    await p.keyboard.press('Escape');
  }
  await click(p, '#select-mode');
  await click(p, '#platoon-open');
  await visible('#platoon-guest');
  await click(p, '#platoon-back');
  assert.equal(await p.locator('dialog[open]').count(), 0);
});
test('an empty berth survives reload, blocks deployment and lessons, and offers a free way back into the fleet', async (t) => {
  const p = await garage(t, { mobile: true });
  for (let n = 6; n > 0; n--) {
    await p.locator('.tank-slot.selected .sell-btn').click();
    await click(p, '#sale-confirm');
    assert.equal(await p.locator('.tank-slot').count(), n - 1);
  }
  await p.reload();
  await p.locator('#empty-berth').waitFor();
  assert.equal(await p.locator('#launch-selected').isDisabled(), true);
  assert.equal(await p.locator('#upgrade-open').isDisabled(), true);
  await click(p, '#select-mode');
  assert.equal(await p.locator('#lesson-open').isDisabled(), true);
  assert.match(await p.locator('#mode-empty').innerText(), /бесплатно/);
  await close(p, 'mode-desk');
  const balance = await p.evaluate(() => GameState.SILVER);
  await click(p, '#empty-berth');
  await click(p, '#nat-buttons [data-nation="ussr"]');
  await click(p, '#nodes [data-tank-id="MS1"]');
  assert.deepEqual(await p.evaluate(() => [GameState.owned, GameState.SILVER]), [['MS1'], balance]);
  assert.equal(await p.locator('#launch-selected').isEnabled(), true);
});
test('a dry garage stays dry on reload; the lesson and ordinary sortie both offer a route to compatible rounds', async (t) => {
  const p = await garage(t);
  await p.evaluate(() => {
    GameState.fieldStores = FieldStores.empty();
    saveProgress();
  });
  await p.reload();
  await p.locator('.tank-slot.selected').waitFor();
  await click(p, '#select-mode');
  await click(p, '#lesson-open');
  await click(p, '#tutorial-start');
  assert.ok(await p.locator('#stock-desk').isVisible());
  assert.match(await p.locator('#stock-receipt').innerText(), /купите снаряды/);
  await close(p, 'stock-desk');
  await click(p, '#launch-selected');
  await click(p, '#restock-before-battle');
  await p.locator('#stock-quantity').selectOption('1');
  await click(p, '[data-buy-item=he]');
  await close(p, 'stock-desk');
  await click(p, '#launch-selected');
  assert.ok(await p.locator('#sortie-restock').isHidden());
  assert.deepEqual(
    await p.evaluate(() => [
      GameState.fieldStores.ap,
      GameState.fieldStores.he,
      GameState.SILVER,
      GameState.gameActive
    ]),
    [0, 1, 44985, false]
  );
});
test('landscape deck shows vehicle artwork and the original depot badge; services omit release links on disk and online', async (t) => {
  const p = await garage(t, { mobile: true });
  await p.setViewportSize({ width: 844, height: 390 });
  const h = await p.locator('.tank-slot.selected .slot-bg').evaluate((e) => e.getBoundingClientRect().height);
  assert.ok(h >= 44, `landscape vehicle card height ${h}`);
  await click(p, '[data-desk="services-desk"]');
  assert.equal(await p.locator('a[href*=".zip" i], #services-desk a[href="UPDATE-1.6.txt"]').count(), 0);
  assert.equal(await p.locator('.command-brand b').innerText(), 'CITY TANKS');
  assert.ok(await p.locator('#rail-home img').evaluate(async img => {
    await img.decode(); return img.naturalWidth > 0 && img.src === document.querySelector('link[rel="icon"]').href;
  }));
  if (!url.startsWith('http')) return;
  // Real same-origin time, not the test browser's intentionally wrong clock.
  const clockMs = await p.evaluate(async () => {
    await ArcadeOps.syncClock();
    return ArcadeOps.now();
  });
  const server = await p.request.head(url);
  assert.ok(Math.abs(clockMs - Date.parse(server.headers().date)) < 15000);
});

test('workshop: inspect without paying, buy sequentially at the tank tier price and freely re-equip after reload', async (t) => {
  const p = await garage(t);
  const level = (n) => p.locator('#upgrade-steps button').nth(n - 1).click();
  const apply = p.locator('#upgrade-apply');
  const wallet = () => p.evaluate(() => GameState.SILVER);
  await click(p, '#upgrade-open');
  assert.equal(await p.locator('#upgrade-vehicle').innerText(), 'ИС-3');
  assert.match(await p.locator('#upgrade-stats').innerText(), /\+10 %/);
  assert.match(await p.locator('#upgrade-stats').innerText(), /−5 %/);
  await level(3);
  assert.ok(await apply.isDisabled());
  assert.match(await p.locator('#upgrade-note').innerText(), /Сначала купите ступень II/);
  assert.equal(await wallet(), 45000);
  await level(2);
  assert.match(await p.locator('#upgrade-price').innerText(), /^18\s000$/);
  await apply.evaluate(b => { b.click(); b.click(); });
  assert.equal(await wallet(), 27000);
  assert.equal(await p.locator('#upgrade-wallet').innerText(), await p.locator('#silver-val').innerText());
  assert.equal(await p.evaluate(() => getUpgradeBonuses('IS3').dmgMul), 1.1);
  await level(3);
  assert.ok(await apply.isDisabled());
  assert.match(await p.locator('#upgrade-note').innerText(), /Не хватает серебра: 8\s000/);
  await level(1); await apply.click();
  assert.equal(await wallet(), 27000);
  await p.keyboard.press('Escape');
  assert.ok(await p.locator('#upgrade-open').evaluate(b => b === document.activeElement));
  await p.reload(); await click(p, '#upgrade-open');
  assert.equal(await apply.innerText(), 'Установить');
  await apply.click();
  assert.equal(await wallet(), 27000);
  await close(p, 'upgrade-modal');
  // A different vehicle has its own prices, upgrades and engine/turret/gun slots.
  await click(p, '[data-tank-id="MS1"].tank-slot .slot-select');
  await click(p, '#upgrade-open'); await click(p, '#upgrade-systems [data-system="engine"]');
  assert.equal(await p.locator('#upgrade-price').innerText(), '500');
  await apply.click(); await level(3); await apply.click();
  assert.deepEqual(await p.evaluate(() => [GameState.SILVER, GameState.upgrades.MS1.engine,
    GameState.upgrades.IS3.gun, GameState.upgradesBought.MS1.engine, getUpgradeBonuses('MS1').speedMul]),
    [25500, 2, 1, [true, true, true], 1.2]);
});

test('touch workshop: rental casemate, existing levels without purchase flags, free reinstall with no silver', async (t) => {
  const p = await garage(t, {mobile: true});
  await p.evaluate(() => localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify({ ...JSON.parse(progressSnapshot()),
    owned: ['GPZ'], selected: 'GPZ', usedPromos: ['ARTA'], rentalBattles: { GPZ: 4 },
    upgrades: { GPZ: { turret: 2 } }, upgradesBought: {}, SILVER: 0 })));
  await p.reload(); await click(p, '#upgrade-open');
  assert.match(await p.locator('#upgrade-rental').innerText(), /Аренда: 4 боя/);
  await p.getByRole('button', { name: /^Рубка/ }).tap();
  assert.equal(await p.locator('#upgrade-item').innerText(), 'Элитная рубка');
  assert.ok(await p.locator('#upgrade-art').evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }));
  assert.ok(await p.locator('#upgrade-modal').evaluate(d => d.scrollWidth <= d.clientWidth));
  for (const i of [0, 2]) {
    await p.locator('#upgrade-steps button').nth(i).tap();
    await p.getByRole('button', {name: 'Установить', exact: true}).tap();
  }
  await close(p, 'upgrade-modal'); await p.reload(); await p.locator('.tank-slot.selected').waitFor();
  assert.deepEqual(await p.evaluate(() => [GameState.SILVER, GameState.upgrades.GPZ.turret,
    GameState.upgradesBought.GPZ.turret, GameState.rentalBattles.GPZ]), [0, 2, [true, true, true], 4]);
});
