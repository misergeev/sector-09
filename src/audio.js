import { state } from './state.js';
import { arenaBounds } from './dom.js';
import { flightInfo } from './content/flights.js';

const soundTimes = new Map();
const battleNotes = [0, 7, 3, 10, 0, 7, 5, 3];
const bossNotes = [0, 0, 7, 0, 3, 10, 7, 3];
const systemScores = [
  { root: 98, beat: 0.41, tone: 'sine', bass: [0,7,12,4,9,7,4,2], lead: [19,21,24,28,26,24,21,19] },
  { root: 73.42, beat: 0.32, tone: 'triangle', bass: [0,0,3,0,7,0,5,3], lead: [12,19,15,12,22,19,17,15] },
  { root: 92.5, beat: 0.47, tone: 'sine', bass: [0,3,10,7,2,5,8,7], lead: [24,31,26,27,22,29,20,19] },
  { root: 110, beat: 0.35, tone: 'triangle', bass: [0,5,7,12,9,7,5,2], lead: [16,19,21,24,28,26,24,19] },
  { root: 65.41, beat: 0.38, tone: 'triangle', bass: [0,1,0,7,3,1,8,7], lead: [12,13,19,20,24,22,15,13] }
];
const soundEffects = {
  radio: ['sine', 1140, 880, 0.11, 0.055],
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
  jump: ['sine', 86, 1450, 1.2, 0.16],
  arrival: ['triangle', 440, 54, 0.57, 0.14],
  explosion: ['triangle', 125, 34, 0.14, 0.105],
  hit: ['sawtooth', 290, 66, 0.16, 0.09],
  boss: ['triangle', 62, 155, 0.65, 0.15],
  laser: ['sawtooth', 380, 100, 0.22, 0.075],
  clear: ['sine', 440, 880, 0.25, 0.11]
};

function enableAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!state.settings.sound || !Audio) return;
  try {
    state.runtime.audio ??= new Audio();
    if (state.runtime.audio.state === 'suspended') state.runtime.audio.resume().catch(() => {});
  } catch {
    // Gameplay works on browsers without audio output.
  }
}

function playSound(effect, x) {
  if (!state.settings.sound || !state.settings.volume || state.runtime.audio?.state !== 'running') return;
  const [type, start, end, duration, volume] = soundEffects[effect];
  const now = state.runtime.audio.currentTime;
  const minimumGap = effect === 'explosion' ? 0.045 : 0.025;
  if (state.runtime.activeVoices >= 16 || now - (soundTimes.get(effect) ?? -Infinity) < minimumGap) return;
  soundTimes.set(effect, now);
  state.runtime.activeVoices++;
  const oscillator = state.runtime.audio.createOscillator();
  const gain = state.runtime.audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(start, now);
  oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
  gain.gain.setValueAtTime(volume * state.settings.volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  let output = state.runtime.audio.destination;
  if (Number.isFinite(x) && state.runtime.audio.createStereoPanner) {
    const panner = state.runtime.audio.createStereoPanner();
    const relative = (x - arenaBounds.left) / (arenaBounds.right - arenaBounds.left);
    panner.pan.value = Math.max(-1, Math.min(1, relative * 2 - 1)) * 0.82;
    panner.connect(state.runtime.audio.destination);
    output = panner;
  }
  oscillator.connect(gain).connect(output);
  oscillator.onended = () => {
    state.runtime.activeVoices--;
    oscillator.disconnect();
    gain.disconnect();
    if (output !== state.runtime.audio.destination) output.disconnect();
  };
  if (effect === 'explosion') playExplosionNoise(now, duration, output);
  oscillator.start();
  oscillator.stop(now + duration);
}

function playExplosionNoise(now, duration, output) {
  if (!state.runtime.noiseBuffer) {
    state.runtime.noiseBuffer = state.runtime.audio.createBuffer(1, Math.ceil(state.runtime.audio.sampleRate * 0.18), state.runtime.audio.sampleRate);
    const samples = state.runtime.noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const noise = state.runtime.audio.createBufferSource();
  const filter = state.runtime.audio.createBiquadFilter();
  const gain = state.runtime.audio.createGain();
  noise.buffer = state.runtime.noiseBuffer;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1750, now);
  filter.frequency.exponentialRampToValueAtTime(180, now + duration);
  gain.gain.setValueAtTime(0.21 * state.settings.volume, now);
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
  if (!state.settings.sound || !state.settings.music || !state.settings.volume || state.runtime.audio?.state !== 'running') return;
  const now = state.runtime.audio.currentTime + 0.02;
  for (const step of [12, 19, 24]) scheduleMusicNote(now, 0.53, step, false, 0.028);
}

function updateMusic(active) {
  if (!active || !state.settings.sound || !state.settings.music || !state.settings.volume || state.runtime.audio?.state !== 'running') {
    for (const note of state.runtime.playingNotes) note.stop();
    state.runtime.playingNotes.clear();
    state.runtime.nextMusicNote = 0;
    return;
  }
  const now = state.runtime.audio.currentTime;
  const lookahead = 0.15;
  if (state.runtime.nextMusicNote >= now + lookahead) return;
  const boss = state.run.enemies.find(enemy => enemy.type === 'boss');
  const score = state.run.gameMode === 'campaign' && systemScores[flightInfo().index];
  const intense = state.run.enemies.length >= 5 || state.run.enemyShots.length >= 8;
  const arrangement = score ? score.bass : boss ? bossNotes : battleNotes;
  const interval = score ? score.beat * (boss?.critical ? 0.46 : boss?.enraged ? 0.55 : boss ? 0.64 : intense ? 0.82 : 1)
    : boss ? 0.21 : 0.43;
  if (state.runtime.nextMusicNote === 0) state.runtime.nextMusicNote = now + 0.025;
  if (state.runtime.nextMusicNote < now) {
    const skipped = Math.ceil((now - state.runtime.nextMusicNote) / interval);
    state.runtime.musicStep += skipped;
    state.runtime.nextMusicNote += skipped * interval;
  }
  while (state.runtime.nextMusicNote < now + lookahead) {
    const note = arrangement[state.runtime.musicStep % arrangement.length];
    if (score) {
      const i = state.runtime.musicStep % 8;
      const level = state.runtime.radioVoice && !state.runtime.radioVoice.paused ? 0.44 : 1;
      const root = score.root * (boss ? 0.75 : 1);
      const bass = boss && i % 2 === 0 ? 0 : note;
      scheduleMusicNote(state.runtime.nextMusicNote, interval, bass, boss, 0.046 * level, root, score.tone);
      if (i % 2 === 0 || intense || boss) {
        scheduleMusicNote(state.runtime.nextMusicNote, interval * 1.65, score.lead[i], false, 0.023 * level, root, 'sine');
      }
      if (intense || boss) {
        scheduleMusicNote(state.runtime.nextMusicNote + interval * 0.5, interval * 0.48, bass + 12, false, 0.018 * level, root, 'triangle');
      }
      if (i === 0 || i === 4) {
        scheduleMusicNote(state.runtime.nextMusicNote, interval * 4, bass + 7, false, 0.017 * level, root, 'sine');
      }
    } else scheduleMusicNote(state.runtime.nextMusicNote, interval, note, boss);
    if (!score && state.run.enemies.length >= 13 && state.runtime.musicStep % 2 === 0) {
      scheduleMusicNote(state.runtime.nextMusicNote + interval * 0.42, interval * 0.55, note + 19, boss, 0.019);
    }
    state.runtime.musicStep++;
    state.runtime.nextMusicNote += interval;
  }
}

function scheduleMusicNote(when, interval, semitone, boss, volume = boss ? 0.048 : 0.034,
    root = boss ? 55 : 82.4, tone = boss ? 'triangle' : 'sine') {
  const oscillator = state.runtime.audio.createOscillator();
  const gain = state.runtime.audio.createGain();
  oscillator.type = tone;
  oscillator.frequency.value = root * 2 ** (semitone / 12);
  gain.gain.setValueAtTime(0.001, when);
  gain.gain.linearRampToValueAtTime(volume * state.settings.volume, when + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.001, when + interval * 0.93);
  oscillator.connect(gain).connect(state.runtime.audio.destination);
  state.runtime.playingNotes.add(oscillator);
  oscillator.onended = () => {
    state.runtime.playingNotes.delete(oscillator);
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(when);
  oscillator.stop(when + interval);
}

export { enableAudio, playSound, playWaveChord, updateMusic };
