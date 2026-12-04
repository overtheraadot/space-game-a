// Voidseeker: The Stellar Fringe — procedural Web Audio sound effects.
// One job: all sound, synthesised live, no audio files.

(function () {
  'use strict';

  var ctx = null;
  var thrustNodes = null;

  function ensureContext() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function unlockAudio() {
    var c = ensureContext();
    if (c && c.state === 'suspended') c.resume();
  }

  // Short blip: a sine ping that falls in pitch (scanner answer).
  function playPing(freq) {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq || 880, t);
    osc.frequency.exponentialRampToValueAtTime((freq || 880) * 0.5, t + 0.35);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t); osc.stop(t + 0.42);
  }

  // Discovery chime: two-note major lift.
  function playDiscovery() {
    var c = ensureContext();
    if (!c) return;
    [523.25, 783.99].forEach(function (freq, i) {
      var t = c.currentTime + i * 0.12;
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      osc.connect(gain); gain.connect(c.destination);
      osc.start(t); osc.stop(t + 0.62);
    });
  }

  // Warp whoosh: filtered noise sweep.
  function playWarp() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    var len = Math.floor(c.sampleRate * 0.7);
    var buffer = c.createBuffer(1, len, c.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buffer;
    var filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(3200, t + 0.6);
    var gain = c.createGain();
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    src.connect(filter); filter.connect(gain); gain.connect(c.destination);
    src.start(t);
  }

  // Continuous thrust rumble, started/stopped by the engine.
  function startThrust() {
    var c = ensureContext();
    if (!c || thrustNodes) return;
    var osc = c.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    var filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 240;
    var gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.07, c.currentTime + 0.1);
    osc.connect(filter); filter.connect(gain); gain.connect(c.destination);
    osc.start();
    thrustNodes = { osc: osc, gain: gain };
  }

  function stopThrust() {
    if (!thrustNodes || !ctx) return;
    var nodes = thrustNodes;
    thrustNodes = null;
    nodes.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
    setTimeout(function () { try { nodes.osc.stop(); } catch (e) {} }, 200);
  }

  // Low warning thud when the hull takes a hit.
  function playHit() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    var osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.18);
    var gain = c.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t); osc.stop(t + 0.22);
  }

  window.VOIDSEEKER_AUDIO = {
    unlockAudio: unlockAudio,
    playPing: playPing,
    playDiscovery: playDiscovery,
    playWarp: playWarp,
    startThrust: startThrust,
    stopThrust: stopThrust,
    playHit: playHit
  };
})();
