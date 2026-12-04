// Voidseeker: The Stellar Fringe — ship physics and rendering.
// One job: how the Aethelgard Explorer moves (inertia, thrust, drag) and how it looks.

(function () {
  'use strict';

  var cfg = window.VOIDSEEKER_CONFIG;
  var state = window.VOIDSEEKER_STATE;

  function applyThrust(dt) {
    var ship = state.ship;
    if (ship.thrusting && state.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * cfg.thrustAccel * dt;
      ship.vy += Math.sin(ship.angle) * cfg.thrustAccel * dt;
      state.fuel = Math.max(0, state.fuel - cfg.fuelBurnThrust * dt);
    }
    if (ship.reversing && state.fuel > 0) {
      ship.vx -= Math.cos(ship.angle) * cfg.reverseAccel * dt;
      ship.vy -= Math.sin(ship.angle) * cfg.reverseAccel * dt;
      state.fuel = Math.max(0, state.fuel - cfg.fuelBurnThrust * 0.6 * dt);
    }
  }

  function updateShipPhysics(dt) {
    var ship = state.ship;
    ship.angle += ship.turning * cfg.turnRate * dt;

    applyThrust(dt);

    // Exponential drag keeps drift readable without killing momentum.
    var damp = Math.exp(-cfg.drag * dt);
    ship.vx *= damp;
    ship.vy *= damp;

    // Cap speed.
    var speed = Math.hypot(ship.vx, ship.vy);
    if (speed > cfg.maxSpeed) {
      ship.vx = ship.vx / speed * cfg.maxSpeed;
      ship.vy = ship.vy / speed * cfg.maxSpeed;
    }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // Soft sector wall: push back gently, never hard-stop.
    var half = cfg.sectorHalf;
    if (ship.x < -half) { ship.x = -half; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > half) { ship.x = half; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < -half) { ship.y = -half; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > half) { ship.y = half; ship.vy = -Math.abs(ship.vy) * 0.4; }

    // Engine trail: keep the last positions for the flame ribbon.
    ship.trail.push({ x: ship.x, y: ship.y });
    if (ship.trail.length > cfg.trailLength) ship.trail.shift();
  }

  function renderShip(ctx, cam) {
    var ship = state.ship;
    var sx = ship.x - cam.x, sy = ship.y - cam.y;
    var p = cfg.palette;

    // Trail ribbon.
    if (ship.trail.length > 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ship.trail[0].x - cam.x, ship.trail[0].y - cam.y);
      for (var i = 1; i < ship.trail.length; i++) {
        ctx.lineTo(ship.trail[i].x - cam.x, ship.trail[i].y - cam.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    ctx.scale(1.4, 1.4);

    // Thrust flame (visible only while burning).
    if (ship.thrusting && state.fuel > 0) {
      var flick = 14 + Math.random() * 10;
      var flame = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
      flame.addColorStop(0, p.thrustCore);
      flame.addColorStop(1, 'rgba(255, 179, 71, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }

    // Hull: a sleek dart silhouette with a cyan spine.
    ctx.shadowColor = p.shipGlow;
    ctx.shadowBlur = 14;
    ctx.fillStyle = p.shipHull;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-7, -4);
    ctx.lineTo(-7, 4);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = p.shipAccent;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-6, -3.5);
    ctx.lineTo(-6, 3.5);
    ctx.closePath();
    ctx.fill();
    // Cockpit dot.
    ctx.fillStyle = '#0b1030';
    ctx.beginPath();
    ctx.arc(7, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Docking check: close to the Hub and nearly stopped.
  function isDocked() {
    var d = Math.hypot(state.ship.x, state.ship.y);
    var speed = Math.hypot(state.ship.vx, state.ship.vy);
    return d < cfg.hubDockRadius && speed < 40;
  }

  window.VOIDSEEKER_SHIP = {
    updateShipPhysics: updateShipPhysics,
    renderShip: renderShip,
    applyThrust: applyThrust,
    isDocked: isDocked
  };
})();
