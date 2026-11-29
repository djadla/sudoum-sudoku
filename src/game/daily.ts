import type { DifficultyId } from '../engine/difficulty';

// 오늘의 퍼즐의 날짜 계산과 연속 일수. 날짜는 기기 현지 날짜를 'YYYY-MM-DD'로 쓴다. (ADR-0004)

/** 날짜마다 완료한 오늘의 퍼즐 난이도 */
export type DailyRecord = Readonly<Record<string, readonly DifficultyId[]>>;

const pad = (n: number) => String(n).padStart(2, '0');

/** 기기 현지 날짜를 'YYYY-MM-DD'로 바꾼다. */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

/** 'YYYY-MM-DD' 형식이고 실제로 있는 날짜인지 */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number) as [number, number, number, number];
  return toDateKey(new Date(y, m - 1, d)) === value;
}

/** 하루 전 날짜. 시각이 아니라 달력 날짜로 빼므로 서머타임에도 하루씩 줄어든다. */
export function previousDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return toDateKey(new Date(y, m - 1, d - 1));
}

/**
 * 연속 일수: 오늘(오늘 아직 안 풀었으면 어제)부터 거슬러 올라가며 오늘의 퍼즐을 하나 이상 완료한 날이 이어진 수.
 * 오늘을 아직 풀지 않았다고 연속이 끊기지는 않는다. (하루가 끝나기 전까지 이어 갈 수 있다)
 */
export function dailyStreak(record: DailyRecord, today: string): number {
  let day = record[today]?.length ? today : previousDay(today);
  let streak = 0;
  while (record[day]?.length) {
    streak++;
    day = previousDay(day);
  }
  return streak;
}
