import type { Card, ImportRow } from '../types';

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase()
    .normalize('NFKC')
    .replace(/[“”„]/g, '"')
    .replace(/[’‘]/g, "'")
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/\s+/g, ' ');
}

function foldDiacritics(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Drops punctuation that carries no meaning, but keeps symbols that do: "C++" is not "C",
 * "-5" is not "5" and "x > 5" is not "x < 5". Spacing around kept symbols is ignored.
 */
function stripPunctuation(value: string): string {
  return value
    .replace(/'/g, '')
    .replace(/(?<=\p{L})[-/]|[-/](?=\p{L})|(?<=\s|^)-(?=\s|$)/gu, ' ')
    .replace(/[^\p{L}\p{M}\p{N}\p{Sm}\s\-#*/^%]/gu, ' ')
    .replace(/\s*([\p{Sm}\-#*/^%])\s*/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every accepted spelling of an answer: as written, and without parenthesised asides. */
function answerVariants(answer: string): string[] {
  const expected = normalizeAnswer(answer);
  return [stripPunctuation(expected), stripPunctuation(expected.replace(/\([^)]*\)/g, ' '))].filter(Boolean);
}

/** Optimal string alignment distance (Levenshtein plus adjacent transpositions). */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const columns = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) => Array.from({ length: columns }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < columns; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[rows - 1][columns - 1];
}

/** Typos allowed for an expected answer: none for short words or anything with digits. */
function typoAllowance(expected: string): number {
  if (/\d/.test(expected)) return 0;
  const letters = expected.replace(/\s/g, '').length;
  if (letters >= 12) return 2;
  if (letters >= 5) return 1;
  return 0;
}

export type AnswerGrade = 'correct' | 'typo' | 'wrong';

/**
 * Lenient typed-answer grading: case, punctuation and extra spaces are ignored, and
 * parenthesised parts of the expected answer are optional ("mitochondria (organelle)").
 * Missing accents ("far" for "får") and a small typo on longer answers still count, but are
 * reported as 'typo' so the learner sees the right spelling. An answer that belongs to another
 * card (`otherAnswers`) is never a typo: "hypotension" is wrong for "hypertension".
 * Anything else is left to the learner's "I was right" override.
 */
export function gradeAnswer(input: string, answer: string, otherAnswers: string[] = []): AnswerGrade {
  const raw = normalizeAnswer(input);
  if (!raw) return 'wrong';
  // Covers answers made only of symbols, which punctuation stripping would empty.
  if (raw === normalizeAnswer(answer)) return 'correct';
  const given = stripPunctuation(raw);
  if (!given) return 'wrong';
  const variants = answerVariants(answer);
  if (variants.includes(given)) return 'correct';
  if (otherAnswers.some((other) => answerVariants(other).includes(given))) return 'wrong';
  const folded = foldDiacritics(given);
  return variants.some((variant) => {
    const expected = foldDiacritics(variant);
    return folded === expected || editDistance(folded, expected) <= typoAllowance(expected);
  }) ? 'typo' : 'wrong';
}

export function isAnswerCorrect(input: string, answer: string, otherAnswers: string[] = []): boolean {
  return gradeAnswer(input, answer, otherAnswers) !== 'wrong';
}

/** FNV-1a with a final avalanche, so near-identical seeds ("x:0", "x:1") give unrelated values. */
export function seededNumber(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

export function seededShuffle<T>(items: T[], seed: string): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = seededNumber(`${seed}:${i}`) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** End of a quoted cell opening at `start`, or -1 when the quote is just a character (5" pipe). */
function closingQuote(text: string, start: number, delimiter: string): number {
  for (let i = start + 1; i < text.length; i += 1) {
    if (text[i] !== '"') continue;
    if (text[i + 1] === '"') {
      i += 1;
      continue;
    }
    let next = i + 1;
    while (text[next] === ' ') next += 1;
    return next >= text.length || text[next] === delimiter || text[next] === '\n' ? i : -1;
  }
  return -1;
}

/** Splits pasted text into rows. Quoted cells may contain the delimiter and line breaks, as Excel copies them. */
function splitRows(text: string, delimiter: string): string[][] {
  const source = text.replace(/\r\n?/g, '\n');
  const rows: string[][] = [];
  let cells: string[] = [];
  let current = '';
  const endRow = () => {
    cells.push(current.trim());
    if (cells.some(Boolean)) rows.push(cells);
    cells = [];
    current = '';
  };
  for (let i = 0; i < source.length; i += 1) {
    const character = source[i];
    if (character === '"' && !current.trim()) {
      const end = closingQuote(source, i, delimiter);
      if (end > 0) {
        current = source.slice(i + 1, end).replace(/""/g, '"');
        i = end;
        continue;
      }
    }
    if (character === delimiter) {
      cells.push(current.trim());
      current = '';
    } else if (character === '\n') {
      endRow();
    } else {
      current += character;
    }
  }
  endRow();
  return rows;
}

export function detectDelimiter(text: string): string | null {
  const scores = ['\t', ';', ','].map((delimiter) => {
    const rows = splitRows(text, delimiter).slice(0, 8);
    const usable = rows.filter((cells) => cells.length >= 2);
    const consistent = new Set(usable.map((cells) => cells.length)).size <= 1 ? 1 : 0;
    // Most rows must split; otherwise these are commas inside term/definition line pairs.
    return { delimiter, score: usable.length * 2 > rows.length ? usable.length * 2 + consistent : 0 };
  });
  const best = scores.sort((a, b) => b.score - a.score)[0];
  return best && best.score >= 3 ? best.delimiter : null;
}

const SPACED_DASH = /\s+[-–—]\s+/;

function parseRows(text: string): string[][] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const delimiter = detectDelimiter(text);
  if (delimiter !== '\t' && lines.length && lines.every((line) => SPACED_DASH.test(line))) {
    return lines.map((line) => {
      const [term, ...rest] = line.split(SPACED_DASH);
      return [term, rest.join(' – ')];
    });
  }
  if (delimiter) {
    const rows = splitRows(text, delimiter);
    if (delimiter === '\t' || new Set(rows.map((cells) => cells.length)).size <= 1) return rows;
    // Uneven rows mean unquoted commas inside the definition: keep the text instead of cutting it off.
    return rows.map(([term, ...rest]) => (rest.length ? [term, rest.filter(Boolean).join(`${delimiter} `)] : [term]));
  }
  if (lines.length >= 2 && lines.length % 2 === 0) {
    return lines.flatMap((line, index) => (index % 2 ? [] : [[line, lines[index + 1]]]));
  }
  return lines.map((line) => [line]);
}

export function parseImportText(text: string): ImportRow[] {
  return parseRows(text).map((cells, index) => {
    const nonEmpty = cells.filter(Boolean).length;
    return {
      index: index + 1,
      cells,
      valid: cells.length >= 2 && nonEmpty >= 2,
      error: cells.length < 2 ? 'Could not find a term and definition' : nonEmpty < 2 ? 'One side is empty' : undefined
    };
  });
}

export function formatRelativeDate(timestamp: number): string {
  const difference = timestamp - Date.now();
  const abs = Math.abs(difference);
  if (abs < 60_000) return difference >= 0 ? 'now' : 'just now';
  if (abs < 3_600_000) {
    const minutes = Math.round(abs / 60_000);
    return difference >= 0 ? `in ${minutes}m` : `${minutes}m ago`;
  }
  if (abs < 86_400_000) {
    const hours = Math.round(abs / 3_600_000);
    return difference >= 0 ? `in ${hours}h` : `${hours}h ago`;
  }
  const days = Math.round(abs / 86_400_000);
  return difference >= 0 ? `in ${days}d` : `${days}d ago`;
}

export function getCardSide(card: Card, reverse: boolean): { prompt: string; answer: string } {
  return reverse
    ? { prompt: card.definition, answer: card.term }
    : { prompt: card.term, answer: card.definition };
}
