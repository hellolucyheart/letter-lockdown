// Boots Letter Lockdown: reads ?seed= and ?shot=, builds the board,
// wires mouse, keyboard and buttons, and runs the clock.
//
// Normal play: open game/index.html, read the how-to-play panel,
// press Start, tap letters that touch to spell words, Enter to lock
// a word, H for a hint. Screenshots: ?shot=start|play|end&seed=1
// stages a real played scene (see shots.js).
import { newGame, startPlaying, selectCell, submitWord, clearSelection, useHint, tick, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './game.js';
import { buildBoard, paint, showTitle, showEnd, hide } from './render.js';
import { sounds, setMuted, isMuted } from './sound.js';
import { stageShot, stageEndWithReseed } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : undefined;
const shot = params.get('shot') || '';

const refs = {
  board: document.getElementById('board'),
  score: document.getElementById('score'),
  timer: document.getElementById('timer'),
  left: document.getElementById('letters-left'),
  hints: document.getElementById('hints-left'),
  word: document.getElementById('current-word'),
  found: document.getElementById('found-list'),
  message: document.getElementById('message'),
};
const titleOverlay = document.getElementById('title-overlay');
const endOverlay = document.getElementById('end-overlay');
const startButton = document.getElementById('start-button');
const againButton = document.getElementById('again-button');
const submitButton = document.getElementById('submit-button');
const clearButton = document.getElementById('clear-button');
const hintButton = document.getElementById('hint-button');
const muteButton = document.getElementById('mute-button');
const newButton = document.getElementById('new-button');

let state = newGame(seed);
let timerId = null;

try {
  state.best = Number(window.localStorage.getItem('letter-lockdown-best') || 0);
} catch {
  state.best = 0;
}

function saveBest() {
  try {
    window.localStorage.setItem('letter-lockdown-best', String(state.best));
  } catch {
    // Private mode or blocked storage: the score still shows this round.
  }
}

function draw() {
  paint(state, refs);
  if (state.screen === SCREEN_TITLE) {
    showTitle(titleOverlay, state.best);
    hide(endOverlay);
  } else if (state.screen === SCREEN_OVER) {
    hide(titleOverlay);
    showEnd(endOverlay, state);
  } else {
    hide(titleOverlay);
    hide(endOverlay);
  }
  submitButton.disabled = state.selection.length === 0 || state.over;
  clearButton.disabled = state.selection.length === 0 || state.over;
  hintButton.disabled = state.hintsLeft <= 0 || state.over;
  muteButton.textContent = isMuted() ? 'Sound: off' : 'Sound: on';
}

function stopClock() {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function startClock() {
  stopClock();
  timerId = window.setInterval(() => {
    const ended = tick(state);
    if (state.secondsLeft <= 10 && state.secondsLeft > 0) sounds.tick();
    if (ended) {
      stopClock();
      if (state.won) sounds.win();
      else sounds.lose();
      saveBest();
    }
    draw();
  }, 1000);
}

function beginRound() {
  state = newGame();
  try {
    state.best = Number(window.localStorage.getItem('letter-lockdown-best') || 0);
  } catch {
    state.best = 0;
  }
  buildBoard(refs.board, state, onCell);
  startPlaying(state);
  startClock();
  sounds.select();
  draw();
}

function onCell(cell) {
  const before = state.selection.length;
  selectCell(state, cell);
  if (state.selection.length > before) sounds.select();
  draw();
}

function onSubmit() {
  const result = submitWord(state);
  if (result === 'ok') {
    sounds.lock();
    if (state.over) {
      stopClock();
      sounds.win();
      saveBest();
    }
  } else if (result !== 'empty') {
    sounds.error();
  }
  draw();
}

startButton.addEventListener('click', beginRound);
againButton.addEventListener('click', beginRound);
newButton.addEventListener('click', beginRound);
submitButton.addEventListener('click', onSubmit);
clearButton.addEventListener('click', () => {
  clearSelection(state);
  draw();
});
hintButton.addEventListener('click', () => {
  const hit = useHint(state);
  if (hit) sounds.hint();
  else sounds.error();
  draw();
});
muteButton.addEventListener('click', () => {
  setMuted(!isMuted());
  draw();
});

document.addEventListener('keydown', (event) => {
  if (state.screen === SCREEN_TITLE && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    beginRound();
    return;
  }
  if (state.screen === SCREEN_OVER && (event.key === 'Enter' || event.key === 'r' || event.key === 'R')) {
    beginRound();
    return;
  }
  if (state.screen !== SCREEN_PLAY || state.over) return;
  if (event.key === 'Enter') onSubmit();
  else if (event.key === 'Backspace') {
    clearSelection(state);
    draw();
  } else if (event.key === 'h' || event.key === 'H') {
    const hit = useHint(state);
    if (hit) sounds.hint();
    draw();
  } else if (event.key === 'n' || event.key === 'N' || event.key === 'r' || event.key === 'R') {
    beginRound();
  }
});

// ---- staged screenshot scenes (?shot=start|play|end) ----
buildBoard(refs.board, state, onCell);
if (shot === 'end') {
  state = stageEndWithReseed(seed ?? 1);
  buildBoard(refs.board, state, onCell);
  try {
    state.best = Math.max(state.best, state.score);
  } catch {
    // Best is display-only in a staged scene.
  }
} else if (shot === 'play' || shot === 'start') {
  stageShot(shot, state);
}
draw();
