// The screenshot scenes behind ?shot=start|play|end. Each one plays
// the real rules forward from a fresh board, so the frame is what a
// short game really looks like and the same seed always gives the
// same frame. No scene fakes a state the rules cannot reach: the play
// scene locks real words the solver found, and the end scene plays
// the board's exact cover — a sequence of disjoint words locking
// every cell — with the clock stopped at 47 seconds so the final
// word lands the real win bonus.
import { newGame, startPlaying, selectCell, submitWord, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './game.js';
import { findWords, solveCover, CELL_COUNT } from './grid.js';

/**
 * Set `state` to the named scene (start, play or end; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, state) {
  if (name === 'play') return stagePlay(state);
  if (name === 'end') return stageEnd(state);
  return { screen: SCREEN_TITLE };
}

/** Play one solver word through the real input path, then submit it. */
function playWord(state, hit) {
  for (const cell of hit.path) selectCell(state, cell);
  return submitWord(state) === 'ok';
}

/** The longest word the solver finds, or null when none is left. */
function longestWord(state) {
  const words = findWords(state.letters, state.locked);
  if (words.length === 0) return null;
  words.sort((a, b) => b.path.length - a.path.length);
  return words[0];
}

function stagePlay(state) {
  startPlaying(state);
  let locked = 0;
  while (locked < 3 && !state.over) {
    const hit = longestWord(state);
    if (!hit || !playWord(state, hit)) break;
    locked += 1;
  }
  state.secondsLeft = 134;
  const last = state.found[state.found.length - 1];
  if (last) {
    state.message = `+${last.points} — "${last.word.toUpperCase()}" locked!`;
    state.messageKind = 'good';
  }
  return { screen: SCREEN_PLAY };
}

/**
 * Play the board's exact cover through the real input path, stopping
 * the clock at 47 seconds before the final word so the win bonus
 * lands exactly as a real win would. Returns false when the board
 * has no cover (the dealer guarantees it does, so this is a guard).
 */
function stageEnd(state) {
  startPlaying(state);
  const cover = solveCover(state.letters);
  if (!cover) return { screen: SCREEN_PLAY, stranded: true };
  for (const hit of cover) {
    const finishes = state.locked.size + hit.path.length >= CELL_COUNT;
    if (finishes) state.secondsLeft = 47;
    if (!playWord(state, hit)) return { screen: SCREEN_PLAY, stranded: true };
  }
  return { screen: SCREEN_OVER, stranded: false };
}

/**
 * The end scene, redealing seeds until the autopilot cracks the vault.
 * Returns the winning state (a fresh game of the seed that worked).
 */
export function stageEndWithReseed(seed) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const state = newGame(seed + attempt);
    const staged = stageEnd(state);
    if (!staged.stranded && state.won) return state;
  }
  // Last resort: the seed that got furthest still shows a real game.
  return newGame(seed);
}

export { newGame, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER };
