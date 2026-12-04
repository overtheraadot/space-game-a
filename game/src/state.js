// Voidseeker: The Stellar Fringe — central game state.
// One job: everything mutable about a run (ship, resources, discoveries, log).

(function () {
  'use strict';

  // Small deterministic RNG (mulberry32) so screenshots can be staged with ?seed=.
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function readQuery() {
    var q = {};
    var raw = window.location.search.replace(/^\?/, '');
    if (!raw) return q;
    raw.split('&').forEach(function (pair) {
      var kv = pair.split('=');
      q[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    });
    return q;
  }

  var query = readQuery();
  var seed = parseInt(query.seed || '20261204', 10);
  if (!isFinite(seed)) seed = 20261204;

  var state = {
    query: query,
    rng: makeRng(seed),
    seed: seed,

    // Ship.
    ship: {
      x: 0, y: 150,
      vx: 0, vy: 0,
      angle: -Math.PI / 2,   // nose up
      thrusting: false,
      reversing: false,
      turning: 0,            // -1 left, +1 right
      trail: []              // recent positions for the engine trail
    },

    // Resources.
    fuel: 100,
    hull: 100,
    credits: 25,
    luminite: 0,
    dataCores: 0,

    // Upgrades (bought at the Hub).
    upgrades: { fuelTank: 0, scanner: 0, shield: 0 },

    // Sector content (filled by generateSectorMap in planets.js).
    bodies: [],       // planetoids, anomalies, asteroid fields, belts
    originBeacon: null,
    stars: [],
    nebulas: [],

    // Progress.
    discovered: {},   // body id -> true once scanned/probed
    log: [],          // { time, text, kind } newest last
    objectives: [
      'Launch from the Sector Hub and scan nearby planetoids.',
      'Probe planetoids to mine Luminite and recover Data Cores.',
      'Sell resources at the Hub, upgrade, and push into the outer rings.',
      'Find the Origin Beacon at the sector edge and bring it home.'
    ],
    objectiveDone: [false, false, false, false],

    // Run state.
    phase: 'title',   // title | flying | docked | probing | won | lost
    probe: null,      // { body, progress } while a probe runs
    mapOpen: false,
    paused: false,
    elapsed: 0,
    warpCooldown: 0,
    message: '',
    messageTimer: 0,
    beaconRecovered: false,
    selftest: null     // filled by the ?selftest=1 harness
  };

  state.fuelMax = function () {
    var cfg = window.VOIDSEEKER_CONFIG;
    return cfg.fuelMax + state.upgrades.fuelTank * 40;
  };
  state.scanRange = function () {
    var cfg = window.VOIDSEEKER_CONFIG;
    return cfg.scanRangeBase + state.upgrades.scanner * cfg.scanRangeUpgrade;
  };
  state.shieldFactor = function () {
    return 1 - state.upgrades.shield * 0.3;
  };

  state.addLog = function (text, kind) {
    state.log.push({ time: state.elapsed, text: text, kind: kind || 'info' });
    if (state.log.length > 60) state.log.shift();
  };

  state.flash = function (text, seconds) {
    state.message = text;
    state.messageTimer = seconds || 3;
  };

  window.VOIDSEEKER_STATE = state;
})();
