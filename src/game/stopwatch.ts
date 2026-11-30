/**
 * 게임 한 판의 경과 시간. 화면을 벗어나면 멈추고 돌아오면 이어서 잰다. (ADR-0005)
 * React 상태가 아니라 일반 객체라, 1초마다 화면 전체를 다시 그리지 않고 필요한 곳(타이머 표시)만 읽는다.
 * 시계는 시스템 시각이 바뀌어도 거꾸로 가지 않는 performance.now()를 기본으로 쓴다.
 */
export interface Stopwatch {
  /** 지금까지 잰 시간(ms) */
  elapsed(): number;
  start(): void;
  stop(): void;
  readonly running: boolean;
}

export function createStopwatch(initialMs = 0, now: () => number = () => performance.now()): Stopwatch {
  let accumulated = Math.max(0, initialMs);
  let startedAt: number | null = null;
  return {
    elapsed: () => accumulated + (startedAt === null ? 0 : Math.max(0, now() - startedAt)),
    start() {
      if (startedAt === null) startedAt = now();
    },
    stop() {
      if (startedAt === null) return;
      accumulated += Math.max(0, now() - startedAt);
      startedAt = null;
    },
    get running() {
      return startedAt !== null;
    },
  };
}
