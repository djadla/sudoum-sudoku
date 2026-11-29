import { describe, expect, it } from 'vitest';
import { MAX_SEED, dailySeed, isValidSeed, randomSeed } from './seed';

describe('seed', () => {
  it('무작위 seed는 유효 범위 안이다', () => {
    for (let i = 0; i < 100; i++) expect(isValidSeed(randomSeed())).toBe(true);
  });

  it('오늘의 퍼즐 seed: 같은 날짜·난이도는 항상 같고, 다르면 달라진다', () => {
    // 고정값: 계산을 바꾸면 지난 날의 퍼즐이 바뀌므로 값 자체를 고정한다.
    expect(dailySeed('2026-11-28', 'easy')).toBe(1683992590);
    expect(dailySeed('2026-11-28', 'easy')).not.toBe(dailySeed('2026-11-29', 'easy'));
    expect(dailySeed('2026-11-28', 'easy')).not.toBe(dailySeed('2026-11-28', 'medium'));
    for (const date of ['2026-01-01', '2026-11-28', '2099-12-31']) {
      const seed = dailySeed(date, 'master');
      expect(seed).toBeGreaterThanOrEqual(1);
      expect(seed).toBeLessThanOrEqual(MAX_SEED);
    }
  });

  it.each([
    [1, true],
    [MAX_SEED, true],
    [0, false],
    [MAX_SEED + 1, false],
    [1.5, false],
    ['5', false],
  ])('isValidSeed(%s) → %s', (value, expected) => {
    expect(isValidSeed(value)).toBe(expected);
  });
});
