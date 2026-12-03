// Tiny synthesized sounds: no audio files, no network. A short
// oscillator blip per event, through one shared AudioContext created
// lazily on the first user gesture (browsers block audio before that).

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ctx() {
  if (!context) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

/** One blip: `freq` Hz for `ms` milliseconds, `type` waveform. */
function blip(freq, ms, type = 'sine', volume = 0.08) {
  if (muted) return;
  const audio = ctx();
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + ms / 1000);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + ms / 1000);
}

/** Two blips in sequence, `delayMs` apart. */
function pair(first, second, delayMs, type = 'sine') {
  blip(first, 90, type);
  window.setTimeout(() => blip(second, 120, type), delayMs);
}

export const sounds = {
  select() {
    blip(660, 50, 'triangle', 0.05);
  },
  lock() {
    pair(523, 784, 70, 'triangle');
  },
  error() {
    blip(160, 140, 'sawtooth', 0.05);
  },
  hint() {
    pair(880, 1108, 60, 'sine');
  },
  win() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      window.setTimeout(() => blip(freq, 160, 'triangle', 0.07), i * 110);
    });
  },
  lose() {
    [392, 330, 262].forEach((freq, i) => {
      window.setTimeout(() => blip(freq, 180, 'sine', 0.06), i * 130);
    });
  },
  tick() {
    blip(980, 40, 'sine', 0.03);
  },
};
