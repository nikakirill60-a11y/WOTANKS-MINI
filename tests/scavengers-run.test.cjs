// «Мусорщики» в бою: режим запускается из меню, танк жжёт топливо, подбирает ящики,
// а вывоз у ворот не засчитывается, пока игрок не отъехал.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const index = pathToFileURL(process.env.CITY_TANKS_INDEX || path.resolve(__dirname, '../index.html')).href;

test('scavengers run: fuel burns, crates are picked up, gate does not extract at spawn', { timeout: 300000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--no-zygote', '--single-process', '--disable-gpu',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(index, { waitUntil: 'load', timeout: 60000 });
    const start = Date.now();
    while (Date.now() - start < 30000 &&
      await page.evaluate(() => document.getElementById('entry-guest').disabled))
      await page.waitForTimeout(300);
    await page.evaluate(() => document.getElementById('entry-guest').click());
    await page.waitForFunction(() => document.getElementById('entry-screen').hidden, null, { timeout: 30000 });

    // Запуск через меню: выбрать «Мусорщики» и подтвердить выезд.
    await page.evaluate(async () => {
      await startBattle('scav');
      const t = Date.now();
      while (!GameState.gameActive && Date.now() - t < 90000) await new Promise((r) => setTimeout(r, 250));
    });
    assert.equal(await page.evaluate(() => GameState.gameActive), true, 'battle started');
    assert.equal(await page.evaluate(() => GameState.player.id), 'NAT095', 'starter hull for the run');
    assert.equal(await page.evaluate(() => document.getElementById('scav-hud').hidden), false, 'HUD visible');

    await page.waitForTimeout(1500);
    const s0 = await page.evaluate(() => ScavengersRun.state());
    assert.ok(s0.crates > 20, `crates on the streets: ${s0.crates}`);
    assert.equal(s0.litres, 220);

    // Топливо расходуется, когда танк едет.
    await page.evaluate(() => document.getElementById('resume-input').click());
    await page.waitForFunction(() => ['locked', 'relative'].includes(BattleInput.state), null, { timeout: 15000 });
    await page.keyboard.down('w');
    await page.waitForTimeout(8000);
    await page.keyboard.up('w');
    const s1 = await page.evaluate(() => ScavengersRun.state());
    assert.ok(s1.litres < s0.litres, `fuel burned: ${s0.litres} → ${s1.litres}`);

    // Подбор ящика: телепорт на ближайший ящик (координаты в метрах → мир ×9).
    const crate = s1.crates;
    await page.evaluate(() => {
      const c = ScavengersRun.crateAt(0);
      GameState.player.x = c.x * 9; GameState.player.y = c.y * 9;
    });
    await page.waitForTimeout(1500);
    const s2 = await page.evaluate(() => ScavengersRun.state());
    assert.ok(s2.crates < crate, `a crate was picked up: ${crate} → ${s2.crates}`);

    // Стоять у ворот сразу после спавна нельзя: вывоз не засчитывается, пока игрок не отъехал.
    await page.evaluate(() => {
      const gate = { x: GameState.arena.bases[0].x, y: GameState.arena.bases[0].y };
      GameState.player.x = gate.x; GameState.player.y = gate.y;
    });
    await page.waitForTimeout(5000);
    const s3 = await page.evaluate(() => ScavengersRun.state());
    assert.equal(s3.outcome, null, 'no extraction at the gate before leaving');

    // Вывоз: отъехать на 100 м, вернуться к воротам и постоять. Лут должен попасть в прогресс (scavStash).
    // Ящик может быть топливным (в бак, не в сумку): подбираем ящики, пока сумка не станет непустой.
    const bag = await page.evaluate(async () => {
      for (let i = 0; i < 40 && ScavengersRun.state().bag === 0; i++) {
        const c = ScavengersRun.crateAt(0);
        if (!c) break;
        GameState.player.x = c.x * 9; GameState.player.y = c.y * 9;
        await new Promise((r) => setTimeout(r, 400));
      }
      return ScavengersRun.state().bag;
    });
    assert.ok(bag > 0, `bag holds a picked crate: ${bag}`);
    await page.evaluate(() => {
      const b = GameState.arena.bases[0];
      GameState.player.x = b.x + 100 * 9; GameState.player.y = b.y;
    });
    await page.waitForTimeout(2000);
    await page.evaluate(() => {
      const b = GameState.arena.bases[0];
      GameState.player.x = b.x; GameState.player.y = b.y;
    });
    // Игровое время в headless идёт медленнее настенного: ждём, пока 3 с стояния у ворот наберутся.
    await page.waitForFunction(() => ScavengersRun.summary()?.outcome === 'extracted', null, { timeout: 150000 }).catch(() => {});
    const sum = await page.evaluate(() => ({ ...ScavengersRun.summary(), stash: GameState.scavStash.length }));
    const dbg = await page.evaluate(() => ScavengersRun.state());
    assert.equal(sum.outcome, 'extracted', `extracted at the gate: ${JSON.stringify(sum)} ${JSON.stringify(dbg)}`);
    assert.equal(sum.stash, sum.count, 'extracted loot is saved in the player progress');
    assert.equal(await page.evaluate(() => ScavengersRun.stash().length), sum.count, 'ledger reads the saved stash');
  } finally {
    await browser.close();
  }
});

test('workshop: armour is chosen in the mode desk and carried into the run; bare hull cannot fire', { timeout: 240000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox', '--no-zygote', '--single-process', '--disable-gpu',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(index, { waitUntil: 'load', timeout: 60000 });
    const start = Date.now();
    while (Date.now() - start < 30000 &&
      await page.evaluate(() => document.getElementById('entry-guest').disabled))
      await page.waitForTimeout(300);
    await page.evaluate(() => document.getElementById('entry-guest').click());
    await page.waitForFunction(() => document.getElementById('entry-screen').hidden, null, { timeout: 30000 });

    await page.evaluate(() => document.getElementById('mode-desk').showModal());
    assert.equal(await page.evaluate(() => document.getElementById('scav-workshop').hidden), true, 'workshop hidden for rotation modes');
    await page.evaluate(() => document.querySelector('#mode-desk [data-mode="scav"]').click());
    assert.equal(await page.evaluate(() => document.getElementById('scav-workshop').hidden), false, 'workshop shown for the run');
    await page.evaluate(() => document.querySelector('#scav-workshop input[data-armor="steel"]').click());
    await page.evaluate(() => document.querySelector('#scav-workshop input[data-armor="logs"]').click());
    assert.deepEqual(await page.evaluate(() => GameState.scavArmor), ['steel', 'logs']);
    await page.evaluate(() => document.getElementById('accept-mode').click());

    await page.evaluate(async () => {
      await startBattle('scav');
      const t = Date.now();
      while (!GameState.gameActive && Date.now() - t < 90000) await new Promise((r) => setTimeout(r, 250));
    });
    assert.equal(await page.evaluate(() => GameState.gameActive), true, 'battle started');
    const s = await page.evaluate(() => ScavengersRun.state());
    assert.deepEqual(s.armor, ['steel', 'logs'], 'armour carried into the run');
    assert.equal(await page.evaluate(() => ScavengersRun.blocksFire()), true, 'bare hull cannot fire');
  } finally {
    await browser.close();
  }
});
