import { describe, expect, it } from 'vitest';
import { candidateMask, peersOf } from '../engine/grid';
import { createPuzzle } from '../engine/puzzle';
import {
  HISTORY_LIMIT,
  canRedo,
  canUseHint,
  completedDigits,
  findWrongValue,
  canUndo,
  createGame,
  gameReducer,
  hasNote,
  noteDigits,
  type GameAction,
  type GameState,
} from './state';

const puzzle = createPuzzle('L1', 12345);
const firstEmpty = puzzle.givens.findIndex((value) => value === 0);
const firstGiven = puzzle.givens.findIndex((value) => value !== 0);
const answer = puzzle.solution[firstEmpty]!;
const wrong = (answer % 9) + 1;

function run(...actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, createGame(puzzle));
}

describe('createGame', () => {
  it('주어진 숫자로 보드를 시작하고 메모·선택은 비어 있다', () => {
    const state = createGame(puzzle);
    expect(state.values).toEqual(puzzle.givens);
    expect(state.notes.every((mask) => mask === 0)).toBe(true);
    expect(state.selected).toBeNull();
    expect(state.noteMode).toBe(false);
    expect(state.status).toBe('playing');
  });
});

describe('선택과 이동', () => {
  it('선택이 없을 때 이동하면 첫 칸을 선택한다', () => {
    expect(run({ type: 'move', dRow: 0, dCol: 1 }).selected).toBe(0);
  });

  it('보드 밖으로는 나가지 않는다', () => {
    expect(run({ type: 'select', index: 0 }, { type: 'move', dRow: -1, dCol: -1 }).selected).toBe(0);
    expect(run({ type: 'select', index: 80 }, { type: 'move', dRow: 1, dCol: 1 }).selected).toBe(80);
  });

  it('방향대로 움직인다', () => {
    expect(run({ type: 'select', index: 40 }, { type: 'move', dRow: 1, dCol: 0 }).selected).toBe(49);
    expect(run({ type: 'select', index: 40 }, { type: 'move', dRow: 0, dCol: -1 }).selected).toBe(39);
  });

  it('범위 밖 칸은 선택하지 않는다', () => {
    expect(run({ type: 'select', index: 81 }).selected).toBeNull();
  });
});

describe('숫자 입력', () => {
  it('선택한 빈칸에 숫자를 넣는다', () => {
    const state = run({ type: 'select', index: firstEmpty }, { type: 'input', digit: wrong });
    expect(state.values[firstEmpty]).toBe(wrong);
  });

  it('같은 숫자를 다시 넣으면 지운다', () => {
    const state = run(
      { type: 'select', index: firstEmpty },
      { type: 'input', digit: wrong },
      { type: 'input', digit: wrong },
    );
    expect(state.values[firstEmpty]).toBe(0);
  });

  it('주어진 숫자 칸은 바꾸지 않는다', () => {
    const state = run({ type: 'select', index: firstGiven }, { type: 'input', digit: 1 }, { type: 'erase' });
    expect(state.values[firstGiven]).toBe(puzzle.givens[firstGiven]);
  });

  it('선택이 없으면 아무것도 바꾸지 않는다', () => {
    const before = createGame(puzzle);
    expect(gameReducer(before, { type: 'input', digit: 1 })).toBe(before);
  });

  it('1~9 밖의 값은 무시한다', () => {
    const state = run({ type: 'select', index: firstEmpty }, { type: 'input', digit: 0 });
    expect(state.values[firstEmpty]).toBe(0);
  });
});

describe('메모', () => {
  it('메모 모드에서는 빈칸의 메모를 켜고 끈다', () => {
    const on = run(
      { type: 'select', index: firstEmpty },
      { type: 'toggleNoteMode' },
      { type: 'input', digit: 2 },
      { type: 'input', digit: 7 },
    );
    expect(noteDigits(on.notes[firstEmpty]!)).toEqual([2, 7]);
    expect(on.values[firstEmpty]).toBe(0);

    const off = gameReducer(on, { type: 'input', digit: 2 });
    expect(noteDigits(off.notes[firstEmpty]!)).toEqual([7]);
  });

  it('숫자가 있는 칸에는 메모를 달지 않는다', () => {
    const state = run(
      { type: 'select', index: firstEmpty },
      { type: 'input', digit: wrong },
      { type: 'toggleNoteMode' },
      { type: 'input', digit: 3 },
    );
    expect(state.notes[firstEmpty]).toBe(0);
  });

  it('숫자를 넣으면 그 칸의 메모와 이웃 칸의 같은 숫자 메모를 지운다', () => {
    const peer = peersOf(firstEmpty).find((index) => puzzle.givens[index] === 0)!;
    const state = run(
      { type: 'toggleNoteMode' },
      { type: 'select', index: peer },
      { type: 'input', digit: answer },
      { type: 'input', digit: 1 === answer ? 2 : 1 },
      { type: 'select', index: firstEmpty },
      { type: 'input', digit: 5 },
      { type: 'toggleNoteMode' },
      { type: 'input', digit: answer },
    );
    expect(state.notes[firstEmpty]).toBe(0);
    expect(hasNote(state.notes[peer]!, answer)).toBe(false);
    expect(hasNote(state.notes[peer]!, 1 === answer ? 2 : 1)).toBe(true);
  });
});

describe('후보 보기를 켠 채 메모 입력 (후보에서 시작)', () => {
  // 후보가 두 개 이상이고, 후보가 아닌 숫자도 있는 빈칸
  const cell = puzzle.givens.findIndex((value, index) => {
    if (value !== 0) return false;
    const count = noteDigits(candidateMask(puzzle.givens, index)).length;
    return count >= 2 && count < 9;
  });
  const candidates = noteDigits(candidateMask(puzzle.givens, cell));
  const [removed] = candidates as [number];
  const added = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => !candidates.includes(d))!;
  const start = (...actions: GameAction[]) =>
    run({ type: 'toggleCandidates' }, { type: 'select', index: cell }, { type: 'toggleNoteMode' }, ...actions);

  it('후보에 있던 숫자를 누르면 나머지 후보가 메모로 남는다', () => {
    const state = start({ type: 'input', digit: removed });
    expect(noteDigits(state.notes[cell]!)).toEqual(candidates.filter((d) => d !== removed));
  });

  it('후보에 없던 숫자를 누르면 후보에 그 숫자를 더한 메모가 된다', () => {
    const state = start({ type: 'input', digit: added });
    expect(noteDigits(state.notes[cell]!)).toEqual([...candidates, added].sort());
  });

  it('메모로 바뀐 뒤에는 보통 메모처럼 켜고 끈다', () => {
    const state = start({ type: 'input', digit: removed }, { type: 'input', digit: removed });
    expect(noteDigits(state.notes[cell]!)).toEqual(candidates);
  });

  it('숫자를 누르기 전에는 메모로 바꾸지 않는다 (칸 선택·메모 모드만으로는 그대로)', () => {
    expect(start().notes[cell]).toBe(0);
  });

  it('실행 취소 한 번이면 메모가 없는(후보만 보이는) 상태로 돌아간다', () => {
    const state = gameReducer(start({ type: 'input', digit: removed }), { type: 'undo' });
    expect(state.notes[cell]).toBe(0);
  });

  it('직접 적은 메모가 있는 칸은 그 메모에서 시작한다', () => {
    const state = run(
      { type: 'select', index: cell },
      { type: 'toggleNoteMode' },
      { type: 'input', digit: added },
      { type: 'toggleCandidates' },
      { type: 'input', digit: removed },
    );
    expect(noteDigits(state.notes[cell]!)).toEqual([added, removed].sort());
  });

  it('후보 보기가 꺼져 있으면 빈 메모에서 시작한다 (지금과 같음)', () => {
    const state = run({ type: 'select', index: cell }, { type: 'toggleNoteMode' }, { type: 'input', digit: removed });
    expect(noteDigits(state.notes[cell]!)).toEqual([removed]);
  });
});

describe('지우기', () => {
  it('입력한 숫자와 메모를 지운다', () => {
    const state = run(
      { type: 'select', index: firstEmpty },
      { type: 'input', digit: wrong },
      { type: 'erase' },
    );
    expect(state.values[firstEmpty]).toBe(0);

    const noted = run(
      { type: 'select', index: firstEmpty },
      { type: 'toggleNoteMode' },
      { type: 'input', digit: 4 },
      { type: 'erase' },
    );
    expect(noted.notes[firstEmpty]).toBe(0);
  });
});

describe('완성 판정', () => {
  function solveAll(): GameState {
    const actions: GameAction[] = [];
    puzzle.givens.forEach((value, index) => {
      if (value === 0) actions.push({ type: 'select', index }, { type: 'input', digit: puzzle.solution[index]! });
    });
    return run(...actions);
  }

  it('모든 빈칸을 정답으로 채우면 완성 상태가 된다', () => {
    const state = solveAll();
    expect(state.values).toEqual(puzzle.solution);
    expect(state.status).toBe('solved');
  });

  it('한 칸이라도 틀리면 완성이 아니다', () => {
    const actions: GameAction[] = [];
    puzzle.givens.forEach((value, index) => {
      if (value === 0) {
        const digit = index === firstEmpty ? wrong : puzzle.solution[index]!;
        actions.push({ type: 'select', index }, { type: 'input', digit });
      }
    });
    expect(run(...actions).status).toBe('playing');
  });

  it('완성한 뒤에는 보드를 바꾸지 않는다', () => {
    const solved = solveAll();
    const afterInput = gameReducer(gameReducer(solved, { type: 'select', index: firstEmpty }), {
      type: 'erase',
    });
    expect(afterInput.values).toEqual(puzzle.solution);
  });
});

describe('실행 취소·다시 하기', () => {
  const second = puzzle.givens.findIndex((value, index) => value === 0 && index > firstEmpty);

  it('입력을 되돌리고 다시 적용하며, 바뀐 칸을 선택한다', () => {
    const typed = run(
      { type: 'select', index: firstEmpty },
      { type: 'input', digit: wrong },
      { type: 'select', index: second },
    );
    const undone = gameReducer(typed, { type: 'undo' });
    expect(undone.values[firstEmpty]).toBe(0);
    expect(undone.selected).toBe(firstEmpty);
    expect(canUndo(undone)).toBe(false);
    expect(canRedo(undone)).toBe(true);

    const redone = gameReducer(undone, { type: 'redo' });
    expect(redone.values[firstEmpty]).toBe(wrong);
    expect(canRedo(redone)).toBe(false);
  });

  it('메모 변경과 지우기도 되돌린다', () => {
    const state = run(
      { type: 'select', index: firstEmpty },
      { type: 'toggleNoteMode' },
      { type: 'input', digit: 4 },
      { type: 'erase' },
      { type: 'undo' },
    );
    expect(noteDigits(state.notes[firstEmpty]!)).toEqual([4]);
    expect(noteDigits(gameReducer(state, { type: 'undo' }).notes[firstEmpty]!)).toEqual([]);
  });

  it('이웃 메모 자동 제거도 한 번에 되돌린다', () => {
    const peer = peersOf(firstEmpty).find((index) => puzzle.givens[index] === 0)!;
    const noted = run(
      { type: 'toggleNoteMode' },
      { type: 'select', index: peer },
      { type: 'input', digit: answer },
      { type: 'toggleNoteMode' },
      { type: 'select', index: firstEmpty },
      { type: 'input', digit: answer },
    );
    expect(hasNote(noted.notes[peer]!, answer)).toBe(false);
    expect(hasNote(gameReducer(noted, { type: 'undo' }).notes[peer]!, answer)).toBe(true);
  });

  it('새로 입력하면 다시 하기 기록을 버린다', () => {
    const state = run(
      { type: 'select', index: firstEmpty },
      { type: 'input', digit: wrong },
      { type: 'undo' },
      { type: 'select', index: second },
      { type: 'input', digit: 1 },
    );
    expect(canRedo(state)).toBe(false);
  });

  it('보드가 바뀌지 않은 동작은 기록하지 않는다', () => {
    const state = run(
      { type: 'select', index: firstGiven },
      { type: 'input', digit: 1 },
      { type: 'erase' },
      { type: 'select', index: firstEmpty },
      { type: 'erase' },
      { type: 'move', dRow: 1, dCol: 0 },
      { type: 'toggleNoteMode' },
    );
    expect(state.past).toHaveLength(0);
  });

  it('기록이 없으면 아무것도 하지 않는다', () => {
    const state = createGame(puzzle);
    expect(gameReducer(state, { type: 'undo' })).toBe(state);
    expect(gameReducer(state, { type: 'redo' })).toBe(state);
  });

  it(`기록은 최근 ${HISTORY_LIMIT}번까지만 남긴다`, () => {
    let state = run({ type: 'select', index: firstEmpty }, { type: 'toggleNoteMode' });
    for (let i = 0; i < HISTORY_LIMIT + 10; i++) state = gameReducer(state, { type: 'input', digit: 1 });
    expect(state.past).toHaveLength(HISTORY_LIMIT);
  });

  it('완성한 뒤에는 되돌리지 않는다', () => {
    const actions: GameAction[] = [];
    puzzle.givens.forEach((value, index) => {
      if (value === 0) actions.push({ type: 'select', index }, { type: 'input', digit: puzzle.solution[index]! });
    });
    const solved = run(...actions);
    expect(canUndo(solved)).toBe(false);
    expect(gameReducer(solved, { type: 'undo' })).toBe(solved);
  });
});

describe('힌트', () => {
  it('남은 힌트를 1씩 쓰고 0 아래로는 내려가지 않는다', () => {
    let state = createGame(puzzle, 2);
    expect(canUseHint(state)).toBe(true);
    state = gameReducer(state, { type: 'useHint' });
    state = gameReducer(state, { type: 'useHint' });
    expect(state.hintsLeft).toBe(0);
    expect(canUseHint(state)).toBe(false);
    expect(gameReducer(state, { type: 'useHint' })).toBe(state);
  });

  it('힌트 사용은 실행 취소로 돌아오지 않는다', () => {
    let state = createGame(puzzle, 1);
    state = gameReducer(state, { type: 'select', index: firstEmpty });
    state = gameReducer(state, { type: 'input', digit: wrong });
    state = gameReducer(state, { type: 'useHint' });
    state = gameReducer(state, { type: 'undo' });
    expect(state.hintsLeft).toBe(0);
  });

  it('정답과 다른 첫 숫자를 찾는다 (주어진 숫자·정답 숫자는 제외)', () => {
    const second = puzzle.givens.findIndex((v, i) => v === 0 && i > firstEmpty);
    let state = createGame(puzzle);
    expect(findWrongValue(state)).toBeNull();
    state = gameReducer(state, { type: 'select', index: firstEmpty });
    state = gameReducer(state, { type: 'input', digit: answer });
    state = gameReducer(state, { type: 'select', index: second });
    state = gameReducer(state, { type: 'input', digit: (puzzle.solution[second]! % 9) + 1 });
    expect(findWrongValue(state)).toEqual({
      kind: 'wrongValue',
      cell: second,
      digit: (puzzle.solution[second]! % 9) + 1,
    });
  });

  it('틀린 숫자 힌트를 적용하면 그 숫자를 지우고 칸을 선택하며, 실행 취소로 되돌릴 수 있다', () => {
    let state = run({ type: 'select', index: firstEmpty }, { type: 'input', digit: wrong }, { type: 'select', index: 0 });
    const hint = findWrongValue(state)!;
    state = gameReducer(state, { type: 'applyHint', hint });
    expect(state.values[firstEmpty]).toBe(0);
    expect(state.selected).toBe(firstEmpty);
    expect(gameReducer(state, { type: 'undo' }).values[firstEmpty]).toBe(wrong);
  });

  it('배치 힌트는 숫자를 넣고 이웃의 같은 숫자 메모를 지운다', () => {
    const peer = peersOf(firstEmpty).find((index) => puzzle.givens[index] === 0)!;
    let state = run({ type: 'toggleNoteMode' }, { type: 'select', index: peer }, { type: 'input', digit: answer });
    state = gameReducer(state, {
      type: 'applyHint',
      hint: {
        kind: 'technique',
        tactic: 'nakedSingle',
        action: 'place',
        digit: answer,
        focusCell: firstEmpty,
        regionCells: [],
        patternCells: [firstEmpty],
        patternDigits: [answer],
        placements: [{ index: firstEmpty, digit: answer }],
        eliminations: [],
        candidates: Array(81).fill(0),
      },
    });
    expect(state.values[firstEmpty]).toBe(answer);
    expect(hasNote(state.notes[peer]!, answer)).toBe(false);
  });

  it('후보 지우기 힌트는 메모가 없던 칸을 힌트의 후보로 채운 뒤 지운다', () => {
    const candidates = Array<number>(81).fill(0);
    candidates[firstEmpty] = (1 << 2) | (1 << 5) | (1 << 8);
    const state = gameReducer(createGame(puzzle), {
      type: 'applyHint',
      hint: {
        kind: 'technique',
        tactic: 'pointing',
        action: 'eliminate',
        digit: 5,
        focusCell: firstEmpty,
        regionCells: [],
        patternCells: [],
        patternDigits: [5],
        placements: [],
        eliminations: [{ index: firstEmpty, digit: 5 }],
        candidates,
      },
    });
    expect(noteDigits(state.notes[firstEmpty]!)).toEqual([2, 8]);
  });

  it('메모 점검 힌트: 들어갈 수 없는 메모를 지우고, 빠진 메모를 더한다', () => {
    let state = run({ type: 'select', index: firstEmpty }, { type: 'toggleNoteMode' }, { type: 'input', digit: 4 });
    state = gameReducer(state, { type: 'applyHint', hint: { kind: 'impossibleNote', cell: firstEmpty, digit: 4 } });
    expect(state.notes[firstEmpty]).toBe(0);
    state = gameReducer(state, { type: 'applyHint', hint: { kind: 'missingNote', cell: firstEmpty, digit: 6 } });
    expect(noteDigits(state.notes[firstEmpty]!)).toEqual([6]);
  });

  it('주어진 숫자 칸을 바꾸는 힌트나 바뀌는 것이 없는 힌트는 무시한다', () => {
    const state = createGame(puzzle);
    expect(gameReducer(state, { type: 'applyHint', hint: { kind: 'wrongValue', cell: firstGiven, digit: 1 } })).toBe(state);
    expect(gameReducer(state, { type: 'applyHint', hint: { kind: 'impossibleNote', cell: firstEmpty, digit: 4 } })).toBe(state);
  });
});

describe('후보 보기', () => {
  it('켜고 끄며, 보드·메모·실행 취소 기록은 바꾸지 않는다', () => {
    const before = run({ type: 'select', index: firstEmpty }, { type: 'input', digit: wrong });
    const on = gameReducer(before, { type: 'toggleCandidates' });
    expect(on.showCandidates).toBe(true);
    expect(on.values).toBe(before.values);
    expect(on.notes).toBe(before.notes);
    expect(on.past).toBe(before.past);
    expect(gameReducer(on, { type: 'toggleCandidates' }).showCandidates).toBe(false);
  });
});

describe('completedDigits', () => {
  it('보드에 9개가 모두 놓인 숫자만 돌려준다', () => {
    expect(completedDigits(puzzle.solution)).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]));
    expect(completedDigits(Array(81).fill(0)).size).toBe(0);
    const values = [...puzzle.solution];
    values[firstEmpty] = 0;
    expect(completedDigits(values).has(answer)).toBe(false);
    expect(completedDigits(values).size).toBe(8);
  });

  it('정답과 비교하지 않는다 (틀린 숫자로 9개가 되어도 완료로 본다)', () => {
    const values = [...puzzle.solution];
    values[firstEmpty] = wrong; // answer는 8개, wrong은 10개
    const done = completedDigits(values);
    expect(done.has(wrong)).toBe(true);
    expect(done.has(answer)).toBe(false);
  });
});
