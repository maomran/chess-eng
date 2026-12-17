// Chess clock for over-the-board games: the phone lies beside the board and each player taps
// their half of the screen after moving. The top half is upside down for the player opposite
// (side by side in landscape). A click sounds on every press, and a softer tick for every
// 10 seconds the player to move goes without pressing.

const SETTINGS_KEY = 'bestmove.clock.v1';
const REMINDER_MS = 10000;
const PRESETS = [
  [1, 0], [3, 0], [3, 2], [5, 0], [5, 3], [10, 0], [10, 5], [15, 10], [30, 0], [60, 0],
];

const $ = (id) => document.getElementById(id);

const settings = { minutes: 5, increment: 0, sound: true, reminder: true, ignoreSilent: true };
const clock = {
  time: [0, 0],      // ms left: [top, bottom]
  moves: [0, 0],
  active: null,      // whose clock is running (0 top, 1 bottom), null before the first press
  running: false,
  flagged: null,
  last: 0,           // performance.now() of the last tick
  turnElapsed: 0,    // ms the player to move has used this turn (pauses excluded)
  nextReminder: REMINDER_MS,
};
let onTrack = () => {};
let onClose = () => {};
let raf = 0;
let wakeLock = null;

// ---------- sound ----------

let audio = null;

// iOS only allows audio after a tap, so the context is made on the first press.
function unlockAudio() {
  // Must start before the audio context is created/resumed, inside the same tap.
  if (settings.sound && settings.ignoreSilent) playThroughSilentSwitch();
  else allowSilentSwitch();
  if (!audio) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audio = new Ctx();
  }
  if (audio?.state === 'suspended') audio.resume();
}

// iPhones mute web sounds when the ring/silent switch is on silent, because they count as
// background effects. Two ways round it: the Audio Session API (iOS 17+) marks the page's sound
// as playback, and on older iOS a silent looping <audio> element makes the page count as a
// media player, which also lets the clock's Web Audio beeps through. Both start on a tap.
let silentLoop = null;

function silentWavUrl() {
  const rate = 8000;
  const samples = rate / 2; // half a second of 8-bit silence
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const text = (off, str) => [...str].forEach((c, i) => v.setUint8(off + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + samples, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  text(36, 'data'); v.setUint32(40, samples, true);
  new Uint8Array(buf, 44).fill(128); // 128 = silence for 8-bit audio
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function playThroughSilentSwitch() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
  if (!silentLoop) {
    silentLoop = document.createElement('audio');
    silentLoop.src = silentWavUrl();
    silentLoop.loop = true;
    silentLoop.setAttribute('playsinline', '');
    silentLoop.setAttribute('x-webkit-airplay', 'deny');
  }
  if (silentLoop.paused) silentLoop.play().catch(() => {});
}

function allowSilentSwitch() {
  silentLoop?.pause();
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* unsupported */ }
}

function beep(freq, ms, volume, type = 'sine', at = 0) {
  if (!settings.sound || !audio) return;
  // iOS can suspend or interrupt the audio context while nothing is playing; wake it up.
  if (audio.state !== 'running') audio.resume().catch(() => {});
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + ms / 1000 + 0.02);
}

const sounds = {
  press: () => beep(1150, 70, 0.45, 'triangle'),
  // A softer, lower "tick-tick" than the press click, but loud enough for a phone speaker.
  reminder: () => [0, 0.16].forEach((at) => beep(880, 90, 0.22, 'triangle', at)),
  flag: () => [0, 0.3, 0.6].forEach((at) => beep(660, 220, 0.5, 'square', at)),
};

// ---------- screen wake lock ----------

async function keepAwake() {
  try {
    if ('wakeLock' in navigator && !wakeLock && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch { /* not supported or refused: the screen may dim */ }
}

function allowSleep() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

// ---------- clock logic ----------

function reset() {
  const base = Math.round(settings.minutes * 60000);
  Object.assign(clock, {
    time: [base, base], moves: [0, 0], active: null, running: false, flagged: null,
    turnElapsed: 0, nextReminder: REMINDER_MS,
  });
  render();
}

function startTurn(side) {
  clock.active = side;
  clock.turnElapsed = 0;
  clock.nextReminder = REMINDER_MS;
  clock.last = performance.now();
}

function press(side) {
  unlockAudio();
  if (clock.flagged !== null) return;
  if (clock.active === null) {
    // First press: like a real clock, the player who doesn't move first starts the other clock.
    sounds.press();
    clock.running = true;
    startTurn(1 - side);
    onTrack('clock-start');
    loop();
  } else if (clock.active === side && clock.running) {
    sounds.press();
    clock.time[side] += settings.increment * 1000;
    clock.moves[side]++;
    startTurn(1 - side);
  }
  render();
}

function tick() {
  if (!clock.running || clock.active === null) return;
  const now = performance.now();
  const dt = now - clock.last;
  clock.last = now;
  const a = clock.active;
  clock.time[a] -= dt;
  clock.turnElapsed += dt;
  if (clock.time[a] <= 0) {
    clock.time[a] = 0;
    clock.running = false;
    clock.flagged = a;
    sounds.flag();
    return;
  }
  if (clock.turnElapsed >= clock.nextReminder) {
    if (settings.reminder) {
      sounds.reminder();
      pulse(clock.active);
    }
    // One tick even if the phone slept through several 10 s marks.
    clock.nextReminder = (Math.floor(clock.turnElapsed / REMINDER_MS) + 1) * REMINDER_MS;
  }
}

// Briefly flashes a player's half, so the 10 s reminder is visible too.
function pulse(side) {
  const el = $(side === 0 ? 'clockTop' : 'clockBottom');
  el.classList.remove('pulse');
  void el.offsetWidth; // restart the animation
  el.classList.add('pulse');
}

function loop() {
  cancelAnimationFrame(raf);
  const frame = () => {
    tick();
    render();
    if (clock.running) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

function togglePause() {
  if (clock.active === null || clock.flagged !== null) return;
  clock.running = !clock.running;
  if (clock.running) {
    clock.last = performance.now();
    loop();
  }
  render();
}

// ---------- rendering ----------

function format(ms) {
  if (ms < 20000) return (Math.floor(ms / 100) / 10).toFixed(1); // tenths when time is short
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function render() {
  for (const [i, id] of [[0, 'clockTop'], [1, 'clockBottom']]) {
    const el = $(id);
    el.querySelector('.clock-time').textContent = format(clock.time[i]);
    let hint = `Moves: ${clock.moves[i]}`;
    if (clock.active === null) hint = 'Tap to start the other clock';
    else if (clock.flagged === i) hint = 'Time is up';
    else if (clock.flagged !== null) hint = 'Wins on time';
    el.querySelector('.clock-hint').textContent = hint;
    el.classList.toggle('active', clock.active === i && clock.flagged === null);
    el.classList.toggle('low', clock.active === i && clock.time[i] < 10000);
    el.classList.toggle('flagged', clock.flagged === i);
  }
  const pause = $('clockPause');
  pause.textContent = clock.running || clock.active === null ? '⏸' : '▶';
  pause.disabled = clock.active === null || clock.flagged !== null;
  $('clockRun').classList.toggle('paused', !clock.running && clock.active !== null && clock.flagged === null);
  $('clockSound').textContent = settings.sound ? '🔊' : '🔇';
}

// ---------- setup screen ----------

function loadSettings() {
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));
  } catch { /* keep defaults */ }
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* not saved */ }
}

function renderSetup() {
  $('clockMinutes').value = settings.minutes;
  $('clockIncrement').value = settings.increment;
  $('clockReminder').checked = settings.reminder;
  $('clockIgnoreSilent').checked = settings.ignoreSilent;
  for (const b of $('clockPresets').children) {
    b.classList.toggle('on', +b.dataset.m === settings.minutes && +b.dataset.i === settings.increment);
  }
}

function readSetup() {
  settings.minutes = Math.min(600, Math.max(0.1, parseFloat($('clockMinutes').value) || 5));
  settings.increment = Math.min(600, Math.max(0, parseInt($('clockIncrement').value, 10) || 0));
  settings.reminder = $('clockReminder').checked;
  settings.ignoreSilent = $('clockIgnoreSilent').checked;
  saveSettings();
}

function showSetup() {
  if (clock.running) togglePause();
  renderSetup();
  $('clockSetup').classList.remove('hidden');
  $('clockRun').classList.add('hidden');
}

function showRun() {
  readSetup();
  reset();
  $('clockSetup').classList.add('hidden');
  $('clockRun').classList.remove('hidden');
  keepAwake();
}

export function openClock() {
  $('clockView').classList.remove('hidden');
  showSetup();
}

function closeClock() {
  clock.running = false;
  cancelAnimationFrame(raf);
  allowSleep();
  allowSilentSwitch();
  $('clockView').classList.add('hidden');
  onClose();
}

export function initClock({ track, close } = {}) {
  if (track) onTrack = track;
  if (close) onClose = close;
  loadSettings();
  $('clockPresets').innerHTML = PRESETS.map(([m, i]) =>
    `<button data-m="${m}" data-i="${i}">${i ? `${m} | ${i}` : `${m} min`}</button>`).join('');
  $('clockPresets').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    settings.minutes = +b.dataset.m;
    settings.increment = +b.dataset.i;
    renderSetup();
  });
  for (const id of ['clockMinutes', 'clockIncrement']) {
    $(id).addEventListener('input', () => { readSetup(); renderSetup(); });
  }
  $('clockStart').addEventListener('click', () => { showRun(); unlockAudio(); });
  $('clockClose').addEventListener('click', closeClock);

  // pointerdown reacts instantly (no click delay), which matters when time is short.
  $('clockTop').addEventListener('pointerdown', (e) => { e.preventDefault(); press(0); });
  $('clockBottom').addEventListener('pointerdown', (e) => { e.preventDefault(); press(1); });
  $('clockPause').addEventListener('click', togglePause);
  $('clockReset').addEventListener('click', () => {
    if (clock.active === null || confirm('Reset both clocks?')) reset();
  });
  $('clockSound').addEventListener('click', () => {
    settings.sound = !settings.sound;
    saveSettings();
    unlockAudio();
    render();
  });
  $('clockSettings').addEventListener('click', showSetup);
  $('clockExit').addEventListener('click', () => {
    if (clock.active === null || clock.flagged !== null || confirm('Leave the clock? The game time will be lost.')) closeClock();
  });
  document.addEventListener('visibilitychange', () => {
    // Don't keep "playing" in the background (it would show in the lock screen's media controls);
    // the next tap on the clock starts it again.
    if (document.visibilityState === 'hidden') silentLoop?.pause();
    else if (!$('clockView').classList.contains('hidden') && !$('clockRun').classList.contains('hidden')) keepAwake();
  });
  render();
}
