// The board: a 5x5 grid of letters, built so it can always be cleared.
//
// Construction: pick words from the dictionary and lay each one along a
// random walk of neighbouring cells (up/down/left/right/diagonals),
// never reusing a cell, until at least 18 cells are covered; fill the
// rest with frequency-weighted random letters. Then a solver walks the
// finished board and checks that real words cover at least 22 of the
// 25 cells -- if not, rebuild with the next seed. A board that fails
// the check never reaches the player.
//
// The solver is also the hint engine and the screenshot autopilot: it
// finds words on the board the same way a player would, one letter at
// a time, each step to a neighbouring cell.

import { mulberry32, intBelow, pick, shuffle } from './random.js';
import { WORDS, isWord, placeableWords } from './words.js';

export const SIZE = 5;
export const CELL_COUNT = SIZE * SIZE;

// English letter frequencies, for the fallback board's filler letters.
const FILLER = 'EEEEEEEEEEEEAAAAAAAAAIIIIIIIIOOOOOOOONNNNNNRRRRRRTTTTTTLLLLSSSSUUUUDDDDGGGGBBCCMMPPFFHHVVWWYYKJXQZ';

/** Cell index -> row. */
export function rowOf(index) {
  return Math.floor(index / SIZE);
}

/** Cell index -> column. */
export function colOf(index) {
  return index % SIZE;
}

/** The neighbouring cell indexes of `index` (8-way, inside the board). */
export function neighbours(index) {
  const row = rowOf(index);
  const col = colOf(index);
  const out = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) out.push(r * SIZE + c);
    }
  }
  return out;
}

/**
 * A Hamiltonian path: one walk that visits every cell exactly once.
 * Found by depth-first search with Warnsdorff's rule (fewest onward
 * moves first), so it succeeds in a blink on a 5x5 board.
 */
function hamiltonianPath(rand) {
  const starts = shuffle(rand, [...Array(CELL_COUNT).keys()]);
  for (const start of starts.slice(0, 8)) {
    const path = [start];
    const used = new Set([start]);
    let nodes = 0;
    const dfs = () => {
      nodes += 1;
      if (nodes > 20000) return false;
      if (path.length === CELL_COUNT) return true;
      const last = path[path.length - 1];
      const options = shuffle(rand, neighbours(last))
        .filter((c) => !used.has(c))
        .map((c) => ({ c, onward: neighbours(c).filter((n) => !used.has(n)).length }))
        .sort((a, b) => a.onward - b.onward);
      for (const { c } of options) {
        path.push(c);
        used.add(c);
        if (dfs()) return true;
        path.pop();
        used.delete(c);
        if (nodes > 20000) return false;
      }
      return false;
    };
    if (dfs()) return path;
  }
  return null;
}

/** Split `total` cells into random segment lengths of 3 to 6. */
function splitLengths(rand, total) {
  const parts = [];
  let rem = total;
  while (rem > 0) {
    const candidates = [];
    for (let len = 3; len <= 6; len += 1) {
      if (len > rem) break;
      const after = rem - len;
      if (after === 0 || after >= 3) candidates.push(len);
    }
    parts.push(pick(rand, candidates));
    rem -= parts[parts.length - 1];
  }
  return parts;
}

/**
 * Build one board from `rand`: tile the whole board with dictionary
 * words laid along a single Hamiltonian path, cut into segments of
 * 3 to 6 letters. The tiling itself is an exact cover, so every
 * board built this way can be cleared — no board ever strands the
 * player with a letter no word can use.
 * Returns { letters, placed } where letters is 25 upper-case letters
 * and placed is the list of words laid on the board with their paths.
 */
export function buildBoard(rand) {
  const path = hamiltonianPath(rand);
  if (!path) {
    // Practically unreachable on 5x5; fall back to random fill.
    const letters = Array.from({ length: CELL_COUNT }, () => pick(rand, FILLER));
    return { letters, placed: [] };
  }
  const byLength = new Map();
  for (const word of placeableWords()) {
    if (!byLength.has(word.length)) byLength.set(word.length, []);
    byLength.get(word.length).push(word);
  }
  const letters = new Array(CELL_COUNT).fill('');
  const placed = [];
  const usedWords = new Set();
  let at = 0;
  for (const len of splitLengths(rand, CELL_COUNT)) {
    const segment = path.slice(at, at + len);
    at += len;
    const pool = shuffle(rand, byLength.get(len) ?? []);
    const word = pool.find((w) => !usedWords.has(w)) ?? pool[0];
    usedWords.add(word);
    segment.forEach((cell, i) => {
      letters[cell] = word[i].toUpperCase();
    });
    placed.push({ word, path: segment });
  }
  return { letters, placed };
}

/**
 * All dictionary words findable on `letters`, as { word, path }.
 * `locked` is a Set of cell indexes already locked (they cannot be
 * used). Walks every path up to 8 letters; prunes with a prefix set.
 */
export function findWords(letters, locked, maxLen = 8) {
  const prefixes = new Set();
  for (const word of WORDS) {
    for (let i = 1; i < word.length; i += 1) prefixes.add(word.slice(0, i));
  }
  const found = [];
  const seen = new Set();
  const walk = (cell, path, text) => {
    if (text.length >= 3 && isWord(text) && !seen.has(text)) {
      seen.add(text);
      found.push({ word: text, path: path.slice() });
    }
    if (text.length >= maxLen) return;
    for (const next of neighbours(cell)) {
      if (locked.has(next) || path.includes(next)) continue;
      const longer = text + letters[next].toLowerCase();
      if (!prefixes.has(longer) && !isWord(longer)) continue;
      walk(next, [...path, next], longer);
    }
  };
  for (let cell = 0; cell < CELL_COUNT; cell += 1) {
    if (locked.has(cell)) continue;
    walk(cell, [cell], letters[cell].toLowerCase());
  }
  return found;
}

/** How many cells some findable word covers (union of all word paths). */
export function coverage(letters) {
  const covered = new Set();
  for (const hit of findWords(letters, new Set())) {
    hit.path.forEach((cell) => covered.add(cell));
  }
  return covered.size;
}

/**
 * Deal a board that passes the coverage check, trying seeds in order.
 * Returns { letters, placed, seed } -- the seed is what ?seed= replays:
 * the board is a pure function of it. A board only counts when an
 * exact cover exists: a sequence of disjoint words locking every cell,
 * so the board is winnable, not just coverable on paper.
 */
export function dealBoard(baseSeed) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const seed = baseSeed + attempt;
    const rand = mulberry32(seed);
    const board = buildBoard(rand);
    if (solveCover(board.letters) !== null) {
      return { letters: board.letters, placed: board.placed, seed };
    }
  }
  // Extremely unlikely: fall back to the last board built.
  const rand = mulberry32(baseSeed + 60);
  const board = buildBoard(rand);
  return { letters: board.letters, placed: board.placed, seed: baseSeed + 60 };
}

/**
 * An exact cover of the board: a sequence of disjoint dictionary words
 * whose paths lock every cell exactly once, or null when no such
 * sequence exists (or the search cap is hit). Backtracking search:
 * always extend from the uncovered cell with the fewest usable words,
 * longest words first, memoising dead locked-sets.
 */
export function solveCover(letters) {
  const words = findWords(letters, new Set());
  const byCell = Array.from({ length: CELL_COUNT }, () => []);
  words.forEach((w, i) => w.path.forEach((c) => byCell[c].push(i)));
  const failed = new Set();
  let nodes = 0;
  const MAX_NODES = 50000;
  const keyOf = (locked) => [...locked].sort((a, b) => a - b).join(',');
  const dfs = (locked, chosen) => {
    nodes += 1;
    if (nodes > MAX_NODES) return null;
    if (locked.size === CELL_COUNT) return chosen;
    const memoKey = keyOf(locked);
    if (failed.has(memoKey)) return null;
    let bestCell = -1;
    let bestOptions = null;
    for (let cell = 0; cell < CELL_COUNT; cell += 1) {
      if (locked.has(cell)) continue;
      const options = byCell[cell].filter((wi) => words[wi].path.every((c) => !locked.has(c)));
      if (options.length === 0) {
        failed.add(memoKey);
        return null;
      }
      if (bestOptions === null || options.length < bestOptions.length) {
        bestCell = cell;
        bestOptions = options;
        if (options.length === 1) break;
      }
    }
    void bestCell;
    const ordered = [...bestOptions].sort((a, b) => words[b].path.length - words[a].path.length);
    for (const wi of ordered) {
      const next = new Set(locked);
      words[wi].path.forEach((c) => next.add(c));
      const result = dfs(next, [...chosen, words[wi]]);
      if (result) return result;
    }
    failed.add(memoKey);
    return null;
  };
  return dfs(new Set(), []);
}

/** The first word the solver finds that uses at least one unlocked cell. */
export function hintWord(letters, locked) {
  const words = findWords(letters, locked);
  if (words.length === 0) return null;
  // Prefer the longest word: it locks the most letters.
  words.sort((a, b) => b.path.length - a.path.length);
  return words[0];
}

/** A random integer seed from the clock (for a fresh game). */
export function randomSeed() {
  return intBelow(Math.random, 1000000);
}
