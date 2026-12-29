import { describe, expect, it } from 'vitest';
import { canReloadOn, parentPath } from './backStack';

describe('parentPath', () => {
  it.each([
    ['/', null], ['/library', '/'], ['/review', '/'], ['/progress', '/'], ['/sync', '/'],
    ['/sets/a', '/library'], ['/sets/a/import', '/sets/a'], ['/study/a/learn', '/sets/a'],
    ['/test/a', '/sets/a'], ['/match/a', '/sets/a'], ['/blast/a', '/sets/a']
  ])('%s goes up to %s', (from, to) => expect(parentPath(from)).toBe(to));
});

describe('canReloadOn', () => {
  it('allows only screens without work in progress', () => {
    for (const path of ['/', '/library', '/progress', '/sets/a']) expect(canReloadOn(path)).toBe(true);
    for (const path of ['/study/a/learn', '/test/a', '/match/a', '/blast/a', '/review', '/sets/a/import', '/sync']) expect(canReloadOn(path)).toBe(false);
  });
});
