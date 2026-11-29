import { describe, expect, it } from 'vitest';
import { dailyStreak, isDateKey, previousDay, todayKey } from './daily';

describe('날짜', () => {
  it('기기 현지 날짜를 YYYY-MM-DD로 쓴다', () => {
    // 현지 시각 자정 직후·직전도 그날로 센다. (UTC로 바꾸지 않는다)
    expect(todayKey(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
    expect(todayKey(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });

  it('하루 전: 달·해·윤년을 넘어간다', () => {
    expect(previousDay('2026-03-01')).toBe('2026-02-28');
    expect(previousDay('2028-03-01')).toBe('2028-02-29');
    expect(previousDay('2027-01-01')).toBe('2026-12-31');
  });

  it.each([
    ['2026-11-28', true],
    ['2028-02-29', true],
    ['2026-02-29', false],
    ['2026-13-01', false],
    ['2026-1-01', false],
    ['20261128', false],
    [20261128, false],
  ])('날짜 형식 검사: %s → %s', (value, expected) => {
    expect(isDateKey(value)).toBe(expected);
  });
});

describe('연속 일수', () => {
  it('기록이 없으면 0', () => {
    expect(dailyStreak({}, '2026-11-28')).toBe(0);
  });

  it('오늘까지 이어진 날을 센다 (난이도와 관계없이 하루 하나 이상)', () => {
    const record = { '2026-11-28': ['easy'], '2026-11-27': ['master'], '2026-11-26': ['easy', 'hard'], '2026-11-24': ['easy'] } as const;
    expect(dailyStreak(record, '2026-11-28')).toBe(3);
  });

  it('오늘 아직 안 풀었으면 어제까지의 연속을 보여 준다', () => {
    expect(dailyStreak({ '2026-11-27': ['easy'], '2026-11-26': ['easy'] }, '2026-11-28')).toBe(2);
  });

  it('어제를 건너뛰었으면 끊긴다', () => {
    expect(dailyStreak({ '2026-11-26': ['easy'] }, '2026-11-28')).toBe(0);
  });

  it('달을 넘어 이어진다', () => {
    expect(dailyStreak({ '2026-12-01': ['easy'], '2026-11-30': ['easy'] }, '2026-12-01')).toBe(2);
  });
});
