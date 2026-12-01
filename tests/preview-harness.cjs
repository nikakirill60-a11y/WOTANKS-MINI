// Source, extracted ZIP or HTTP preview, always an isolated guest profile.
const assert = require('node:assert/strict'),
  path = require('node:path');
const { pathToFileURL } = require('node:url'),
  { chromium } = require('playwright-core');
const url =
  process.env.CITY_TANKS_URL ||
  pathToFileURL(process.env.CITY_TANKS_INDEX || path.join(__dirname, '../index.html')).href;
const epoch = Date.UTC(2026, 10, 22);
async function garage(t, { mobile = false, webgl = false, offlineClock = false } = {}) {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: webgl
      ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : ['--disable-webgl']
  });
  const p = await b.newPage({
      viewport: mobile ? { width: 390, height: 780 } : { width: 1280, height: 800 },
      hasTouch: mobile,
      reducedMotion: 'reduce'
    }),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('requestfailed', (r) => {
    if (!r.failure()?.errorText.includes('ABORTED')) errors.push(r.url());
  });
  p.on('console', (m) => {
    if (/Shader Error|GL_INVALID_OPERATION/.test(m.text())) errors.push(m.text());
  });
  t.after(async () => {
    await b.close();
    assert.deepEqual(errors, []);
  });
  await p.route(/^https?:/, (r) => {
    if (r.request().url().endsWith('/rpc/city_tanks_standings_v1')) return r.fulfill({ json: [] });
    if (url.startsWith('http') && new URL(r.request().url()).origin === new URL(url).origin) {
      // Only tests advancing the guest clock intentionally simulate a missing host clock.
      if (offlineClock && new URL(r.request().url()).searchParams.has('rotation-clock'))
        return r.fulfill({ status: 503, body: '' });
      return r.continue();
    }
    errors.push('unexpected outgoing request ' + r.request().url());
    return r.abort();
  });
  await p.addInitScript(() => {
    localStorage.setItem('ct_progress_v1', '{"GOLD":111,"owned":["MS1"]}');
  });
  await p.clock.setFixedTime(new Date(epoch + 60000));
  p.setDefaultTimeout(webgl ? 30000 : 6000);
  await p.goto(url);
  await p.locator('#entry-guest').click();
  await p.locator('.tank-slot.selected').waitFor();
  if (webgl) await p.waitForFunction(() => DepotView.stats()?.calls > 0);
  return p;
}
module.exports = {garage, url, epoch};
