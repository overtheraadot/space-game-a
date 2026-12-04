// Voidseeker: The Stellar Fringe — game loop, input, rules and staging.
// One job: run the game (loop, delta time, input, probing, hazards, economy, win/lose).

(function () {
  'use strict';

  var cfg = window.VOIDSEEKER_CONFIG;
  var state = window.VOIDSEEKER_STATE;
  var planets = window.VOIDSEEKER_PLANETS;
  var shipMod = window.VOIDSEEKER_SHIP;
  var hud = window.VOIDSEEKER_HUD;
  var audio = window.VOIDSEEKER_AUDIO;

  var canvas, ctx;
  var lastTime = 0;
  var keys = {};
  var waypoint = null;
  var hitCooldown = 0;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    var mapCanvas = document.getElementById('map-canvas');
    if (mapCanvas) {
      mapCanvas.width = Math.min(window.innerWidth - 80, 1100);
      mapCanvas.height = Math.min(window.innerHeight - 140, 700);
    }
  }

  function camera() {
    return {
      x: state.ship.x - canvas.width / 2,
      y: state.ship.y - canvas.height / 2,
      w: canvas.width,
      h: canvas.height
    };
  }

  // ---- rules ---------------------------------------------------------------

  function startGame() {
    state.phase = 'flying';
    hud.hideScreen();
    state.addLog('Aethelgard Explorer launched from the Sector Hub.', 'info');
    state.addLog('Scan the sector (M for tactical map), probe planetoids with SPACE.', 'info');
    audio.unlockAudio();
  }

  function completeProbe(body) {
    body.probed = true;
    state.discovered[body.id] = true;
    audio.playDiscovery();
    if (body.kind === 'beacon') {
      state.beaconRecovered = true;
      state.objectiveDone[3] = true;
      state.addLog('ORIGIN BEACON RECOVERED — return to the Sector Hub to complete the mission!', 'discovery');
      state.flash('ORIGIN BEACON ABOARD — return to the Hub!', 5);
      return;
    }
    if (body.kind === 'anomaly') {
      state.dataCores += body.dataCores;
      state.addLog('Anomaly decoded: ' + body.name + ' — +' + body.dataCores + ' Data Core(s). ' + body.lore, 'discovery');
      state.flash(body.name + ' decoded: +' + body.dataCores + ' Data Core(s)', 4);
    } else {
      state.luminite += body.luminite;
      if (body.dataCores) state.dataCores += body.dataCores;
      state.addLog('Probed ' + body.name + ': +' + body.luminite + ' Luminite' +
        (body.dataCores ? ', +' + body.dataCores + ' Data Core(s)' : '') + '. ' + body.lore, 'discovery');
      state.flash(body.name + ' probed: +' + body.luminite + ' Luminite', 4);
    }
    if (!state.objectiveDone[1]) state.objectiveDone[1] = true;
    if (!state.objectiveDone[0]) state.objectiveDone[0] = true;
  }

  function tryStartProbe() {
    if (state.phase !== 'flying' || state.probe) return;
    var body = planets.nearestProbeable();
    if (!body) {
      state.flash('No probeable body in range — fly closer to a planetoid or anomaly.', 2.5);
      return;
    }
    state.probe = { body: body, progress: 0 };
    state.phase = 'probing';
    audio.playPing(660);
    state.addLog('Surface probe launched at ' + body.name + '…', 'info');
  }

  function updateProbe(dt) {
    if (!state.probe) { state.phase = 'flying'; return; }
    if (state.probe.frozen) return; // staged screenshot: hold the probe mid-way
    state.probe.progress += dt / cfg.probeTime;
    // Drifting away breaks the probe.
    var d = Math.hypot(state.ship.x - state.probe.body.x, state.ship.y - state.probe.body.y) - state.probe.body.radius;
    if (d > cfg.probeRange + 40) {
      state.addLog('Probe link lost — drifted out of range of ' + state.probe.body.name + '.', 'warn');
      state.probe = null;
      state.phase = 'flying';
      return;
    }
    if (state.probe.progress >= 1) {
      var body = state.probe.body;
      state.probe = null;
      state.phase = 'flying';
      completeProbe(body);
    }
  }

  function applyHazards(dt) {
    var ship = state.ship;
    hitCooldown = Math.max(0, hitCooldown - dt);
    for (var i = 0; i < state.bodies.length; i++) {
      var b = state.bodies[i];
      var d = Math.hypot(ship.x - b.x, ship.y - b.y);
      if (b.kind === 'asteroids' && d < b.radius) {
        var speed = Math.hypot(ship.vx, ship.vy);
        if (speed > 90 && hitCooldown <= 0) {
          var dmg = cfg.hullAsteroidHit * state.shieldFactor();
          state.hull = Math.max(0, state.hull - dmg);
          hitCooldown = 1.2;
          audio.playHit();
          state.addLog('Hull strike in ' + b.name + '! −' + dmg.toFixed(0) + ' hull.', 'warn');
          state.flash('HULL STRIKE −' + dmg.toFixed(0), 2);
        }
      }
      if (b.kind === 'belt' && d < b.radius) {
        var rad = cfg.hullRadiation * state.shieldFactor() * dt;
        state.hull = Math.max(0, state.hull - rad);
        if (hitCooldown <= 0) {
          state.addLog('Radiation belt — hull degrading. Shield up or get out!', 'warn');
          hitCooldown = 4;
        }
      }
    }
  }

  function scanNearby() {
    var range = state.scanRange();
    for (var i = 0; i < state.bodies.length; i++) {
      var b = state.bodies[i];
      if (!b.scanned) {
        var d = Math.hypot(state.ship.x - b.x, state.ship.y - b.y);
        if (d < range) {
          b.scanned = true;
          if (b.kind === 'planetoid' || b.kind === 'anomaly' || b.kind === 'beacon') {
            state.addLog('Scanned ' + b.name + ' — ' + (b.kind === 'planetoid'
              ? '◈ ' + b.luminite + ' Luminite' + (b.dataCores ? ', ▣ ' + b.dataCores + ' Data' : '')
              : b.kind === 'anomaly' ? 'anomalous signal, ▣ ' + b.dataCores + ' Data'
              : 'THE ORIGIN BEACON'), 'info');
            audio.playPing(990);
          }
        }
      }
    }
  }

  function dockedActions(key) {
    var fuelMax = state.fuelMax();
    if (key === 'f' || key === 'F') {
      var need = Math.ceil(fuelMax - state.fuel);
      var cost = Math.ceil(need * cfg.refuelPricePerUnit);
      if (need <= 0) { state.flash('Fuel tanks already full.', 2); return; }
      if (state.credits < cost) { state.flash('Not enough credits to refuel (' + cost + ' CR).', 2.5); return; }
      state.credits -= cost;
      state.fuel = fuelMax;
      state.addLog('Refuelled at the Hub: −' + cost + ' CR, tanks full.', 'info');
      audio.playPing(520);
    } else if (key === 'r' || key === 'R') {
      var hneed = Math.ceil(cfg.hullMax - state.hull);
      var hcost = Math.ceil(hneed * cfg.repairPricePerUnit);
      if (hneed <= 0) { state.flash('Hull already at full integrity.', 2); return; }
      if (state.credits < hcost) { state.flash('Not enough credits for repairs (' + hcost + ' CR).', 2.5); return; }
      state.credits -= hcost;
      state.hull = cfg.hullMax;
      state.addLog('Hull repaired at the Hub: −' + hcost + ' CR.', 'info');
      audio.playPing(520);
    } else if (key === 'c' || key === 'C') {
      var value = state.luminite * cfg.luminitePrice + state.dataCores * cfg.dataPrice;
      if (value <= 0) { state.flash('Cargo hold is empty — nothing to sell.', 2); return; }
      state.credits += value;
      state.addLog('Sold cargo at the Hub: +' + value + ' CR (' + state.luminite + ' Luminite, ' + state.dataCores + ' Data).', 'discovery');
      state.luminite = 0;
      state.dataCores = 0;
      if (!state.objectiveDone[2]) state.objectiveDone[2] = true;
      audio.playDiscovery();
    } else if (key === '1' || key === '2' || key === '3') {
      var which = key === '1' ? 'fuelTank' : key === '2' ? 'scanner' : 'shield';
      var cost = which === 'fuelTank' ? cfg.upgradeFuelTankCost : which === 'scanner' ? cfg.upgradeScannerCost : cfg.upgradeShieldCost;
      var label = which === 'fuelTank' ? 'Fuel Tank' : which === 'scanner' ? 'Scanner' : 'Shield';
      if (state.upgrades[which] >= 3) { state.flash(label + ' already at max level.', 2); return; }
      if (state.credits < cost) { state.flash('Not enough credits for ' + label + ' (' + cost + ' CR).', 2.5); return; }
      state.credits -= cost;
      state.upgrades[which]++;
      state.addLog(label + ' upgraded to Lv ' + state.upgrades[which] + ' (−' + cost + ' CR).', 'discovery');
      audio.playDiscovery();
    }
  }

  function checkWinLose() {
    if (state.beaconRecovered && shipMod.isDocked()) {
      state.phase = 'won';
      state.addLog('MISSION COMPLETE — the Origin Beacon is home.', 'discovery');
      audio.playDiscovery();
      hud.showScreen('MISSION COMPLETE',
        '<p>The Origin Beacon rests in the Hub\'s vault. The Stellar Fringe is mapped, its secrets catalogued, and the Aethelgard Explorer comes home.</p>' +
        '<p>Credits earned: <b>' + state.credits + '</b> · Luminite banked: <b>' + state.luminite + '</b> · Data Cores: <b>' + state.dataCores + '</b> · Time: <b>' + Math.floor(state.elapsed) + 's</b></p>',
        'Press ENTER to fly again');
      return;
    }
    if (state.fuel <= 0) {
      state.phase = 'lost';
      audio.stopThrust();
      hud.showScreen('STRANDED',
        '<p>Antimatter fuel exhausted. The Aethelgard Explorer drifts cold and dark in the Fringe, awaiting a salvage tug.</p>' +
        '<p>Tip: refuel at the Hub often, and don\'t burn thrust on the long cruise — momentum is free.</p>',
        'Press ENTER to try again');
      return;
    }
    if (state.hull <= 0) {
      state.phase = 'lost';
      audio.stopThrust();
      hud.showScreen('HULL BREACH',
        '<p>The hull gave out. The Aethelgard Explorer is lost to the Fringe.</p>' +
        '<p>Tip: slow down inside asteroid fields, and upgrade shields before the outer rings.</p>',
        'Press ENTER to try again');
    }
  }

  function resetRun() {
    var keepSeed = state.seed;
    var fresh = window.VOIDSEEKER_STATE;
    fresh.ship.x = 0; fresh.ship.y = 150;
    fresh.ship.vx = 0; fresh.ship.vy = 0; fresh.ship.angle = -Math.PI / 2; fresh.ship.trail = [];
    fresh.fuel = 100; fresh.hull = 100; fresh.credits = 25;
    fresh.luminite = 0; fresh.dataCores = 0;
    fresh.upgrades = { fuelTank: 0, scanner: 0, shield: 0 };
    fresh.log = []; fresh.objectiveDone = [false, false, false, false];
    fresh.phase = 'flying'; fresh.probe = null; fresh.mapOpen = false;
    fresh.elapsed = 0; fresh.beaconRecovered = false; fresh.message = '';
    fresh.bodies.forEach(function (b) { b.probed = false; b.scanned = false; });
    fresh.addLog('Aethelgard Explorer relaunched from the Sector Hub.', 'info');
    hud.hideScreen();
    void keepSeed;
  }

  // ---- input ----------------------------------------------------------------

  function onKeyDown(e) {
    var k = e.key;
    if (k === ' ' || k.indexOf('Arrow') === 0) e.preventDefault();
    keys[k.toLowerCase()] = true;
    audio.unlockAudio();

    if (state.phase === 'title' && (k === 'Enter' || k === ' ')) { startGame(); return; }
    if ((state.phase === 'won' || state.phase === 'lost') && k === 'Enter') { resetRun(); return; }
    if (state.phase !== 'flying' && state.phase !== 'probing') return;

    if (k === 'm' || k === 'M') {
      state.mapOpen = !state.mapOpen;
      audio.playPing(740);
      return;
    }
    if (k === 'Escape') { state.mapOpen = false; return; }
    if (k === ' ') { tryStartProbe(); return; }
    if (shipMod.isDocked()) dockedActions(k);
  }

  function onKeyUp(e) {
    keys[e.key.toLowerCase()] = false;
  }

  function readKeys() {
    var ship = state.ship;
    ship.thrusting = !!(keys['w'] || keys['arrowup']);
    ship.reversing = !!(keys['s'] || keys['arrowdown']);
    ship.turning = 0;
    if (keys['a'] || keys['arrowleft']) ship.turning = -1;
    if (keys['d'] || keys['arrowright']) ship.turning = 1;
  }

  function onMouseDown(e) {
    audio.unlockAudio();
    if (state.phase === 'title') { startGame(); return; }
    if (state.mapOpen) {
      // Click a node on the tactical map to set a waypoint.
      var canvas = document.getElementById('map-canvas');
      var rect = canvas.getBoundingClientRect();
      var mx = e.clientX - rect.left, my = e.clientY - rect.top;
      var scale = Math.min(canvas.width, canvas.height) / (cfg.sectorHalf * 2 + 200);
      var cx = canvas.width / 2, cy = canvas.height / 2;
      var best = null, bestD = 30;
      state.bodies.forEach(function (b) {
        var bx = cx + b.x * scale, by = cy + b.y * scale;
        var d = Math.hypot(mx - bx, my - by);
        if (d < bestD) { best = b; bestD = d; }
      });
      if (best) {
        waypoint = { x: best.x, y: best.y, name: best.name };
        state.addLog('Waypoint set: ' + best.name + '.', 'info');
        audio.playPing(880);
        state.mapOpen = false;
      }
      return;
    }
  }

  // ---- main loop ------------------------------------------------------------

  function update(dt) {
    if (state.phase === 'title' || state.phase === 'won' || state.phase === 'lost') return;
    state.elapsed += dt;
    state.messageTimer = Math.max(0, state.messageTimer - dt);
    state.warpCooldown = Math.max(0, state.warpCooldown - dt);

    readKeys();
    if (state.phase === 'probing') {
      updateProbe(dt);
      return;
    }

    shipMod.updateShipPhysics(dt);
    state.fuel = Math.max(0, state.fuel - cfg.fuelBurnIdle * dt);
    applyHazards(dt);
    scanNearby();

    if (state.ship.thrusting && state.fuel > 0) audio.startThrust();
    else audio.stopThrust();

    // Waypoint guidance: gentle auto-rotate hint is drawn, not forced.
    checkWinLose();
  }

  function drawWaypoint(ctx, cam) {
    if (!waypoint) return;
    var wx = waypoint.x - cam.x, wy = waypoint.y - cam.y;
    if (wx < 0 || wx > cam.w || wy < 0 || wy > cam.h) {
      // Off-screen: draw an edge arrow pointing at it.
      var dx = waypoint.x - state.ship.x, dy = waypoint.y - state.ship.y;
      var ang = Math.atan2(dy, dx);
      var ex = cam.w / 2 + Math.cos(ang) * (cam.w / 2 - 40);
      var ey = cam.h / 2 + Math.sin(ang) * (cam.h / 2 - 40);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -7); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.strokeStyle = '#ffd166';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(wx, wy, 18, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd166';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('◇ ' + waypoint.name, wx, wy + 34);
    ctx.restore();
    var d = Math.hypot(state.ship.x - waypoint.x, state.ship.y - waypoint.y);
    if (d < 60) waypoint = null;
  }

  function drawProbeHint(ctx, cam) {
    var body = planets.nearestProbeable();
    if (!body || state.phase !== 'flying') return;
    if (waypoint && waypoint.x === body.x && waypoint.y === body.y) return;
    var bx = body.x - cam.x, by = body.y - cam.y;
    ctx.fillStyle = '#69f0ae';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SPACE — probe ' + body.name, bx, by - body.radius - 30);
  }

  function render(now) {
    var cam = camera();
    planets.renderStellarBodies(ctx, cam, now);
    shipMod.renderShip(ctx, cam);
    drawWaypoint(ctx, cam);
    drawProbeHint(ctx, cam);

    hud.renderHUD();
    hud.renderDiscoveryLog();
    hud.renderObjectives();
    hud.drawMinimap();
    hud.renderSectorMap();
    hud.renderProbePanel();
    hud.renderDockPanel(shipMod.isDocked());
  }

  function loop(now) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    update(dt);
    render(now);
  }

  // ---- deterministic screenshot staging (?shot=cover|map|scan) --------------

  function applyShotPreset() {
    var shot = state.query.shot;
    if (!shot) return;
    startGame();
    if (shot === 'cover') {
      // Mid-flight near the largest glowing blue planetoid, log open, healthy resources.
      var target = null;
      state.bodies.forEach(function (b) {
        if (b.kind === 'planetoid' && b.subtype === 'ice' && (!target || b.radius > target.radius)) target = b;
      });
      if (target) {
        // Pull a nebula behind the planetoid so the cover has a coloured backdrop.
        if (state.nebulas.length > 0) {
          state.nebulas[0].x = target.x;
          state.nebulas[0].y = target.y;
          state.nebulas[0].r = 750;
        }
        state.ship.x = target.x - 150;
        state.ship.y = target.y + 95;
        state.ship.angle = 0.5;
        state.ship.vx = 60; state.ship.vy = -20;
        target.scanned = true;
        state.fuel = 78; state.hull = 92;
        state.credits = 148; state.luminite = 7; state.dataCores = 2;
        state.addLog('Scanned ' + target.name + ' — ◈ 6 Luminite, ▣ 1 Data', 'info');
        state.addLog('Probed Veska Minor: +5 Luminite. Crystalline strata hum at 432 Hz.', 'discovery');
        state.addLog('Waypoint set: ' + target.name + '.', 'info');
        state.addLog('Anomaly decoded: Whisper Signal — +2 Data Cores.', 'discovery');
        state.addLog('Fuel at 78%. Hub refuel costs 0.6 CR per unit.', 'info');
        state.objectiveDone[0] = true; state.objectiveDone[1] = true;
        waypoint = { x: target.x, y: target.y, name: target.name };
      }
    } else if (shot === 'map') {
      state.ship.x = 700; state.ship.y = -500;
      state.fuel = 64; state.hull = 88;
      state.credits = 210; state.luminite = 11; state.dataCores = 3;
      state.bodies.forEach(function (b) { if (b.ring <= 1) b.scanned = true; });
      state.addLog('Scanned Kessho — ◈ 5 Luminite', 'info');
      state.addLog('Scanned Nadir-9 — ◈ 4 Luminite, ▣ 1 Data', 'info');
      state.addLog('Probed Kessho: +5 Luminite. Fossilised spores twitch under the scanner.', 'discovery');
      state.mapOpen = true;
    } else if (shot === 'scan') {
      var anomaly = null;
      state.bodies.forEach(function (b) {
        if (b.kind === 'anomaly' && !anomaly) anomaly = b;
      });
      if (anomaly) {
        state.ship.x = anomaly.x - anomaly.radius - 40;
        state.ship.y = anomaly.y + 60;
        state.ship.angle = 0.2;
        anomaly.scanned = true;
        state.fuel = 57; state.hull = 84;
        state.credits = 96; state.luminite = 9; state.dataCores = 4;
        state.addLog('Scanned ' + anomaly.name + ' — anomalous signal, ▣ 2 Data', 'info');
        state.addLog('Probed Mirelle: +7 Luminite. A beacon fragment etched with a star chart.', 'discovery');
        state.addLog('Anomaly decoded: Dead Relay — +1 Data Core.', 'discovery');
        state.probe = { body: anomaly, progress: 0.62, frozen: true };
        state.phase = 'probing';
      }
    }
    hud.renderDiscoveryLog();
  }

  // ---- scripted play-test (?selftest=1) ------------------------------------

  function runSelfTest() {
    var results = [];
    function check(name, ok, detail) {
      results.push({ name: name, ok: !!ok, detail: detail || '' });
    }
    function finish() {
      var passed = results.filter(function (r) { return r.ok; }).length;
      state.selftest = { passed: passed, total: results.length, results: results };
      var div = document.getElementById('selftest');
      div.style.display = 'block';
      div.textContent = 'SELFTEST ' + passed + '/' + results.length + '\n' +
        results.map(function (r) { return (r.ok ? 'PASS' : 'FAIL') + ' ' + r.name + ' ' + r.detail; }).join('\n');
      console.log('SELFTEST ' + passed + '/' + results.length);
      results.forEach(function (r) { console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + ' ' + r.detail); });
    }

    startGame();
    var t0 = state.elapsed;
    // 1. Thrust moves the ship and drains fuel.
    keys['w'] = true;
    setTimeout(function () {
      keys['w'] = false;
      var moved = Math.hypot(state.ship.x - 0, state.ship.y - 150);
      check('thrust-moves-ship', moved > 20, 'moved=' + moved.toFixed(0));
      check('thrust-burns-fuel', state.fuel < 100, 'fuel=' + state.fuel.toFixed(1));
      // 2. Rotation changes heading.
      var a0 = state.ship.angle;
      keys['a'] = true;
      setTimeout(function () {
        keys['a'] = false;
        check('rotate-turns-ship', Math.abs(state.ship.angle - a0) > 0.5, 'dAngle=' + (state.ship.angle - a0).toFixed(2));
        // 3. Scan reveals a nearby body: cruise up to the nearest one first.
        var near = planets.nearestBody().body;
        state.ship.x = near.x - 300; state.ship.y = near.y;
        state.ship.vx = 0; state.ship.vy = 0;
        setTimeout(function () {
          check('scan-discovers', near.scanned, 'body=' + near.name);
          // 4. Teleport next to a planetoid and probe it.
        var target = null;
        state.bodies.forEach(function (b) { if (b.kind === 'planetoid' && !target) target = b; });
        state.ship.x = target.x - target.radius - 30;
        state.ship.y = target.y;
        state.ship.vx = 0; state.ship.vy = 0;
        tryStartProbe();
        check('probe-starts', !!state.probe, '');
        setTimeout(function () {
          check('probe-completes', target.probed, 'luminite=' + state.luminite);
          check('log-appends', state.log.length >= 3, 'logLines=' + state.log.length);
          // 5. Dock at the Hub, sell, refuel.
          state.ship.x = 0; state.ship.y = 60; state.ship.vx = 0; state.ship.vy = 0;
          check('dock-detected', shipMod.isDocked(), '');
          var cr0 = state.credits;
          dockedActions('c');
          check('sell-pays-credits', state.credits > cr0, 'credits=' + state.credits);
          state.fuel = 40;
          dockedActions('f');
          check('refuel-fills-tank', state.fuel >= state.fuelMax() - 0.01, 'fuel=' + state.fuel.toFixed(1));
          // 6. Win path: recover the beacon, dock, win.
          var beacon = state.originBeacon;
          state.ship.x = beacon.x - beacon.radius - 30;
          state.ship.y = beacon.y;
          state.ship.vx = 0; state.ship.vy = 0;
          tryStartProbe();
          setTimeout(function () {
            check('beacon-recovered', state.beaconRecovered, '');
            state.ship.x = 0; state.ship.y = 60; state.ship.vx = 0; state.ship.vy = 0;
            checkWinLose();
            check('win-on-dock-with-beacon', state.phase === 'won', 'phase=' + state.phase);
            finish();
          }, 3000);
        }, 3000);
        }, 300);
      }, 1200);
    }, 1500);
    void t0;
  }

  // ---- boot ------------------------------------------------------------------

  function boot() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    hud.buildHud();
    planets.generateBackdrop();
    planets.generateSectorMap();
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousedown', onMouseDown);

    hud.showScreen('VOIDSEEKER',
      '<p><b>The Stellar Fringe</b> — pilot the <i>Aethelgard Explorer</i> across an uncharted sector. ' +
      'Map anomalies, mine Luminite on volatile planetoids, and bring the <b>Origin Beacon</b> home before fuel or hull fails.</p>' +
      '<p><b>W/S</b> thrust · <b>A/D</b> rotate · <b>SPACE</b> probe / warp · <b>M</b> tactical map · <b>Click</b> map nodes to set a waypoint</p>' +
      '<p>Dock at the Sector Hub to refuel, repair, sell cargo and buy upgrades. The outer rings pay more — and hit harder.</p>',
      'Press ENTER or click to launch');
    hud.renderObjectives();
    state.addLog('Welcome to the Stellar Fringe, Captain.', 'info');

    applyShotPreset();
    if (state.query.selftest === '1') {
      setTimeout(runSelfTest, 500);
    }
    requestAnimationFrame(loop);
  }

  window.addEventListener('DOMContentLoaded', boot);
})();
