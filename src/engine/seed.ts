/** seed의 최댓값. 공유·재현에 쓰므로 32비트 양의 정수(1 ~ 2^31-1)로 제한한다. */
export const MAX_SEED = 0x7fffffff;

/** 무작위 seed. */
export function randomSeed(): number {
  return Math.floor(Math.random() * MAX_SEED) + 1;
}

export function isValidSeed(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SEED;
}

/**
 * 오늘의 퍼즐 seed. 같은 날짜와 난이도는 어느 기기에서나 같은 seed가 된다. (ADR-0004)
 * 문자열을 FNV-1a(32비트)로 해시한다. 이 계산을 바꾸면 이미 지난 날의 퍼즐도 바뀌므로 바꾸지 않는다.
 * @param date 'YYYY-MM-DD' (기기 현지 날짜)
 */
export function dailySeed(date: string, difficulty: string): number {
  const text = `sudoum:${date}:${difficulty}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash % MAX_SEED) + 1;
}
