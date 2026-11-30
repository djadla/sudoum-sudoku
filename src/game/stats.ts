import { DIFFICULTY_IDS, type DifficultyId } from '../engine/difficulty';

// 난이도별 완성 기록. (ADR-0005)
// - 완료 수·평균 시간에는 모든 완성 게임이 들어간다.
// - 최고 기록에는 힌트를 쓰지 않고 완성한 게임만 들어간다.
// - 실행 취소·후보 보기는 기록에 영향이 없다.

export interface DifficultyStats {
  /** 완성한 게임 수 */
  readonly completed: number;
  /** 그중 힌트를 쓰지 않고 완성한 수 */
  readonly noHint: number;
  /** 완성한 게임의 시간 합(ms). 평균 = totalMs / completed */
  readonly totalMs: number;
  /** 힌트 없이 완성한 게임 중 가장 짧은 시간(ms). 없으면 null */
  readonly bestMs: number | null;
}

export type Stats = Readonly<Record<DifficultyId, DifficultyStats>>;

export const EMPTY_DIFFICULTY_STATS: DifficultyStats = { completed: 0, noHint: 0, totalMs: 0, bestMs: null };

export function emptyStats(): Stats {
  return Object.fromEntries(DIFFICULTY_IDS.map((id) => [id, EMPTY_DIFFICULTY_STATS])) as Stats;
}

export interface GameResult {
  readonly elapsedMs: number;
  readonly usedHint: boolean;
}

/** 완성한 게임 하나를 기록에 더한다. */
export function addResult(stats: Stats, difficulty: DifficultyId, { elapsedMs, usedHint }: GameResult): Stats {
  const before = stats[difficulty];
  const ms = Math.max(0, Math.round(elapsedMs));
  const bestMs = usedHint ? before.bestMs : before.bestMs === null ? ms : Math.min(before.bestMs, ms);
  return {
    ...stats,
    [difficulty]: {
      completed: before.completed + 1,
      noHint: before.noHint + (usedHint ? 0 : 1),
      totalMs: before.totalMs + ms,
      bestMs,
    },
  };
}

export function averageMs(stats: DifficultyStats): number | null {
  return stats.completed > 0 ? stats.totalMs / stats.completed : null;
}

/** 완성 화면에 보여 줄 이번 기록과 최고 기록의 비교 */
export type ResultComparison =
  | { readonly kind: 'hintUsed'; readonly elapsedMs: number }
  /** 처음 기록이거나 최고 기록을 줄였다 */
  | { readonly kind: 'newBest'; readonly elapsedMs: number }
  | { readonly kind: 'notBest'; readonly elapsedMs: number; readonly bestMs: number };

/** @param previousBestMs 이번 게임을 더하기 전의 최고 기록 */
export function compareResult(result: GameResult, previousBestMs: number | null): ResultComparison {
  const elapsedMs = Math.max(0, Math.round(result.elapsedMs));
  if (result.usedHint) return { kind: 'hintUsed', elapsedMs };
  if (previousBestMs === null || elapsedMs < previousBestMs) return { kind: 'newBest', elapsedMs };
  return { kind: 'notBest', elapsedMs, bestMs: previousBestMs };
}

/** 시간 표시: 1시간 미만은 `03:42`, 넘으면 `1:03:42`. 초 아래는 버린다. */
export function formatDuration(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
