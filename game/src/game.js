// The game state: one round of Letter Lockdown.
//
// A round: a 5x5 board of letters, a 3-minute timer, and one goal --
// lock every letter by spelling words with it. Tap letters in order
// (each next letter must touch the last one); submit a word of 3+
// letters that the dictionary knows and its letters lock, gold, worth
// their letter points plus a length bonus. Lock all 25 letters before
// the clock runs out and the vault cracks open.
//
// This file holds no DOM: it is the rules. render.js draws it, main.js
// wires the input. That split is what lets the screenshot scenes
// (shots.js) play the rules forward without a browser event.

import { SIZE, CELL_COUNT, dealBoard, findWords, hintWord, neighbours, randomSeed } from './grid.js';
import { LETTER_POINTS, isWord } from './words.js';

export const ROUND_SECONDS = 180;
export const MIN_WORD = 3;
export const MAX_HINTS = 3;
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

/** Points for locking `word`: letter points plus a length bonus. */
export function wordPoints(word) {
  let points = 0;
  for (const ch of word.toUpperCase()) points += LETTER_POINTS[ch] ?? 1;
  if (word.length >= 6) points += 10;
  else if (word.length === 5) points += 6;
  else if (word.length === 4) points += 3;
  return points;
}

/** A fresh round for `seed` (or a random one when omitted). */
export function newGame(seed) {
  const board = dealBoard(seed ?? randomSeed());
  return {
    seed: board.seed,
    letters: board.letters,
    locked: new Set(),
    found: [],
    selection: [],
    score: 0,
    hintsLeft: MAX_HINTS,
    hintPath: null,
    secondsLeft: ROUND_SECONDS,
    screen: SCREEN_TITLE,
    over: false,
    won: false,
    message: '',
    messageKind: '',
    best: 0,
  };
}

/** The letters of the current selection, as one word. */
export function selectionWord(state) {
  return state.selection.map((cell) => state.letters[cell]).join('');
}

/** Can `cell` extend the current selection? It must touch the last one. */
export function canSelect(state, cell) {
  if (state.screen !== SCREEN_PLAY || state.over) return false;
  if (state.locked.has(cell)) return false;
  if (state.selection.length === 0) return true;
  if (state.selection.includes(cell)) return false;
  const last = state.selection[state.selection.length - 1];
  return neighbours(last).includes(cell);
}

/** Tap a cell: select it, or tap the last one again to undo it. */
export function selectCell(state, cell) {
  if (state.screen !== SCREEN_PLAY || state.over) return state;
  if (state.selection.length > 0 && state.selection[state.selection.length - 1] === cell) {
    state.selection = state.selection.slice(0, -1);
    state.message = '';
    return state;
  }
  if (!canSelect(state, cell)) {
    if (state.locked.has(cell)) {
      state.message = 'That letter is already locked.';
      state.messageKind = 'error';
    } else if (state.selection.includes(cell)) {
      state.message = 'A letter can only be used once per word.';
      state.messageKind = 'error';
    } else {
      state.message = 'Letters must touch — pick one next to the last.';
      state.messageKind = 'error';
    }
    return state;
  }
  state.selection = [...state.selection, cell];
  state.message = '';
  state.hintPath = null;
  return state;
}

/** Clear the current selection without submitting. */
export function clearSelection(state) {
  state.selection = [];
  state.message = '';
  return state;
}

/**
 * Submit the current selection. Returns 'ok' with the word locked,
 * or an error key ('short' | 'unknown' | 'used' | 'empty') with the
 * message set on the state for the player to read.
 */
export function submitWord(state) {
  if (state.screen !== SCREEN_PLAY || state.over) return 'empty';
  const word = selectionWord(state);
  if (word.length === 0) return 'empty';
  if (word.length < MIN_WORD) {
    state.message = `"${word}" is too short — words need ${MIN_WORD} letters.`;
    state.messageKind = 'error';
    return 'short';
  }
  if (!isWord(word.toLowerCase())) {
    state.message = `"${word}" is not in the dictionary.`;
    state.messageKind = 'error';
    return 'unknown';
  }
  if (state.found.some((entry) => entry.word === word.toLowerCase())) {
    state.message = `You already found "${word}".`;
    state.messageKind = 'error';
    return 'used';
  }
  const points = wordPoints(word);
  state.selection.forEach((cell) => state.locked.add(cell));
  state.found.push({ word: word.toLowerCase(), points });
  state.score += points;
  state.selection = [];
  state.message = `+${points} — "${word}" locked!`;
  state.messageKind = 'good';
  if (state.locked.size === CELL_COUNT) endGame(state, true);
  return 'ok';
}

/** Spend a hint: highlight the longest word still findable. */
export function useHint(state) {
  if (state.screen !== SCREEN_PLAY || state.over) return null;
  if (state.hintsLeft <= 0) {
    state.message = 'No hints left.';
    state.messageKind = 'error';
    return null;
  }
  const hit = hintWord(state.letters, state.locked);
  if (!hit) {
    state.message = 'No word left to find — clear the board another way.';
    state.messageKind = 'error';
    return null;
  }
  state.hintsLeft -= 1;
  state.hintPath = hit.path;
  state.selection = [];
  state.message = `Hint: a ${hit.path.length}-letter word is hiding here.`;
  state.messageKind = 'hint';
  return hit;
}

/** One timer tick (a second): returns true when the round just ended. */
export function tick(state) {
  if (state.screen !== SCREEN_PLAY || state.over) return false;
  state.secondsLeft -= 1;
  if (state.secondsLeft <= 0) {
    state.secondsLeft = 0;
    endGame(state, false);
    return true;
  }
  return false;
}

function endGame(state, won) {
  state.over = true;
  state.won = won;
  state.screen = SCREEN_OVER;
  state.selection = [];
  if (won) {
    const timeBonus = state.secondsLeft * 2;
    state.score += timeBonus;
    state.message = `Vault cracked with ${state.secondsLeft}s to spare (+${timeBonus}).`;
  } else {
    state.message = `Time's up — ${CELL_COUNT - state.locked.size} letters left unlocked.`;
  }
  state.messageKind = won ? 'good' : 'error';
  if (state.score > state.best) state.best = state.score;
}

/** Start playing (from the title screen). */
export function startPlaying(state) {
  state.screen = SCREEN_PLAY;
  state.message = 'Spell a word — tap letters that touch.';
  state.messageKind = '';
  return state;
}

/** How many words the solver can still find on the board. */
export function wordsRemaining(state) {
  return findWords(state.letters, state.locked).length;
}

export { SIZE, CELL_COUNT };
