const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = process.env.CITY_TANKS_INDEX ? path.dirname(path.resolve(process.env.CITY_TANKS_INDEX)) : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// Scope: the player's and the wingman's sight only. Bot artillery keeps its own steer (bot-ai.js, tested in maps).
// Regression: a cursor outside the mount's traverse must never turn the hull (the hull used to swing
// about 23° in 3 s on an SU-8 with no keys held). The commander's sight and the wingman's copy must agree.
test('artillery sight never steers the hull; it only reports the blocked state', () => {
  assert.doesNotMatch(read('js/main.js'), /artillery\?\.steer|BattleView\.artillery\?\.steer/);
  assert.doesNotMatch(read('js/platoon-motion.js'), /board\.steer/);
  assert.match(read('js/battle-view.js'), /blocked/);
  assert.match(read('js/main.js'), /TrackDrive\.step\(p, forward, turn \|\| 0, brake\)/);
  assert.match(read('js/platoon-motion.js'), /TrackDrive\.step\(p,c\.forward,c\.turn,c\.brake,null,preview\)/);
});
