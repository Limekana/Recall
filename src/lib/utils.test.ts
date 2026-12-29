import { describe, expect, it } from 'vitest';
import { detectDelimiter, editDistance, gradeAnswer, isAnswerCorrect, parseImportText, seededNumber, splitAnswers, spellingDiff } from './utils';

describe('spreadsheet import', () => {
  it('detects tab-separated rows', () => {
    const text = 'hej\thello\ntack\tthank you';
    expect(detectDelimiter(text)).toBe('\t');
    expect(parseImportText(text)).toHaveLength(2);
    expect(parseImportText(text)[1].cells).toEqual(['tack', 'thank you']);
  });

  it('handles quoted comma-separated values', () => {
    const rows = parseImportText('term,"a definition, with a comma"\nnext,answer');
    expect(rows[0].cells).toEqual(['term', 'a definition, with a comma']);
  });

  it('supports alternating newline pairs', () => {
    const rows = parseImportText('hej\nhello\ntack\nthank you');
    expect(rows).toHaveLength(2);
    expect(rows[0].cells).toEqual(['hej', 'hello']);
  });

  const cells = (text: string) => parseImportText(text).map((row) => row.cells);

  it('keeps line pairs together when the definitions contain commas', () => {
    expect(cells('hej\nhello, hi\ntack\nthanks, thank you')).toEqual([['hej', 'hello, hi'], ['tack', 'thanks, thank you']]);
  });

  it('does not cut off definitions with unquoted commas', () => {
    expect(cells('cat, a small, furry animal\ndog, loyal')).toEqual([['cat', 'a small, furry animal'], ['dog', 'loyal']]);
  });

  it('treats a quote inside a cell as text', () => {
    expect(cells('5" pipe\tfive inch\nhej\thello')).toEqual([['5" pipe', 'five inch'], ['hej', 'hello']]);
  });

  it('reads multi-line cells the way Excel copies them', () => {
    expect(cells('a\t"line ""one""\nline two"\r\nb\tc')).toEqual([['a', 'line "one"\nline two'], ['b', 'c']]);
  });

  it('splits "term - definition" lists but not hyphenated words', () => {
    expect(cells('hej - hello, hi\nväl-gjord – well made')).toEqual([['hej', 'hello, hi'], ['väl-gjord', 'well made']]);
  });

  it('marks malformed rows instead of guessing', () => {
    const rows = parseImportText('only one line');
    expect(rows[0].valid).toBe(false);
    expect(rows[0].error).toBeTruthy();
  });
});

describe('answer comparison', () => {
  it('ignores case, surrounding whitespace, and diacritics', () => {
    expect(isAnswerCorrect('  résumé ', 'Resume')).toBe(true);
  });

  it('ignores punctuation and treats parenthesised asides as optional', () => {
    expect(isAnswerCorrect('thank you', 'Thank you!')).toBe(true);
    expect(isAnswerCorrect('well-known', 'well known')).toBe(true);
    expect(isAnswerCorrect('mitochondria', 'Mitochondria (organelle)')).toBe(true);
    expect(isAnswerCorrect('mitochondria organelle', 'Mitochondria (organelle)')).toBe(true);
  });

  it('accepts small typos on longer answers and reports them', () => {
    expect(gradeAnswer('photosynthesis', 'Photosynthesis')).toBe('correct');
    expect(gradeAnswer('photosynthsis', 'Photosynthesis')).toBe('typo');
    expect(gradeAnswer('recieve', 'receive')).toBe('typo');
    expect(gradeAnswer('fotosynthesis', 'photosynthesis')).toBe('typo');
    expect(gradeAnswer('photosyn', 'photosynthesis')).toBe('wrong');
  });

  it('tells apart answers that differ only in a meaningful symbol', () => {
    for (const [given, expected] of [['C', 'C++'], ['5', '-5'], ['x<5', 'x>5'], ['Na', 'Na+']]) {
      expect(gradeAnswer(given, expected), `${given} for ${expected}`).toBe('wrong');
    }
    expect(gradeAnswer('x>5', 'x > 5')).toBe('correct');
    expect(gradeAnswer('?', '?')).toBe('correct');
    expect(gradeAnswer('dont', 'don’t')).toBe('correct');
  });

  it('accepts missing accents but shows the spelling', () => {
    expect(gradeAnswer('far', 'får')).toBe('typo');
    expect(gradeAnswer('får', 'får')).toBe('correct');
  });

  it('never accepts another card’s answer as a typo', () => {
    expect(gradeAnswer('hypotension', 'hypertension', { otherAnswers: ['hypotension'] })).toBe('wrong');
    expect(gradeAnswer('far', 'får', { otherAnswers: ['far'] })).toBe('wrong');
  });

  it('allows no typos on short words or numbers', () => {
    expect(gradeAnswer('hen', 'hej')).toBe('wrong');
    expect(gradeAnswer('1946', '1945')).toBe('wrong');
  });

  it('measures edit distance with transpositions', () => {
    expect(editDistance('abcd', 'abdc')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });

  it('still rejects different or empty answers', () => {
    expect(isAnswerCorrect('hello', 'goodbye')).toBe(false);
    expect(isAnswerCorrect('!!!', 'Hi')).toBe(false);
  });
});

describe('seeded randomness', () => {
  it('spreads near-identical seeds evenly', () => {
    const buckets = [0, 0, 0, 0];
    for (let index = 0; index < 4000; index += 1) buckets[seededNumber(`round:${index}`) % 4] += 1;
    buckets.forEach((count) => expect(Math.abs(count - 1000)).toBeLessThan(150));
  });
});

describe('several answers on one card', () => {
  it('splits lists but not numbers, units or parentheses', () => {
    expect(splitAnswers('glad, happy')).toEqual(['glad', 'happy']);
    expect(splitAnswers('han/hon; den')).toEqual(['han', 'hon', 'den']);
    expect(splitAnswers('3,14')).toEqual(['3,14']);
    expect(splitAnswers('km/h')).toEqual(['km/h']);
    expect(splitAnswers('cell (plant, animal)')).toEqual(['cell (plant, animal)']);
  });

  it('accepts one when the set allows it', () => {
    expect(gradeAnswer('happy', 'glad, happy', { acceptAny: true })).toBe('correct');
    expect(gradeAnswer('happy', 'glad, happy')).toBe('wrong');
    expect(gradeAnswer('happy, glad', 'glad, happy')).toBe('correct');
    expect(gradeAnswer('sad', 'glad, happy', { acceptAny: true })).toBe('wrong');
  });

  it('accepts the answer of another card with the same prompt', () => {
    expect(gradeAnswer('large', 'big', { alsoAccepted: ['large'] })).toBe('correct');
  });

  it('refuses typos and missing accents when strict', () => {
    expect(gradeAnswer('fotosyntes', 'Fotosyntes', { strict: true })).toBe('correct');
    expect(gradeAnswer('fotosyntis', 'fotosyntes', { strict: true })).toBe('wrong');
    expect(gradeAnswer('far', 'får', { strict: true })).toBe('wrong');
  });
});

describe('spellingDiff', () => {
  const missed = (given: string, expected: string) => spellingDiff(given, expected).filter(({ ok }) => !ok).map(({ letter }) => letter).join('');
  it('marks the letters that were left out or wrong', () => {
    expect(missed('nödvändig', 'nödvändig')).toBe('');
    expect(missed('nodvändig', 'nödvändig')).toBe('ö');
    expect(missed('acomodate', 'accommodate')).toHaveLength(2);
    expect(missed('', 'hej')).toBe('hej');
  });
});
