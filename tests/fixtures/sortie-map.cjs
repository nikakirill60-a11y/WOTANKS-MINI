// Drive the actual uniform draw in coverage tests that need a particular sector,
// without coupling the launch to the player's atlas page or consuming spawn RNG.
module.exports = (page, sector) => page.evaluate(id => {
  const ids = Object.keys(BattleMaps.specs), index = ids.indexOf(id);
  if (index < 0) throw Error('Unknown fixture map: '+id);
  const draw = BattleMaps.randomId;
  BattleMaps.randomId = () => {
    BattleMaps.randomId = draw;
    return draw(() => (index + .5) / ids.length);
  };
}, sector);
