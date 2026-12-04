// The player's tank must move under the keyboard in a real battle. The battle input
// handlers are installed only when the hangar opens, so the test enters as a guest first.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const index = pathToFileURL(process.env.CITY_TANKS_INDEX || path.resolve(__dirname, '../index.html')).href;

async function driveOn(mapId) {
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
    await page.evaluate(async (map) => {
      BattleMaps.randomId = () => map;
      await startBattle(7);
      const t = Date.now();
      while (!GameState.gameActive && Date.now() - t < 90000) await new Promise((r) => setTimeout(r, 250));
    }, mapId);
    assert.equal(await page.evaluate(() => GameState.gameActive), true, 'battle started');
    await page.waitForTimeout(1500);
    await page.evaluate(() => document.getElementById('resume-input').click());
    await page.waitForFunction(() => ['locked', 'relative'].includes(BattleInput.state), null, { timeout: 15000 });
    const at = () => page.evaluate(() => ({ x: GameState.player.x, y: GameState.player.y }));
    const before = await at();
    // Hold W until the tank has covered a metre, not for a fixed time: under load the
    // headless renderer runs slow frames and the simulation advances less per second.
    await page.keyboard.down('w');
    let moved = 0;
    const deadline = Date.now() + 60000;
    while (moved <= 1 && Date.now() < deadline) {
      await page.waitForTimeout(1000);
      const now = await at();
      moved = Math.hypot(now.x - before.x, now.y - before.y) / 9; // world units → metres
    }
    await page.keyboard.up('w');
    return moved;
  } finally {
    await browser.close();
  }
}

test('tank moves forward under W in the city arena', { timeout: 240000 }, async () => {
  assert.ok((await driveOn('scavengers')) > 1);
});

test('tank moves forward under W in an ordinary arena', { timeout: 240000 }, async () => {
  assert.ok((await driveOn('city')) > 1);
});
