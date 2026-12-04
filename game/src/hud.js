// Voidseeker: The Stellar Fringe — HUD, log, minimap and overlays.
// One job: everything the player reads (bars, counters, log drawer, maps, panels).

(function () {
  'use strict';

  var cfg = window.VOIDSEEKER_CONFIG;
  var state = window.VOIDSEEKER_STATE;

  var els = {};
  var minimapCtx = null;

  function el(id) { return document.getElementById(id); }

  function buildHud() {
    els.fuelBar = el('fuel-bar');
    els.fuelText = el('fuel-text');
    els.hullBar = el('hull-bar');
    els.hullText = el('hull-text');
    els.credits = el('res-credits');
    els.luminite = el('res-luminite');
    els.dataCores = el('res-data');
    els.logList = el('log-list');
    els.logDrawer = el('log-drawer');
    els.message = el('flash-message');
    els.probePanel = el('probe-panel');
    els.probeLabel = el('probe-label');
    els.probeBar = el('probe-bar');
    els.mapOverlay = el('map-overlay');
    els.mapCanvas = el('map-canvas');
    els.dockPanel = el('dock-panel');
    els.objectives = el('objectives');
    els.screen = el('screen-overlay');
    els.screenTitle = el('screen-title');
    els.screenBody = el('screen-body');
    els.screenHint = el('screen-hint');
    var mm = el('minimap');
    if (mm) minimapCtx = mm.getContext('2d');
  }

  function barColor(frac) {
    if (frac > 0.5) return '#69f0ae';
    if (frac > 0.25) return '#ffd166';
    return '#ff5252';
  }

  function renderHUD() {
    var fuelMax = state.fuelMax();
    var fuelFrac = state.fuel / fuelMax;
    els.fuelBar.style.width = (fuelFrac * 100).toFixed(1) + '%';
    els.fuelBar.style.background = barColor(fuelFrac);
    els.fuelText.textContent = 'FUEL ' + Math.ceil(state.fuel) + ' / ' + fuelMax;

    var hullFrac = state.hull / cfg.hullMax;
    els.hullBar.style.width = (hullFrac * 100).toFixed(1) + '%';
    els.hullBar.style.background = barColor(hullFrac);
    els.hullText.textContent = 'HULL ' + Math.ceil(state.hull) + ' / ' + cfg.hullMax;

    els.credits.textContent = '◈ ' + state.credits + ' CR';
    els.luminite.textContent = '◆ ' + state.luminite + ' Luminite';
    els.dataCores.textContent = '▣ ' + state.dataCores + ' Data Cores';

    if (state.messageTimer > 0) {
      els.message.textContent = state.message;
      els.message.style.opacity = '1';
    } else {
      els.message.style.opacity = '0';
    }
  }

  var lastLogCount = -1;
  function renderDiscoveryLog() {
    if (state.log.length === lastLogCount) return;
    lastLogCount = state.log.length;
    var html = '';
    var start = Math.max(0, state.log.length - 8);
    for (var i = start; i < state.log.length; i++) {
      var entry = state.log[i];
      var cls = entry.kind === 'discovery' ? 'log-discovery' : entry.kind === 'warn' ? 'log-warn' : '';
      html += '<div class="log-line ' + cls + '">' + escapeHtml(entry.text) + '</div>';
    }
    els.logList.innerHTML = html;
    els.logList.scrollTop = els.logList.scrollHeight;
  }

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function renderObjectives() {
    var html = '';
    for (var i = 0; i < state.objectives.length; i++) {
      var done = state.objectiveDone[i];
      html += '<div class="objective' + (done ? ' done' : '') + '">' +
        (done ? '✓ ' : '○ ') + escapeHtml(state.objectives[i]) + '</div>';
    }
    els.objectives.innerHTML = html;
  }

  function drawMinimap() {
    if (!minimapCtx) return;
    var ctx = minimapCtx;
    var size = 150;
    var scale = size / (cfg.sectorHalf * 2);
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(5, 8, 22, 0.7)';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.4)';
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);

    function toMap(x, y) {
      return { x: (x + cfg.sectorHalf) * scale, y: (y + cfg.sectorHalf) * scale };
    }
    var i, b, m;
    for (i = 0; i < state.bodies.length; i++) {
      b = state.bodies[i];
      m = toMap(b.x, b.y);
      if (b.kind === 'planetoid') ctx.fillStyle = '#a8dadc';
      else if (b.kind === 'anomaly') ctx.fillStyle = '#ff8fd1';
      else if (b.kind === 'beacon') ctx.fillStyle = '#ffd166';
      else if (b.kind === 'belt') ctx.fillStyle = 'rgba(255, 82, 82, 0.7)';
      else ctx.fillStyle = '#9aa5b1';
      ctx.beginPath();
      ctx.arc(m.x, m.y, b.kind === 'beacon' ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hub.
    m = toMap(0, 0);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(m.x, m.y, 4, 0, Math.PI * 2); ctx.fill();
    // Ship.
    m = toMap(state.ship.x, state.ship.y);
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath(); ctx.arc(m.x, m.y, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#00e5ff';
    ctx.beginPath(); ctx.arc(m.x, m.y, 6, 0, Math.PI * 2); ctx.stroke();
  }

  // Tactical sector map: full overlay, node network with risk/reward markers.
  // Labels are collision-checked so none print on top of another.
  function renderSectorMap() {
    if (!state.mapOpen) { els.mapOverlay.style.display = 'none'; return; }
    els.mapOverlay.style.display = 'block';
    var canvas = els.mapCanvas;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var scale = Math.min(w, h) / (cfg.sectorHalf * 2 + 200);
    var cx = w / 2, cy = h / 2;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#050816';
    ctx.fillRect(0, 0, w, h);

    // Label manager: draw a label only if its box does not hit one already drawn.
    var drawnLabels = [];
    function labelFits(x, y, textW, textH) {
      for (var k = 0; k < drawnLabels.length; k++) {
        var b = drawnLabels[k];
        if (x < b.x + b.w + 6 && x + textW > b.x - 6 && y < b.y + b.h + 4 && y + textH > b.y - 4) return false;
      }
      return true;
    }
    function drawLabel(x, y, text, color) {
      ctx.font = '11px monospace';
      var tw = ctx.measureText(text).width;
      if (!labelFits(x, y - 9, tw, 12)) return false;
      drawnLabels.push({ x: x, y: y - 9, w: tw, h: 12 });
      ctx.fillStyle = color || '#dfe9ff';
      ctx.textAlign = 'left';
      ctx.fillText(text, x, y);
      return true;
    }

    // Ring guides, labelled at the left of each circle (never under the centred ship label).
    // Reserve the ship label's box first, so a ring label never prints under it.
    var shipM0 = toMap(state.ship.x, state.ship.y);
    ctx.font = 'bold 12px monospace';
    var shipText0 = 'AETHELGARD EXPLORER';
    var shipW0 = ctx.measureText(shipText0).width;
    drawnLabels.push({ x: shipM0.x - shipW0 / 2 - 4, y: shipM0.y - 24 - 11, w: shipW0 + 8, h: 16 });
    var r;
    for (r = 0; r < cfg.rings.length; r++) {
      ctx.strokeStyle = r === 0 ? 'rgba(105, 240, 174, 0.25)' : r === 3 ? 'rgba(255, 82, 82, 0.3)' : 'rgba(143, 163, 200, 0.2)';
      ctx.beginPath();
      ctx.arc(cx, cy, cfg.rings[r].max * scale, 0, Math.PI * 2);
      ctx.stroke();
      var ringText = 'RING ' + (r + 1) + (r === 3 ? ' · FRINGE' : '');
      ctx.font = '11px monospace';
      var ringW = ctx.measureText(ringText).width;
      drawLabel(cx - cfg.rings[r].max * scale - 6 - ringW, cy + 4,
        ringText, 'rgba(143, 163, 200, 0.8)');
    }

    function toMap(x, y) { return { x: cx + x * scale, y: cy + y * scale }; }
    var i, b, m;
    // Reserve the ship label's box first, so no body label prints under it.
    var shipM = toMap(state.ship.x, state.ship.y);
    ctx.font = 'bold 12px monospace';
    var shipText = 'AETHELGARD EXPLORER';
    var shipW = ctx.measureText(shipText).width;
    var shipLabelX = shipM.x - shipW / 2, shipLabelY = shipM.y - 24;
    drawnLabels.push({ x: shipLabelX - 4, y: shipLabelY - 11, w: shipW + 8, h: 16 });
    // Links from the Hub outward, showing the route network.
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.18)';
    ctx.lineWidth = 1;
    for (i = 0; i < state.bodies.length; i++) {
      b = state.bodies[i];
      if (b.kind !== 'planetoid' && b.kind !== 'anomaly' && b.kind !== 'beacon') continue;
      m = toMap(b.x, b.y);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(m.x, m.y); ctx.stroke();
    }
    for (i = 0; i < state.bodies.length; i++) {
      b = state.bodies[i];
      m = toMap(b.x, b.y);
      var color = '#a8dadc';
      if (b.kind === 'anomaly') color = '#ff8fd1';
      if (b.kind === 'beacon') color = '#ffd166';
      if (b.kind === 'belt') color = '#ff5252';
      if (b.kind === 'asteroids') color = '#9aa5b1';
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, b.kind === 'beacon' ? 8 : b.kind === 'planetoid' ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (b.probed) {
        ctx.strokeStyle = '#69f0ae';
        ctx.beginPath(); ctx.arc(m.x, m.y, 8, 0, Math.PI * 2); ctx.stroke();
      }
      // Labels only for scanned bodies and the beacon; collisions are skipped.
      if (b.kind === 'planetoid' || b.kind === 'anomaly' || b.kind === 'beacon') {
        if (b.scanned || b.kind === 'beacon') {
          var label = b.name + (b.probed ? ' ✓' : b.kind === 'planetoid' ? ' · ◈' + b.luminite : '');
          if (b.kind === 'beacon') label += ' · RISK 3 · WIN';
          else label += ' · RISK ' + b.risk;
          drawLabel(m.x + 9, m.y + 4, label);
        }
      }
    }
    // Ship marker + label, drawn last so it wins any collision.
    m = toMap(state.ship.x, state.ship.y);
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.moveTo(m.x, m.y - 7); ctx.lineTo(m.x + 5, m.y + 5); ctx.lineTo(m.x - 5, m.y + 5);
    ctx.closePath(); ctx.fill();
    ctx.font = 'bold 12px monospace';
    ctx.fillStyle = 'rgba(5, 8, 22, 0.85)';
    ctx.fillRect(shipLabelX - 4, shipLabelY - 11, shipW + 8, 16);
    ctx.fillStyle = '#dfe9ff';
    ctx.textAlign = 'left';
    ctx.fillText(shipText, shipLabelX, shipLabelY);

    ctx.fillStyle = '#8fa3c8';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('TACTICAL SECTOR MAP — click a node to set a waypoint · M / Esc to close', 14, h - 12);
  }

  function renderProbePanel() {
    if (!state.probe) { els.probePanel.style.display = 'none'; return; }
    els.probePanel.style.display = 'block';
    els.probeLabel.textContent = 'PROBING ' + state.probe.body.name.toUpperCase() + ' — ' +
      (state.probe.body.kind === 'anomaly' ? 'decoding signal…' : state.probe.body.kind === 'beacon' ? 'recovering Origin Beacon…' : 'extracting Luminite…');
    els.probeBar.style.width = (state.probe.progress * 100).toFixed(0) + '%';
  }

  function renderDockPanel(docked) {
    if (!docked || state.phase !== 'flying') { els.dockPanel.style.display = 'none'; return; }
    els.dockPanel.style.display = 'block';
    var fuelMax = state.fuelMax();
    var fuelNeed = Math.ceil(fuelMax - state.fuel);
    var fuelCost = Math.ceil(fuelNeed * cfg.refuelPricePerUnit);
    var hullNeed = Math.ceil(cfg.hullMax - state.hull);
    var hullCost = Math.ceil(hullNeed * cfg.repairPricePerUnit);
    var lumValue = state.luminite * cfg.luminitePrice;
    var dataValue = state.dataCores * cfg.dataPrice;
    el('dock-fuel').textContent = 'Refuel ' + fuelNeed + ' units — ' + fuelCost + ' CR [F]';
    el('dock-repair').textContent = 'Repair hull ' + hullNeed + ' pts — ' + hullCost + ' CR [R]';
    el('dock-sell').textContent = 'Sell cargo: ' + state.luminite + ' Luminite + ' + state.dataCores + ' Data = ' + (lumValue + dataValue) + ' CR [C]';
    el('dock-upgrades').innerHTML =
      'Upgrades — [1] Fuel Tank Lv ' + state.upgrades.fuelTank + ' (' + cfg.upgradeFuelTankCost + ' CR) · ' +
      '[2] Scanner Lv ' + state.upgrades.scanner + ' (' + cfg.upgradeScannerCost + ' CR) · ' +
      '[3] Shield Lv ' + state.upgrades.shield + ' (' + cfg.upgradeShieldCost + ' CR)';
    el('dock-status').textContent = state.beaconRecovered
      ? 'ORIGIN BEACON ABOARD — dock to complete the mission!'
      : 'Credits: ' + state.credits + ' CR';
  }

  function showScreen(title, body, hint) {
    els.screen.style.display = 'flex';
    els.screenTitle.textContent = title;
    els.screenBody.innerHTML = body;
    els.screenHint.textContent = hint;
  }

  function hideScreen() { els.screen.style.display = 'none'; }

  window.VOIDSEEKER_HUD = {
    buildHud: buildHud,
    renderHUD: renderHUD,
    renderDiscoveryLog: renderDiscoveryLog,
    renderObjectives: renderObjectives,
    drawMinimap: drawMinimap,
    renderSectorMap: renderSectorMap,
    renderProbePanel: renderProbePanel,
    renderDockPanel: renderDockPanel,
    showScreen: showScreen,
    hideScreen: hideScreen
  };
})();
