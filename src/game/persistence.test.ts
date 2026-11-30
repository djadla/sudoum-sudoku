// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPuzzle } from '../engine/puzzle';
import {
  CANDIDATES_KEY,
  DAILY_KEY,
  DIFFICULTY_KEY,
  STATS_KEY,
  TIMER_KEY,
  clearStats,
  loadShowTimer,
  loadStats,
  saveShowTimer,
  saveStats,
  SAVE_KEY,
  clearSavedGame,
  loadDailyRecord,
  loadDifficulty,
  loadSavedGame,
  loadShowCandidates,
  parseSavedGame,
  saveDailyCompleted,
  saveDifficulty,
  saveGame,
  saveShowCandidates,
  toSavedGame,
  type SavedGame,
} from './persistence';
import { createGame, gameReducer, restoreGame } from './state';
import { addResult, emptyStats } from './stats';

const puzzle = createPuzzle('L2', 777);
const firstEmpty = puzzle.givens.findIndex((value) => value === 0);
const secondEmpty = puzzle.givens.findIndex((value, index) => value === 0 && index > firstEmpty);
const firstGiven = puzzle.givens.findIndex((value) => value !== 0);

function playedState() {
  let state = createGame(puzzle);
  state = gameReducer(state, { type: 'select', index: firstEmpty });
  state = gameReducer(state, { type: 'input', digit: puzzle.solution[firstEmpty]! });
  state = gameReducer(state, { type: 'select', index: secondEmpty });
  state = gameReducer(state, { type: 'toggleNoteMode' });
  state = gameReducer(state, { type: 'input', digit: 3 });
  return state;
}

/** JSON으로 저장했다가 읽은 것과 같은 값 */
const roundTrip = (saved: SavedGame): unknown => JSON.parse(JSON.stringify(saved));

/** 주어진 숫자가 없는 같은 행의 두 칸에서 서로 다른 정답 숫자를 맞바꾼다. 행 규칙은 유지되지만 열·박스 규칙이 깨진다. */
function swapEmptyInRow(solution: number[]): void {
  for (let row = 0; row < 9; row++) {
    const empties = Array.from({ length: 9 }, (_, col) => row * 9 + col).filter((i) => puzzle.givens[i] === 0);
    if (empties.length >= 2) {
      const [a, b] = empties as [number, number];
      [solution[a], solution[b]] = [solution[b]!, solution[a]!];
      return;
    }
  }
  throw new Error('빈칸이 두 개 이상인 행이 없습니다.');
}

function mutate(change: (raw: Record<string, any>) => void): unknown {
  const raw = roundTrip(toSavedGame('easy', playedState())) as Record<string, any>;
  change(raw);
  return raw;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('parseSavedGame', () => {
  it('저장한 게임을 그대로 읽는다', () => {
    const state = playedState();
    const parsed = parseSavedGame(roundTrip(toSavedGame('easy', state)));
    expect(parsed).not.toBeNull();
    expect(parsed!.difficulty).toBe('easy');
    expect(parsed!.puzzle).toEqual(puzzle);
    expect(parsed!.values).toEqual(state.values);
    expect(parsed!.notes).toEqual(state.notes);
  });

  it('읽은 값으로 같은 보드를 복원하고 실행 취소 기록은 비운다', () => {
    const state = playedState();
    const parsed = parseSavedGame(roundTrip(toSavedGame('easy', state)))!;
    const restored = restoreGame(parsed.puzzle, parsed.values, parsed.notes);
    expect(restored.values).toEqual(state.values);
    expect(restored.notes).toEqual(state.notes);
    expect(restored.past).toEqual([]);
    expect(restored.status).toBe('playing');
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['배열', []],
    ['모르는 버전', mutate((raw) => (raw.version = 5))],
    ['경과 시간이 음수', mutate((raw) => (raw.elapsedMs = -1))],
    ['경과 시간이 정수가 아님', mutate((raw) => (raw.elapsedMs = 1.5))],
    ['경과 시간이 빠짐', mutate((raw) => delete raw.elapsedMs)],
    ['오늘의 퍼즐 날짜가 형식에 맞지 않음', mutate((raw) => (raw.daily = '2026-2-30'))],
    ['오늘의 퍼즐 날짜가 없는 날짜', mutate((raw) => (raw.daily = '2026-02-30'))],
    ['오늘의 퍼즐 날짜가 빠짐', mutate((raw) => delete raw.daily)],
    ['남은 힌트가 음수', mutate((raw) => (raw.hintsLeft = -1))],
    ['남은 힌트가 난이도 허용치보다 많음', mutate((raw) => (raw.hintsLeft = 1))],
    ['남은 힌트가 정수가 아님', mutate((raw) => (raw.hintsLeft = 0.5))],
    ['버전 2인데 남은 힌트가 없음', mutate((raw) => delete raw.hintsLeft)],
    ['모르는 난이도', mutate((raw) => (raw.difficulty = 'insane'))],
    ['난이도와 레벨이 맞지 않음', mutate((raw) => (raw.difficulty = 'hard'))],
    ['칸 수가 다름', mutate((raw) => raw.values.pop())],
    ['범위 밖 숫자', mutate((raw) => (raw.values[firstEmpty] = 10))],
    ['정수가 아님', mutate((raw) => (raw.values[firstEmpty] = 1.5))],
    ['주어진 숫자를 바꿈', mutate((raw) => (raw.values[firstGiven] = 0))],
    ['주어진 숫자가 정답과 다름', mutate((raw) => (raw.puzzle.solution[firstGiven] = (raw.puzzle.solution[firstGiven] % 9) + 1))],
    ['숫자가 있는 칸에 메모', mutate((raw) => (raw.notes[firstEmpty] = 1 << 4))],
    ['잘못된 메모 비트', mutate((raw) => (raw.notes[secondEmpty] = 1))],
    ['seed가 없음', mutate((raw) => delete raw.puzzle.seed)],
    // 주어진 숫자와는 맞지만 정답이 규칙을 어기는 경우 (빈칸 자리의 정답만 바꿈)
    ['정답에 같은 행 중복', mutate((raw) => (raw.puzzle.solution[secondEmpty] = (raw.puzzle.solution[secondEmpty] % 9) + 1))],
    ['정답의 같은 행 두 칸을 맞바꿈(열·박스 위반)', mutate((raw) => swapEmptyInRow(raw.puzzle.solution))],
  ])('잘못된 저장은 버린다: %s', (_, raw) => {
    expect(parseSavedGame(raw)).toBeNull();
  });
});

describe('저장 형식 버전', () => {
  it('남은 힌트 횟수를 저장하고 읽는다', () => {
    // 어려움 퍼즐을 실제로 만들면 수 초가 걸리므로(CI에서 시간 초과) 쉬운 퍼즐에 레벨만 바꿔 쓴다.
    // 저장 검증은 난이도와 레벨이 맞는지만 보며, 퍼즐 내용은 그대로 유효하다.
    const hard = { ...puzzle, difficulty: 'L5' as const };
    const state = gameReducer(createGame(hard, 3), { type: 'useHint' });
    const parsed = parseSavedGame(roundTrip(toSavedGame('hard', state)))!;
    expect(parsed.version).toBe(4);
    expect(parsed.hintsLeft).toBe(2);
  });

  it('오늘의 퍼즐 날짜를 저장하고 읽는다 (일반 게임은 null)', () => {
    expect(parseSavedGame(roundTrip(toSavedGame('easy', playedState())))!.daily).toBeNull();
    expect(parseSavedGame(roundTrip(toSavedGame('easy', playedState(), '2026-11-28')))!.daily).toBe('2026-11-28');
  });

  it('경과 시간을 저장하고 읽는다 (ms 정수로 반올림)', () => {
    expect(parseSavedGame(roundTrip(toSavedGame('easy', playedState(), null, 222_000.4)))!.elapsedMs).toBe(222_000);
    expect(parseSavedGame(roundTrip(toSavedGame('easy', playedState())))!.elapsedMs).toBe(0);
  });

  it('버전 3 저장은 오늘의 퍼즐 날짜를 유지하고 경과 시간은 0부터 잰다', () => {
    const raw = mutate((r) => {
      r.version = 3;
      r.daily = '2026-11-28';
      delete r.elapsedMs;
    });
    const parsed = parseSavedGame(raw)!;
    expect(parsed.version).toBe(4);
    expect(parsed.daily).toBe('2026-11-28');
    expect(parsed.elapsedMs).toBe(0);
  });

  it('버전 2 저장은 일반 게임으로 읽는다', () => {
    const raw = mutate((r) => {
      r.version = 2;
      delete r.daily;
      delete r.elapsedMs;
    });
    const parsed = parseSavedGame(raw)!;
    expect(parsed.version).toBe(4);
    expect(parsed.daily).toBeNull();
  });

  it('버전 1 저장(M2b)은 남은 힌트를 그 난이도의 전체 횟수로 채워 읽는다', () => {
    const raw = mutate((r) => {
      r.version = 1;
      delete r.hintsLeft;
      delete r.daily;
      delete r.elapsedMs;
    });
    const parsed = parseSavedGame(raw)!;
    expect(parsed).not.toBeNull();
    expect(parsed.version).toBe(4);
    expect(parsed.daily).toBeNull();
    expect(parsed.hintsLeft).toBe(0); // 쉬움은 0회
  });
});

describe('난이도 대응 변경 이전의 저장', () => {
  // 대응표 변경(보통 L4→L3 등) 전에 저장한 진행 중 게임도 이어서 읽는다.
  it.each([
    ['medium', 'L4'],
    ['hard', 'L6'],
    ['expert', 'L8'],
    ['master', 'L10'],
  ] as const)('%s 난이도의 이전 레벨(%s) 저장을 읽는다', (difficulty, level) => {
    const raw = mutate((r) => {
      r.difficulty = difficulty;
      r.puzzle.difficulty = level;
      r.hintsLeft = 0;
    });
    const parsed = parseSavedGame(raw);
    expect(parsed?.difficulty).toBe(difficulty);
    expect(parsed?.puzzle.difficulty).toBe(level);
  });

  it('다른 난이도의 이전 레벨은 받지 않는다 (보통인데 L6)', () => {
    const raw = mutate((r) => {
      r.difficulty = 'medium';
      r.puzzle.difficulty = 'L6';
    });
    expect(parseSavedGame(raw)).toBeNull();
  });
});

describe('저장소 입출력', () => {
  it('저장·읽기·삭제', () => {
    const saved = toSavedGame('easy', playedState());
    saveGame(saved);
    expect(loadSavedGame()).toEqual(parseSavedGame(roundTrip(saved)));
    clearSavedGame();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    expect(loadSavedGame()).toBeNull();
  });

  it('JSON이 깨져 있으면 null', () => {
    localStorage.setItem(SAVE_KEY, '{not json');
    expect(loadSavedGame()).toBeNull();
  });

  it('난이도 선택을 저장하고 모르는 값은 무시한다', () => {
    expect(loadDifficulty()).toBeNull();
    saveDifficulty('expert');
    expect(loadDifficulty()).toBe('expert');
    localStorage.setItem(DIFFICULTY_KEY, 'insane');
    expect(loadDifficulty()).toBeNull();
  });

  it('후보 보기 설정을 저장하고, 끄면 지운다', () => {
    expect(loadShowCandidates()).toBe(false);
    saveShowCandidates(true);
    expect(localStorage.getItem(CANDIDATES_KEY)).toBe('true');
    expect(loadShowCandidates()).toBe(true);
    saveShowCandidates(false);
    expect(localStorage.getItem(CANDIDATES_KEY)).toBeNull();
  });

  it('오늘의 퍼즐 완료를 날짜별로 기록하고, 같은 난이도는 한 번만 넣는다', () => {
    expect(loadDailyRecord()).toEqual({});
    saveDailyCompleted('2026-11-28', 'hard');
    saveDailyCompleted('2026-11-28', 'easy');
    saveDailyCompleted('2026-11-28', 'hard');
    expect(saveDailyCompleted('2026-11-27', 'master')).toEqual({ '2026-11-28': ['easy', 'hard'], '2026-11-27': ['master'] });
    expect(loadDailyRecord()).toEqual({ '2026-11-28': ['easy', 'hard'], '2026-11-27': ['master'] });
  });

  it('오늘의 퍼즐 기록의 잘못된 항목은 건너뛰고 나머지는 읽는다', () => {
    localStorage.setItem(
      DAILY_KEY,
      JSON.stringify({
        version: 1,
        completed: { '2026-11-28': ['easy', 'insane'], 'yesterday': ['easy'], '2026-11-27': 'easy', '2026-11-26': [] },
      }),
    );
    expect(loadDailyRecord()).toEqual({ '2026-11-28': ['easy'] });
    localStorage.setItem(DAILY_KEY, '{broken');
    expect(loadDailyRecord()).toEqual({});
    localStorage.setItem(DAILY_KEY, JSON.stringify({ version: 2, completed: { '2026-11-28': ['easy'] } }));
    expect(loadDailyRecord()).toEqual({});
  });

  it('기록을 저장하고 읽으며, 초기화하면 비운다 (오늘의 퍼즐 기록은 그대로)', () => {
    expect(loadStats()).toEqual(emptyStats());
    const stats = addResult(addResult(emptyStats(), 'hard', { elapsedMs: 90_000, usedHint: false }), 'hard', {
      elapsedMs: 60_000,
      usedHint: true,
    });
    saveStats(stats);
    expect(loadStats()).toEqual(stats);
    saveDailyCompleted('2026-11-28', 'easy');
    clearStats();
    expect(localStorage.getItem(STATS_KEY)).toBeNull();
    expect(loadStats()).toEqual(emptyStats());
    expect(loadDailyRecord()).toEqual({ '2026-11-28': ['easy'] });
  });

  it('기록에서 잘못된 난이도 항목만 비우고 나머지는 읽는다', () => {
    const good = { completed: 2, noHint: 1, totalMs: 200_000, bestMs: 80_000 };
    localStorage.setItem(
      STATS_KEY,
      JSON.stringify({
        version: 1,
        byDifficulty: {
          easy: good,
          medium: { ...good, noHint: 3 }, // 완료 수보다 많음
          hard: { ...good, bestMs: null }, // 힌트 없이 완성했는데 최고 기록이 없음
          expert: { completed: 0, noHint: 0, totalMs: 5000, bestMs: null }, // 완료 없이 시간 합계만 있음
          master: { completed: 1, noHint: 0, totalMs: 10, bestMs: 10 }, // 힌트 없는 완성이 없는데 최고 기록이 있음
        },
      }),
    );
    expect(loadStats()).toEqual({ ...emptyStats(), easy: good });
    for (const bad of [{ ...good, totalMs: -1 }, { ...good, bestMs: 300_000 }]) {
      localStorage.setItem(STATS_KEY, JSON.stringify({ version: 1, byDifficulty: { easy: bad } }));
      expect(loadStats().easy).toEqual(emptyStats().easy);
    }
    localStorage.setItem(STATS_KEY, '{broken');
    expect(loadStats()).toEqual(emptyStats());
  });

  it('타이머 표시는 기본이 켬이고, 끈 경우만 저장한다', () => {
    expect(loadShowTimer()).toBe(true);
    saveShowTimer(false);
    expect(localStorage.getItem(TIMER_KEY)).toBe('false');
    expect(loadShowTimer()).toBe(false);
    saveShowTimer(true);
    expect(localStorage.getItem(TIMER_KEY)).toBeNull();
  });

  it('저장소를 쓸 수 없어도 예외를 던지지 않는다', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new DOMException('denied', 'SecurityError');
      },
    });
    expect(() => saveGame(toSavedGame('easy', playedState()))).not.toThrow();
    expect(() => clearSavedGame()).not.toThrow();
    expect(() => saveDifficulty('hard')).not.toThrow();
    expect(() => saveShowCandidates(true)).not.toThrow();
    expect(() => saveDailyCompleted('2026-11-28', 'easy')).not.toThrow();
    expect(() => saveStats(emptyStats())).not.toThrow();
    expect(() => saveShowTimer(false)).not.toThrow();
    expect(loadStats()).toEqual(emptyStats());
    expect(loadShowTimer()).toBe(true);
    expect(loadDailyRecord()).toEqual({});
    expect(loadShowCandidates()).toBe(false);
    expect(loadSavedGame()).toBeNull();
    expect(loadDifficulty()).toBeNull();
  });
});
