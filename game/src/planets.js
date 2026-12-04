// Voidseeker: The Stellar Fringe — procedural sector generation and rendering.
// One job: build the sector (stars, nebulas, planetoids, anomalies, hazards) and draw it.

(function () {
  'use strict';

  var cfg = window.VOIDSEEKER_CONFIG;
  var state = window.VOIDSEEKER_STATE;
  var rng = state.rng;

  var PLANET_NAMES = [
    'Xylar-Prime', 'Nadir-9', 'Veska Minor', 'Threnody', 'Kessho', 'Orun Deep',
    'Mirelle', 'Cinder Hollow', 'Auralis', 'Pell-7', 'Sable Reach', 'Ithaca Blue',
    'Vornak', 'Lumen Drift', 'Karst', 'Ondine'
  ];
  var ANOMALY_NAMES = [
    'Whisper Signal', 'Dead Relay', 'Ancient Cache', 'Ghost Transponder',
    'Precursor Monolith', 'Silent Archive'
  ];
  var LORE = [
    'A derelict probe, older than the Hub itself, still broadcasting a prime-number pulse.',
    'Crystalline strata hum at 432 Hz. The survey team never explained why.',
    'A beacon fragment etched with a star chart of a sector that does not exist yet.',
    'Fossilised spores in the ice. They twitch when the scanner passes over them.',
    'A cargo pod from the lost Meridian expedition. Its manifest lists a crew of one.',
    'Obsidian shards arranged in a perfect spiral. No tool marks. No footprints.'
  ];

  function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }

  function ringFor(dist) {
    for (var i = 0; i < cfg.rings.length; i++) {
      if (dist >= cfg.rings[i].min && dist < cfg.rings[i].max) return i;
    }
    return cfg.rings.length - 1;
  }

  // Build the background starfield and nebulas once per run.
  function generateBackdrop() {
    var i, s;
    for (i = 0; i < cfg.starCount; i++) {
      state.stars.push({
        x: (rng() * 2 - 1) * cfg.sectorHalf * 1.15,
        y: (rng() * 2 - 1) * cfg.sectorHalf * 1.15,
        r: 0.8 + rng() * 2.0,
        tw: rng() * Math.PI * 2,
        tint: pick([cfg.palette.starWhite, cfg.palette.starBlue, cfg.palette.starWarm])
      });
    }
    var nebulaTints = [cfg.palette.nebulaPurple, cfg.palette.nebulaTeal, cfg.palette.nebulaRose];
    for (i = 0; i < cfg.nebulaCount; i++) {
      s = 500 + rng() * 900;
      state.nebulas.push({
        x: (rng() * 2 - 1) * cfg.sectorHalf,
        y: (rng() * 2 - 1) * cfg.sectorHalf,
        r: s,
        tint: pick(nebulaTints)
      });
    }
  }

  // Build the sector's bodies: planetoids per ring, anomalies, hazards, the Origin Beacon.
  function generateSectorMap() {
    var bodies = [];
    var usedNames = {};
    var id = 0;

    function uniqueName(list) {
      var name = pick(list);
      var guard = 0;
      while (usedNames[name] && guard < 40) { name = pick(list); guard++; }
      usedNames[name] = true;
      return name;
    }

    function placeInRing(ringIndex) {
      var ring = cfg.rings[ringIndex];
      var angle = rng() * Math.PI * 2;
      var dist = ring.min + rng() * (ring.max - ring.min);
      return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist };
    }

    var i, pos, ring, kind;
    // 14 planetoids, spread across the rings (more in the outer, richer rings).
    var ringCounts = [2, 3, 4, 5];
    for (ring = 0; ring < 4; ring++) {
      for (i = 0; i < ringCounts[ring]; i++) {
        pos = placeInRing(ring);
        kind = pick(['rock', 'ice', 'lava', 'gas']);
        var reward = cfg.rings[ring].reward;
        bodies.push({
          id: 'body-' + (id++),
          kind: 'planetoid',
          subtype: kind,
          name: uniqueName(PLANET_NAMES),
          x: pos.x, y: pos.y,
          radius: 26 + rng() * 26 + ring * 4,
          ring: ring,
          risk: cfg.rings[ring].risk,
          luminite: 2 + Math.floor(rng() * 3) + reward,
          dataCores: rng() < 0.45 ? 1 : 0,
          lore: pick(LORE),
          probed: false,
          scanned: false
        });
      }
    }

    // 6 anomalies: pure lore + data cores, no mining.
    for (i = 0; i < 6; i++) {
      ring = 1 + Math.floor(rng() * 3);
      pos = placeInRing(ring);
      bodies.push({
        id: 'body-' + (id++),
        kind: 'anomaly',
        subtype: 'signal',
        name: uniqueName(ANOMALY_NAMES),
        x: pos.x, y: pos.y,
        radius: 18,
        ring: ring,
        risk: cfg.rings[ring].risk,
        luminite: 0,
        dataCores: 1 + Math.floor(rng() * 2),
        lore: pick(LORE),
        probed: false,
        scanned: false
      });
    }

    // 4 asteroid fields (hull hazard) and 2 radiation belts in the outer rings.
    for (i = 0; i < 4; i++) {
      pos = placeInRing(2 + Math.floor(rng() * 2));
      bodies.push({
        id: 'body-' + (id++),
        kind: 'asteroids',
        subtype: 'field',
        name: 'Asteroid Field ' + String.fromCharCode(65 + i),
        x: pos.x, y: pos.y,
        radius: 150 + rng() * 90,
        ring: 2,
        risk: 2,
        luminite: 0, dataCores: 0, lore: '',
        probed: false, scanned: false
      });
    }
    for (i = 0; i < 2; i++) {
      pos = placeInRing(3);
      bodies.push({
        id: 'body-' + (id++),
        kind: 'belt',
        subtype: 'radiation',
        name: 'Radiation Belt ' + (i + 1),
        x: pos.x, y: pos.y,
        radius: 190 + rng() * 60,
        ring: 3,
        risk: 3,
        luminite: 0, dataCores: 0, lore: '',
        probed: false, scanned: false
      });
    }

    // The Origin Beacon: the win target, at the sector edge.
    state.originBeacon = {
      id: 'origin-beacon',
      kind: 'beacon',
      subtype: 'origin',
      name: 'Origin Beacon',
      x: cfg.originBeaconPos.x, y: cfg.originBeaconPos.y,
      radius: 30,
      ring: 3,
      risk: 3,
      luminite: 0, dataCores: 0,
      lore: 'The first signal. Everything in this sector points back to it.',
      probed: false, scanned: false
    };
    bodies.push(state.originBeacon);

    state.bodies = bodies;
  }

  function bodyColor(body) {
    var p = cfg.palette;
    if (body.kind === 'anomaly') return '#ff8fd1';
    if (body.kind === 'beacon') return '#ffd166';
    if (body.kind === 'asteroids') return '#9aa5b1';
    if (body.kind === 'belt') return p.hazard;
    return { rock: p.planetRock, ice: p.planetIce, lava: p.planetLava, gas: p.planetGas }[body.subtype] || p.planetRock;
  }

  function drawBody(ctx, body, cam, now) {
    var sx = body.x - cam.x, sy = body.y - cam.y;
    if (sx < -body.radius - 200 || sx > cam.w + body.radius + 200 ||
        sy < -body.radius - 200 || sy > cam.h + body.radius + 200) return;
    var color = bodyColor(body);

    if (body.kind === 'asteroids') {
      ctx.save();
      ctx.strokeStyle = 'rgba(154, 165, 177, 0.5)';
      ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.arc(sx, sy, body.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(154, 165, 177, 0.8)';
      for (var i = 0; i < 26; i++) {
        var a = (i * 2.39996) % (Math.PI * 2);
        var d = (i * 37.7) % body.radius;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, 1.5 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (body.kind === 'belt') {
      var pulse = 0.10 + 0.06 * Math.sin(now / 300);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 82, 82, ' + pulse.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, body.radius, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 82, 82, 0.55)';
      ctx.setLineDash([10, 10]);
      ctx.beginPath(); ctx.arc(sx, sy, body.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      return;
    }

    // Planetoid / anomaly / beacon disc with a lit crescent.
    var grad = ctx.createRadialGradient(
      sx - body.radius * 0.35, sy - body.radius * 0.35, body.radius * 0.1,
      sx, sy, body.radius);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.08, color);
    grad.addColorStop(1, '#0a0e22');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(sx, sy, body.radius, 0, Math.PI * 2); ctx.fill();

    if (body.kind === 'planetoid' && body.subtype === 'gas') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, body.radius * 1.5, body.radius * 0.32, -0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    if (body.kind === 'planetoid' && body.subtype === 'lava') {
      ctx.strokeStyle = 'rgba(255, 180, 80, 0.7)';
      ctx.beginPath();
      ctx.arc(sx, sy, body.radius * 0.55, 0.3, 2.4);
      ctx.stroke();
    }

    // Discovery ring: unscanned bodies shimmer; scanned ones get a calm marker.
    if (!body.scanned) {
      var shimmer = 0.35 + 0.25 * Math.sin(now / 240 + body.x);
      ctx.strokeStyle = 'rgba(255, 209, 102, ' + shimmer.toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, body.radius + 8, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1;
    }

    // Label for nearby or scanned bodies.
    var dist = Math.hypot(state.ship.x - body.x, state.ship.y - body.y);
    if (body.scanned || dist < state.scanRange()) {
      ctx.fillStyle = cfg.palette.text;
      ctx.font = '12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(body.name, sx, sy - body.radius - 14);
      if (body.kind === 'planetoid' && !body.probed) {
        ctx.fillStyle = cfg.palette.textDim;
        ctx.font = '10px monospace';
        ctx.fillText('◈ ' + body.luminite + ' Luminite' + (body.dataCores ? ' · ' + body.dataCores + ' Data' : ''), sx, sy - body.radius - 2);
      }
    }
  }

  function drawHub(ctx, cam, now) {
    var sx = -cam.x, sy = -cam.y;
    var p = cfg.palette;
    ctx.save();
    // Docking ring.
    ctx.strokeStyle = p.hubRing;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(sx, sy, cfg.hubRadius + 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(sx, sy, cfg.hubDockRadius, 0, Math.PI * 2); ctx.stroke();
    // Station body: rotating spokes.
    ctx.translate(sx, sy);
    ctx.rotate(now / 9000);
    ctx.fillStyle = '#2b3a5e';
    ctx.beginPath(); ctx.arc(0, 0, cfg.hubRadius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = p.hubRing;
    ctx.lineWidth = 4;
    for (var i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(i * Math.PI / 2) * cfg.hubRadius, Math.sin(i * Math.PI / 2) * cfg.hubRadius);
      ctx.stroke();
    }
    ctx.rotate(-now / 9000);
    ctx.fillStyle = p.hubRing;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    ctx.fillStyle = p.text;
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SECTOR HUB', sx, sy - cfg.hubRadius - 26);
    ctx.fillStyle = p.textDim;
    ctx.font = '11px monospace';
    ctx.fillText('dock · refuel · sell · upgrade', sx, sy + cfg.hubRadius + 34);
  }

  function renderStellarBodies(ctx, cam, now) {
    // Backdrop: gradient, nebulas, stars (parallax-free, world-locked).
    var grad = ctx.createLinearGradient(0, 0, 0, cam.h);
    grad.addColorStop(0, cfg.palette.spaceTop);
    grad.addColorStop(1, cfg.palette.spaceBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cam.w, cam.h);

    var i, s;
    for (i = 0; i < state.nebulas.length; i++) {
      var n = state.nebulas[i];
      var nx = n.x - cam.x, ny = n.y - cam.y;
      if (nx < -n.r || nx > cam.w + n.r || ny < -n.r || ny > cam.h + n.r) continue;
      var ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, n.r);
      ng.addColorStop(0, n.tint);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.fillRect(nx - n.r, ny - n.r, n.r * 2, n.r * 2);
    }
    for (i = 0; i < state.stars.length; i++) {
      s = state.stars[i];
      var sx = s.x - cam.x, sy = s.y - cam.y;
      if (sx < 0 || sx > cam.w || sy < 0 || sy > cam.h) continue;
      var tw = 0.5 + 0.5 * Math.sin(now / 700 + s.tw);
      ctx.globalAlpha = 0.35 + 0.65 * tw;
      ctx.fillStyle = s.tint;
      ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawHub(ctx, cam, now);
    for (i = 0; i < state.bodies.length; i++) drawBody(ctx, state.bodies[i], cam, now);
  }

  // Nearest body the ship can probe right now (within probe range, not yet probed).
  function nearestProbeable() {
    var best = null, bestD = Infinity;
    for (var i = 0; i < state.bodies.length; i++) {
      var b = state.bodies[i];
      if (b.probed || (b.kind !== 'planetoid' && b.kind !== 'anomaly' && b.kind !== 'beacon')) continue;
      var d = Math.hypot(state.ship.x - b.x, state.ship.y - b.y) - b.radius;
      if (d < cfg.probeRange && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }

  function nearestBody() {
    var best = null, bestD = Infinity;
    for (var i = 0; i < state.bodies.length; i++) {
      var b = state.bodies[i];
      var d = Math.hypot(state.ship.x - b.x, state.ship.y - b.y);
      if (d < bestD) { best = b; bestD = d; }
    }
    return { body: best, dist: bestD };
  }

  window.VOIDSEEKER_PLANETS = {
    generateBackdrop: generateBackdrop,
    generateSectorMap: generateSectorMap,
    renderStellarBodies: renderStellarBodies,
    nearestProbeable: nearestProbeable,
    nearestBody: nearestBody,
    bodyColor: bodyColor,
    ringFor: ringFor
  };
})();
