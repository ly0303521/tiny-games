#!/usr/bin/env node
const assert = require('assert');
const Levels = require('../src/levels.js');
const Physics = require('../src/physics.js');

console.log('Running Rush Hour Metro 2.0 physics & gameplay verification...');

// 1. Verify all 8 campaign stations + endless station
Levels.CAMPAIGN_STATIONS.concat([Levels.createEndlessStation(0), Levels.createEndlessStation(4)]).forEach(function (lv) {
  const world = Physics.createWorld(lv, Levels.PASSENGER_TYPES, {});
  for (let i = 0; i < 60; i++) world.step(1 / 60);
  world.passengers.forEach(function (p) {
    assert(!Number.isNaN(p.x) && !Number.isNaN(p.y), 'NaN position in ' + lv.station);
  });
  assert(world.seats.length === 4, 'Expected 4 base seats');
  console.log('  [OK] Station ' + lv.city + '·' + lv.station + ' (' + world.passengers.length + ' commuters)');
});

// 2. Verify Slingshot Launch + Bowling Auto-Pop Backpack
{
  const world = Physics.createWorld(Levels.CAMPAIGN_STATIONS[0], Levels.PASSENGER_TYPES, {}, { perks: { turbo_launch: 1 } });
  const bp = world.passengers.find(function (p) { return p.hasBackpack && !p.bagTucked; });
  const grandma = world.passengers.find(function (p) { return p.hasCart; });
  assert(bp && grandma, 'Expected backpack & grandma');
  // Place grandma right below backpack and slingshot her into him!
  bp.x = 195; bp.y = 320;
  grandma.x = 195; grandma.y = 400;
  world.launchPassenger(grandma, 0, -650);
  for (let i = 0; i < 40; i++) world.step(1 / 60);
  assert(bp.bagTucked === true, 'Slingshot impact should auto-pop backpack!');
  console.log('  [OK] Slingshot launch bowling & auto-pop backpack verified');
}

// 3. Verify Seat Grabbing (💺 抢座省空间)
{
  let seatSnaps = 0;
  const world = Physics.createWorld(Levels.CAMPAIGN_STATIONS[0], Levels.PASSENGER_TYPES, {
    onSeatSnap: function () { seatSnaps++; }
  }, { perks: { folding_stool: 1 } });
  assert(world.seats.length === 6, 'folding_stool perk should add 2 seats (total 6)');
  const c = world.passengers.find(function (p) { return p.type === 'commuter'; });
  const seat = world.seats[0];
  c.x = seat.x + 8; c.y = seat.y;
  for (let i = 0; i < 20; i++) world.step(1 / 60);
  assert(c.seated === true && seatSnaps >= 1, 'Expected commuter to snap into seat');
  assert(c.r < c.baseR * 0.75, 'Seated commuter radius should shrink');
  console.log('  [OK] Seat grabbing & folding_stool perk verified (r=' + c.r.toFixed(1) + ')');
}

// 4. Verify Lover Hug Merge (💕 贴贴瘦身)
{
  let merges = 0;
  const world = Physics.createWorld(Levels.CAMPAIGN_STATIONS[0], Levels.PASSENGER_TYPES, {
    onLoveMerge: function () { merges++; }
  });
  const lovers = world.passengers.filter(function (p) { return p.isLover; });
  assert(lovers.length >= 2, 'Expected 2 lovers in station 1');
  lovers[0].x = 185; lovers[0].y = 300;
  lovers[1].x = 205; lovers[1].y = 300;
  for (let i = 0; i < 25; i++) world.step(1 / 60);
  assert(merges === 1 && lovers[0].loverPaired && lovers[1].loverPaired, 'Expected lovers to merge & shrink');
  console.log('  [OK] Lover hug merge verified (+2s & shrink)');
}

// 5. Verify Garlic Bun Aura (🧄 蒜味空间压缩)
{
  let garlicEvents = 0;
  const world = Physics.createWorld(Levels.CAMPAIGN_STATIONS[2], Levels.PASSENGER_TYPES, {
    onGarlicAura: function () { garlicEvents++; }
  });
  const garlic = world.passengers.find(function (p) { return p.isGarlic; });
  assert(garlic, 'Expected garlic commuter in Century Ave');
  garlic.x = 195; garlic.y = 320;
  for (let i = 0; i < 30; i++) world.step(1 / 60);
  assert(garlicEvents === 1 && garlic.garlicTriggered, 'Expected garlic aura to trigger inside car');
  console.log('  [OK] Garlic bun aura compression verified');
}

// 6. Verify Carry-Over + Megaphone Perk + Roguelike Perk Roll
{
  const w1 = Physics.createWorld(Levels.CAMPAIGN_STATIONS[0], Levels.PASSENGER_TYPES, {});
  const carry = w1.getCarryOverPassengers();
  const w2 = Physics.createWorld(Levels.CAMPAIGN_STATIONS[1], Levels.PASSENGER_TYPES, {}, {
    carryOver: carry,
    perks: { megaphone: 2, garlic_drop: 1 }
  });
  const exiters = w2.passengers.filter(function (p) { return p.wantsExit; });
  assert(exiters.length >= Levels.CAMPAIGN_STATIONS[1].targetOut, 'Carry-over should assign targetOut alighting commuters');
  const rolled = Levels.rollThreePerks({ megaphone: 2 });
  assert(rolled.length === 3, 'Should roll 3 perk choices');
  console.log('  [OK] Station carry-over, megaphone perk & 3-perk roll verified');
}

// 7. Verify mocked WeChat Mini Game (`wx`) full boot, campaign start, slingshot & rendering
{
  const noop = function () {};
  const fakeCtx = new Proxy(
    {
      measureText: function (t) { return { width: (t || '').length * 10 }; },
      createLinearGradient: function () { return { addColorStop: noop }; },
      createRadialGradient: function () { return { addColorStop: noop }; }
    },
    {
      get: function (target, prop) { return prop in target ? target[prop] : noop; }
    }
  );
  const touchHandlers = {};
  let rafCb = null;
  global.requestAnimationFrame = function (cb) { rafCb = cb; return 1; };
  global.wx = {
    getWindowInfo: function () { return { windowWidth: 390, windowHeight: 844, pixelRatio: 2 }; },
    getMenuButtonBoundingClientRect: function () { return { top: 48, bottom: 80 }; },
    createCanvas: function () {
      return {
        width: 780,
        height: 1688,
        getContext: function () { return fakeCtx; },
        toTempFilePathSync: function () { return 'wxfile://tmp/snap.png'; }
      };
    },
    showShareMenu: noop,
    onTouchStart: function (fn) { touchHandlers.start = fn; },
    onTouchMove: function (fn) { touchHandlers.move = fn; },
    onTouchEnd: function (fn) { touchHandlers.end = fn; },
    onTouchCancel: function (fn) { touchHandlers.cancel = fn; },
    getStorageSync: function () { return ''; },
    setStorageSync: noop,
    vibrateShort: noop,
    shareAppMessage: noop,
    createWebAudioContext: function () { return null; }
  };

  require('../game.js');
  assert(typeof rafCb === 'function');
  rafCb(1000);
  // Tap Campaign CTA button (x=195, y=220)
  touchHandlers.start({ changedTouches: [{ identifier: 1, clientX: 195, clientY: 220 }] });
  touchHandlers.end({ changedTouches: [{ identifier: 1, clientX: 195, clientY: 220 }] });
  rafCb(1016);
  // Swipe empty floor as Metro Pusher
  touchHandlers.start({ changedTouches: [{ identifier: 2, clientX: 195, clientY: 420 }] });
  touchHandlers.move({ changedTouches: [{ identifier: 2, clientX: 195, clientY: 320 }] });
  touchHandlers.end({ changedTouches: [{ identifier: 2, clientX: 195, clientY: 320 }] });
  for (let i = 0; i < 20; i++) rafCb(1040 + i * 16);
  console.log('  [OK] WeChat Mini Game (`wx`) v2.0 boot, campaign & touch smoke test passed');
}

console.log('All Rush Hour Metro 2.0 checks passed!');
