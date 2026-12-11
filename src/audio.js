'use strict';

let audio;
let musicStep = 0;
let nextMusicNote = 0;
const playingNotes = new Set();
const soundTimes = new Map();
let noiseBuffer;
let activeVoices = 0;
const battleNotes = [0, 7, 3, 10, 0, 7, 5, 3];
const bossNotes = [0, 0, 7, 0, 3, 10, 7, 3];
const soundEffects = {
  fire: ['triangle', 510, 160, 0.075, 0.06],
  shotgun: ['sawtooth', 180, 48, 0.14, 0.075],
  rail: ['triangle', 920, 75, 0.19, 0.09],
  cryo: ['sine', 870, 340, 0.13, 0.085],
  plasma: ['sawtooth', 210, 77, 0.17, 0.07],
  arc: ['square', 710, 240, 0.1, 0.035],
  beam: ['sine', 310, 260, 0.12, 0.032],
  grenade: ['triangle', 235, 82, 0.17, 0.09],
  homing: ['triangle', 220, 400, 0.12, 0.065],
  dash: ['triangle', 170, 660, 0.15, 0.09],
  explosion: ['triangle', 125, 34, 0.14, 0.105],
  hit: ['sawtooth', 290, 66, 0.16, 0.09],
  boss: ['triangle', 62, 155, 0.65, 0.15],
  laser: ['sawtooth', 380, 100, 0.22, 0.075],
  clear: ['sine', 440, 880, 0.25, 0.11]
};

function enableAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!settings.sound || !Audio) return;
  try {
    audio ??= new Audio();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {
    // Gameplay works on browsers without audio output.
  }
}

function playSound(effect, x) {
  if (!settings.sound || !settings.volume || audio?.state !== 'running') return;
  const [type, start, end, duration, volume] = soundEffects[effect];
  const now = audio.currentTime;
  const minimumGap = effect === 'explosion' ? 0.045 : 0.025;
  if (activeVoices >= 16 || now - (soundTimes.get(effect) ?? -Infinity) < minimumGap) return;
  soundTimes.set(effect, now);
  activeVoices++;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(start, now);
  oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
  gain.gain.setValueAtTime(volume * settings.volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  let output = audio.destination;
  if (Number.isFinite(x) && audio.createStereoPanner) {
    const panner = audio.createStereoPanner();
    const relative = (x - arenaBounds.left) / (arenaBounds.right - arenaBounds.left);
    panner.pan.value = Math.max(-1, Math.min(1, relative * 2 - 1)) * 0.82;
    panner.connect(audio.destination);
    output = panner;
  }
  oscillator.connect(gain).connect(output);
  oscillator.onended = () => {
    activeVoices--;
    oscillator.disconnect();
    gain.disconnect();
    if (output !== audio.destination) output.disconnect();
  };
  if (effect === 'explosion') playExplosionNoise(now, duration, output);
  oscillator.start();
  oscillator.stop(now + duration);
}

function playExplosionNoise(now, duration, output) {
  if (!noiseBuffer) {
    noiseBuffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.18), audio.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const noise = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  noise.buffer = noiseBuffer;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1750, now);
  filter.frequency.exponentialRampToValueAtTime(180, now + duration);
  gain.gain.setValueAtTime(0.21 * settings.volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  noise.connect(filter).connect(gain).connect(output);
  noise.onended = () => {
    noise.disconnect();
    filter.disconnect();
    gain.disconnect();
  };
  noise.start(now);
  noise.stop(now + duration);
}

function playWaveChord() {
  if (!settings.sound || !settings.volume || audio?.state !== 'running') return;
  const now = audio.currentTime + 0.02;
  for (const step of [12, 19, 24]) scheduleMusicNote(now, 0.53, step, false, 0.028);
}

function updateMusic(active) {
  if (!active || !settings.sound || !settings.volume || audio?.state !== 'running') {
    for (const note of playingNotes) note.stop();
    playingNotes.clear();
    nextMusicNote = 0;
    return;
  }
  const now = audio.currentTime;
  const lookahead = 0.15;
  if (nextMusicNote >= now + lookahead) return;
  const boss = enemies.some((enemy) => enemy.type === 'boss');
  const arrangement = boss ? bossNotes : battleNotes;
  const interval = boss ? 0.21 : 0.43;
  if (nextMusicNote === 0) nextMusicNote = now + 0.025;
  if (nextMusicNote < now) {
    const skipped = Math.ceil((now - nextMusicNote) / interval);
    musicStep += skipped;
    nextMusicNote += skipped * interval;
  }
  while (nextMusicNote < now + lookahead) {
    const note = arrangement[musicStep % arrangement.length];
    scheduleMusicNote(nextMusicNote, interval, note, boss);
    if (enemies.length >= 13 && musicStep % 2 === 0) {
      scheduleMusicNote(nextMusicNote + interval * 0.42, interval * 0.55, note + 19, boss, 0.019);
    }
    musicStep++;
    nextMusicNote += interval;
  }
}

function scheduleMusicNote(when, interval, semitone, boss, volume = boss ? 0.048 : 0.034) {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = boss ? 'triangle' : 'sine';
  oscillator.frequency.value = (boss ? 55 : 82.4) * 2 ** (semitone / 12);
  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(volume * settings.volume, when + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, when + interval * 0.93);
  oscillator.connect(gain).connect(audio.destination);
  playingNotes.add(oscillator);
  oscillator.onended = () => {
    playingNotes.delete(oscillator);
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(when);
  oscillator.stop(when + interval);
}

