// Draws the game into the page and keeps it in sync with the state.
// The page is plain DOM (no canvas): big readable tiles, so the game
// reads at a glance in a screenshot and plays with mouse or keyboard.

import { SIZE, selectionWord } from './game.js';
import { LETTER_POINTS } from './words.js';

/** Format seconds as M:SS. */
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function buildBoard(element, state, onCell) {
  element.innerHTML = '';
  element.style.setProperty('--size', SIZE);
  state.letters.forEach((letter, index) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile';
    tile.dataset.cell = String(index);
    tile.setAttribute('aria-label', `letter ${letter}`);
    const face = document.createElement('span');
    face.className = 'tile-letter';
    face.textContent = letter;
    const pip = document.createElement('span');
    pip.className = 'tile-points';
    pip.textContent = String(LETTER_POINTS[letter] ?? 1);
    tile.append(face, pip);
    tile.addEventListener('click', () => onCell(index));
    element.appendChild(tile);
  });
}

export function paint(state, refs) {
  const { board, score, timer, left, hints, word, found, message } = refs;
  score.textContent = String(state.score);
  timer.textContent = formatTime(state.secondsLeft);
  timer.classList.toggle('urgent', state.secondsLeft <= 30 && state.screen === 'play' && !state.over);
  left.textContent = String(25 - state.locked.size);
  hints.textContent = String(state.hintsLeft);
  word.textContent = selectionWord(state) || '—';
  word.classList.toggle('has-word', state.selection.length > 0);
  message.textContent = state.message;
  message.className = `message ${state.messageKind || ''}`;

  board.querySelectorAll('.tile').forEach((tile) => {
    const cell = Number(tile.dataset.cell);
    const order = state.selection.indexOf(cell);
    tile.classList.toggle('locked', state.locked.has(cell));
    tile.classList.toggle('selected', order >= 0);
    tile.classList.toggle('hinted', state.hintPath !== null && state.hintPath.includes(cell));
    tile.classList.toggle('last', order === state.selection.length - 1 && order >= 0);
    tile.disabled = state.locked.has(cell) || state.screen !== 'play' || state.over;
    if (order >= 0) tile.style.setProperty('--order', String(order + 1));
    else tile.style.removeProperty('--order');
  });

  found.innerHTML = '';
  if (state.found.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'found-empty';
    empty.textContent = 'No words yet — lock your first one!';
    found.appendChild(empty);
  } else {
    for (const entry of [...state.found].reverse()) {
      const item = document.createElement('li');
      const wordSpan = document.createElement('span');
      wordSpan.className = 'found-word';
      wordSpan.textContent = entry.word.toUpperCase();
      const pointsSpan = document.createElement('span');
      pointsSpan.className = 'found-points';
      pointsSpan.textContent = `+${entry.points}`;
      item.append(wordSpan, pointsSpan);
      found.appendChild(item);
    }
  }
}

/** Show the title overlay (how to play) or hide it. */
export function showTitle(overlay, best) {
  overlay.classList.remove('hidden');
  overlay.querySelector('.best-line').textContent =
    best > 0 ? `Best score so far: ${best}` : 'First vault? Good luck, locksmith.';
}

/** Show the end overlay with the round's result. */
export function showEnd(overlay, state) {
  const title = overlay.querySelector('.end-title');
  const detail = overlay.querySelector('.end-detail');
  const stats = overlay.querySelector('.end-stats');
  title.textContent = state.won ? 'VAULT CRACKED!' : "TIME'S UP!";
  title.classList.toggle('won', state.won);
  detail.textContent = state.won
    ? `Every letter locked with ${state.secondsLeft}s to spare. The vault is yours.`
    : `${25 - state.locked.size} letters stayed locked away. The vault wins this time.`;
  stats.innerHTML = '';
  const rows = [
    ['Score', String(state.score)],
    ['Words found', String(state.found.length)],
    ['Letters locked', `${state.locked.size} / 25`],
    ['Best score', String(state.best)],
  ];
  for (const [label, value] of rows) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = label;
    const valueSpan = document.createElement('span');
    valueSpan.className = 'stat-value';
    valueSpan.textContent = value;
    row.append(labelSpan, valueSpan);
    stats.appendChild(row);
  }
  overlay.classList.remove('hidden');
}

export function hide(overlay) {
  overlay.classList.add('hidden');
}
