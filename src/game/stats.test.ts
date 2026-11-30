import { describe, expect, it } from 'vitest';
import { addResult, averageMs, compareResult, emptyStats, formatDuration } from './stats';

describe('기록', () => {
  it('완료 수·평균에는 모두 넣고, 최고 기록은 힌트 없이 완성한 게임만 본다', () => {
    let stats = emptyStats();
    stats = addResult(stats, 'hard', { elapsedMs: 120_000, usedHint: false });
    stats = addResult(stats, 'hard', { elapsedMs: 30_000, usedHint: true }); // 더 빠르지만 힌트 사용
    stats = addResult(stats, 'hard', { elapsedMs: 90_000, usedHint: false });
    expect(stats.hard).toEqual({ completed: 3, noHint: 2, totalMs: 240_000, bestMs: 90_000 });
    expect(averageMs(stats.hard)).toBe(80_000);
    // 다른 난이도는 그대로
    expect(stats.easy).toEqual(emptyStats().easy);
  });

  it('힌트를 쓴 게임만 있으면 최고 기록이 없다', () => {
    const stats = addResult(emptyStats(), 'master', { elapsedMs: 1000, usedHint: true });
    expect(stats.master.bestMs).toBeNull();
    expect(stats.master.completed).toBe(1);
  });

  it('기록이 없으면 평균도 없다', () => {
    expect(averageMs(emptyStats().easy)).toBeNull();
  });

  it('이번 기록과 최고 기록 비교', () => {
    expect(compareResult({ elapsedMs: 5000, usedHint: false }, null)).toEqual({ kind: 'newBest', elapsedMs: 5000 });
    expect(compareResult({ elapsedMs: 4000, usedHint: false }, 5000)).toEqual({ kind: 'newBest', elapsedMs: 4000 });
    expect(compareResult({ elapsedMs: 5000, usedHint: false }, 5000)).toEqual({
      kind: 'notBest',
      elapsedMs: 5000,
      bestMs: 5000,
    });
    expect(compareResult({ elapsedMs: 1000, usedHint: true }, 5000)).toEqual({ kind: 'hintUsed', elapsedMs: 1000 });
  });

  it.each([
    [0, '00:00'],
    [999, '00:00'],
    [222_000, '03:42'],
    [3_599_999, '59:59'],
    [3_600_000, '1:00:00'],
    [3_822_000, '1:03:42'],
    [-5, '00:00'],
  ])('시간 표시 %i ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});
