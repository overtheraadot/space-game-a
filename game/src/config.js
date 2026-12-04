// Voidseeker: The Stellar Fringe — tuning constants, palettes and sector layout.
// One job: every number the rest of the game reads, in one place.

(function () {
  'use strict';

  var CONFIG = {
    // World: a square sector, hub at the centre (0, 0).
    sectorHalf: 3200,
    hubRadius: 46,
    hubDockRadius: 130,

    // Ship physics (per second, delta-time based).
    thrustAccel: 150,
    reverseAccel: 70,
    turnRate: 2.6,          // radians per second
    drag: 0.35,             // exponential velocity damping
    maxSpeed: 320,

    // Resources.
    fuelMax: 100,
    fuelBurnThrust: 2.4,    // per second while thrusting
    fuelBurnIdle: 0.12,     // per second, life support
    fuelBurnWarp: 12,       // per warp jump
    hullMax: 100,
    hullAsteroidHit: 9,
    hullRadiation: 4,       // per second inside a radiation belt

    // Probing.
    probeRange: 150,
    probeTime: 2.2,         // seconds to complete a surface probe
    scanRangeBase: 620,     // scanner reveals bodies within this range
    scanRangeUpgrade: 420,  // extra range per scanner level

    // Economy.
    luminitePrice: 14,      // credits per unit sold at the Hub
    dataPrice: 22,
    refuelPricePerUnit: 0.6,
    repairPricePerUnit: 0.8,
    upgradeFuelTankCost: 60,
    upgradeScannerCost: 80,
    upgradeShieldCost: 90,

    // Win / lose.
    originBeaconPos: { x: 2650, y: -2450 },
    originBeaconRange: 170,

    // Rendering.
    starCount: 340,
    nebulaCount: 7,
    trailLength: 26,

    // Palette: deep-space indigo, cyan ship, amber hazards.
    palette: {
      spaceTop: '#050816',
      spaceBottom: '#0b1030',
      nebulaPurple: 'rgba(124, 77, 255, 0.22)',
      nebulaTeal: 'rgba(0, 229, 255, 0.18)',
      nebulaRose: 'rgba(255, 77, 141, 0.15)',
      starWhite: '#e8f1ff',
      starBlue: '#9fd8ff',
      starWarm: '#ffd9a0',
      shipHull: '#dfe9ff',
      shipAccent: '#00e5ff',
      shipGlow: 'rgba(0, 229, 255, 0.55)',
      thrustFlame: '#ffb347',
      thrustCore: '#fff3c4',
      hubRing: '#ffd166',
      planetRock: '#8d99ae',
      planetIce: '#a8dadc',
      planetLava: '#ff6b35',
      planetGas: '#b388eb',
      hazard: '#ff5252',
      safe: '#69f0ae',
      text: '#dfe9ff',
      textDim: '#8fa3c8',
      panelBg: 'rgba(8, 14, 34, 0.82)',
      panelBorder: 'rgba(0, 229, 255, 0.35)',
      logNew: '#69f0ae'
    }
  };

  // Ring layout: inner ring is safe and poor, outer rings are rich and dangerous.
  // ring: 0 = near hub, 3 = the fringe. risk drives asteroid density + radiation.
  CONFIG.rings = [
    { min: 320,  max: 900,  risk: 0, reward: 1 },
    { min: 900,  max: 1600, risk: 1, reward: 2 },
    { min: 1600, max: 2300, risk: 2, reward: 3 },
    { min: 2300, max: 3050, risk: 3, reward: 4 }
  ];

  window.VOIDSEEKER_CONFIG = CONFIG;
})();
