// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { PuzzleLevel } from './engine/difficulty';
import { createPuzzle, type Puzzle } from './engine/puzzle';
import { dailySeed } from './engine/seed';
import { DIFFICULTY_KEY, SAVE_KEY, loadDailyRecord, saveGame, toSavedGame } from './game/persistence';
import { createGame, gameReducer } from './game/state';
import { renderWithI18n } from './test/render';

// 퍼즐 생성을 테스트가 직접 끝낸다.
type Deferred = { level: string; seed: number; resolve: (p: Puzzle) => void; reject: (e: Error) => void };
const requests: Deferred[] = [];

vi.mock('./workers/generatePuzzle', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./workers/generatePuzzle')>();
  return {
    ...actual,
    generatePuzzle: vi.fn(
      (level: string, seed: number) =>
        new Promise<Puzzle>((resolve, reject) => requests.push({ level, seed, resolve, reject })),
    ),
  };
});

const easy = createPuzzle('L2', 4242);
/** 높은 레벨은 생성이 느리므로 쉬운 퍼즐에 레벨만 바꿔 쓴다. (화면 흐름만 확인한다) */
const asLevel = (level: PuzzleLevel, seed: number): Puzzle => ({ ...easy, difficulty: level, seed });

const resolveLast = (puzzle: Puzzle) =>
  act(async () => {
    requests.at(-1)!.resolve(puzzle);
  });

const cells = () => within(screen.getByRole('grid')).getAllByRole('gridcell');
const savedJson = () => JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');

beforeEach(() => {
  requests.length = 0;
  localStorage.clear();
  window.history.replaceState(null, '', '/sudoum-sudoku/');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** 그 난이도·seed의 퍼즐이 보드에 올라왔다. (막대에는 난이도만 보이고 seed는 저장에서 확인한다) */
function expectReady(difficulty: string, seed: number) {
  expect(cells()).toHaveLength(81);
  expect(document.querySelector('.game-bar .meta')?.textContent).toBe(difficulty);
  expect(document.querySelector('.game-bar .meta-tag')).toBeNull();
  expect(savedJson().puzzle.seed).toBe(seed);
}

/** 막대에 오늘의 퍼즐 표시와 난이도가 두 줄로 보인다. */
function expectDailyMeta(difficulty: string) {
  const meta = document.querySelector('.game-bar .meta')!;
  expect(meta.querySelector('.meta-tag')?.textContent).toBe('Daily');
  expect(meta.querySelector('.meta-difficulty')?.textContent).toBe(difficulty);
}

/** 모든 빈칸에 정답을 넣는다. */
function solve(puzzle: Puzzle) {
  puzzle.givens.forEach((value, index) => {
    if (value !== 0) return;
    fireEvent.click(cells()[index]!);
    fireEvent.keyDown(window, { key: String(puzzle.solution[index]) });
  });
}

/** 빈칸 하나에 숫자를 넣은 진행 중 게임을 저장해 둔다. */
function saveProgress(puzzle: Puzzle = easy) {
  const firstEmpty = puzzle.givens.findIndex((value) => value === 0);
  let state = createGame(puzzle);
  state = gameReducer(state, { type: 'select', index: firstEmpty });
  state = gameReducer(state, { type: 'input', digit: 9 });
  saveGame(toSavedGame('easy', state));
  return firstEmpty;
}

describe('App', () => {
  it('저장이 없으면 기본 난이도(쉬움)로 퍼즐을 만들고, 만드는 동안 안내를 보여 준다', async () => {
    renderWithI18n(<App />);
    expect(screen.getByRole('status').textContent).toContain('Creating a puzzle (Easy)');
    expect(screen.queryByRole('grid')).toBeNull();
    expect(requests.map((r) => r.level)).toEqual(['L2']);

    await resolveLast(easy);
    expect(cells()).toHaveLength(81);
    expectReady('Easy', easy.seed);
    // 시작하자마자 저장한다.
    expect(savedJson().puzzle.seed).toBe(easy.seed);
  });

  it('마지막으로 고른 난이도로 시작한다', () => {
    localStorage.setItem(DIFFICULTY_KEY, 'expert');
    renderWithI18n(<App />);
    expect(requests.map((r) => r.level)).toEqual(['L7']);
  });

  it('저장된 게임이 있으면 생성 없이 이어서 한다', () => {
    const firstEmpty = easy.givens.findIndex((value) => value === 0);
    let state = createGame(easy);
    state = gameReducer(state, { type: 'select', index: firstEmpty });
    state = gameReducer(state, { type: 'input', digit: 9 });
    saveGame(toSavedGame('easy', state));

    renderWithI18n(<App />);
    expect(requests).toHaveLength(0);
    expect(cells()[firstEmpty]!.textContent).toBe('9');
  });

  it('입력하면 진행 상황을 저장한다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const firstEmpty = easy.givens.findIndex((value) => value === 0);
    await user.click(cells()[firstEmpty]!);
    await user.keyboard('7');
    expect(savedJson().values[firstEmpty]).toBe(7);
  });

  it('새 게임 메뉴에서 난이도를 골라야 새 퍼즐을 시작한다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);

    const toggle = screen.getByRole('button', { name: 'New game' });
    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    // 현재 난이도에 포커스가 간다.
    expect(document.activeElement?.textContent).toContain('Easy');

    await user.click(screen.getByRole('button', { name: 'Hard' }));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(requests.map((r) => r.level)).toEqual(['L2', 'L5']);
    expect(screen.getByRole('status').textContent).toContain('Hard');
    expect(localStorage.getItem(DIFFICULTY_KEY)).toBe('hard');
    // 새 퍼즐을 만드는 동안 이전 게임의 저장은 지운다.
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();

    await resolveLast(asLevel('L5', 31337));
    expectReady('Hard', 31337);
    expect(savedJson().difficulty).toBe('hard');
  });

  it('메뉴는 Esc나 취소로 닫고, 닫으면 새 게임 버튼으로 포커스를 돌려준다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const toggle = screen.getByRole('button', { name: 'New game' });

    await user.click(toggle);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Hard' })).toBeNull();
    expect(document.activeElement).toBe(toggle);

    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Hard' })).toBeNull();
    expect(requests).toHaveLength(1);
  });

  it('☰ 메뉴와 새 게임 메뉴는 동시에 열리지 않는다 (한쪽을 열면 다른 쪽이 닫힘)', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const menu = screen.getByRole('button', { name: 'Menu' });
    const newGame = screen.getByRole('button', { name: 'New game' });

    await user.click(newGame);
    expect(newGame.getAttribute('aria-expanded')).toBe('true');
    await user.click(menu);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(newGame.getAttribute('aria-expanded')).toBe('false');

    await user.click(newGame);
    expect(newGame.getAttribute('aria-expanded')).toBe('true');
    expect(menu.getAttribute('aria-expanded')).toBe('false');

    // Esc 한 번에 열린 메뉴 하나만 닫힌다.
    await user.keyboard('{Escape}');
    expect(newGame.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(newGame);
  });

  it('메뉴가 열린 채 보드 칸을 누르면 메뉴는 닫히고 칸은 선택된다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const firstEmpty = easy.givens.findIndex((value) => value === 0);
    for (const name of ['Menu', 'New game']) {
      const toggle = screen.getByRole('button', { name });
      await user.click(toggle);
      await user.click(cells()[firstEmpty]!);
      expect(toggle.getAttribute('aria-expanded'), name).toBe('false');
      expect(cells()[firstEmpty]!.getAttribute('aria-selected'), name).toBe('true');
    }
  });

  it('☰ 메뉴가 열려 있는 동안 누른 숫자 키는 보드에 입력하지 않는다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const firstEmpty = easy.givens.findIndex((value) => value === 0);
    await user.click(cells()[firstEmpty]!);
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    await user.keyboard('5');
    expect(cells()[firstEmpty]!.textContent).toBe('');
  });

  it('메뉴 안에서 누른 숫자 키는 보드에 입력하지 않는다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const firstEmpty = easy.givens.findIndex((value) => value === 0);
    await user.click(cells()[firstEmpty]!);
    await user.click(screen.getByRole('button', { name: 'New game' }));
    await user.keyboard('5');
    expect(cells()[firstEmpty]!.textContent).toBe('');
  });

  it('새 게임을 연달아 요청하면 마지막 요청만 반영한다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    await user.click(screen.getByRole('button', { name: 'New game' }));
    await user.click(screen.getByRole('button', { name: 'Hard' }));
    await user.click(screen.getByRole('button', { name: 'New game' }));
    await user.click(screen.getByRole('button', { name: 'Master' }));

    const [, hard, master] = requests;
    await act(async () => master!.resolve(asLevel('L9', 1010)));
    await act(async () => hard!.resolve(asLevel('L5', 606))); // 늦게 끝난 이전 요청
    expectReady('Master', 1010);
  });

  it('생성에 실패하면 안내와 다시 시도 버튼을 보여 준다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await act(async () => requests[0]!.reject(new Error('boom')));
    expect(screen.getByRole('status').textContent).toContain('Could not create a puzzle');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(requests.map((r) => r.level)).toEqual(['L2', 'L2']);
    await resolveLast(easy);
    expect(cells()).toHaveLength(81);
  });

  it('완성하면 저장을 지운다', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    easy.givens.forEach((value, index) => {
      if (value !== 0) return;
      fireEvent.click(cells()[index]!);
      fireEvent.keyDown(window, { key: String(easy.solution[index]) });
    });
    expect(screen.getByText('Solved! Well done.')).toBeTruthy();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
  });

  it('도움말을 열고 닫으며, 닫으면 도움말 버튼으로 포커스를 돌려준다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);

    const help = screen.getByRole('button', { name: 'How to play' });
    expect(help.getAttribute('aria-haspopup')).toBe('dialog');
    await user.click(help);
    const dialog = screen.getByRole('dialog', { name: 'Guide' }) as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(within(dialog).getByText(/exactly once/)).toBeTruthy();
    expect(within(dialog).getByText('Ctrl/⌘ + Z')).toBeTruthy();
    // 열면 닫기 버튼에 포커스가 간다.
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close' }));

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(help);
  });

  it('도움말이 열려 있는 동안 누른 숫자 키는 보드에 입력하지 않는다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const firstEmpty = easy.givens.findIndex((value) => value === 0);
    await user.click(cells()[firstEmpty]!);
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    await user.keyboard('5');
    expect(cells()[firstEmpty]!.textContent).toBe('');
  });

  // 실제 Esc 키 동작은 Chrome(CDP)에서 확인했다. 여기서는 close 이벤트 경로만 검증한다.
  it('대화상자가 버튼 밖의 방법으로 닫혀도(close 이벤트) 상태를 닫힘으로 맞춘다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    const help = screen.getByRole('button', { name: 'How to play' });
    await user.click(help);
    const dialog = screen.getByRole('dialog') as HTMLDialogElement;
    act(() => dialog.close());
    expect(document.activeElement).toBe(help);
    // 다시 열 수 있어야 한다. (상태가 열림으로 남아 있으면 버튼을 눌러도 열리지 않는다)
    await user.click(help);
    expect(dialog.open).toBe(true);
  });

  it('후보 보기 설정을 기억해 새 게임에도 적용한다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    await user.click(screen.getByRole('button', { name: /Candidates/ }));
    expect(localStorage.getItem('sudoum.showCandidates')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'New game' }));
    await user.click(screen.getByRole('button', { name: /^Easy/ }));
    await resolveLast(asLevel('L2', 777));
    expect(screen.getByRole('button', { name: /Candidates/ }).getAttribute('aria-pressed')).toBe('true');
  });

  describe('힌트 (실제 계산)', () => {
    /** 보통(힌트 1회)으로 시작한다. 퍼즐은 쉬운 퍼즐에 레벨만 바꿔 쓴다. */
    async function startMedium() {
      localStorage.setItem(DIFFICULTY_KEY, 'medium');
      renderWithI18n(<App />);
      expect(requests.map((r) => r.level)).toEqual(['L3']);
      await resolveLast(asLevel('L3', 4242));
      return screen.getByRole('button', { name: 'Hint 1' }) as HTMLButtonElement;
    }

    it('쉬움은 힌트가 0회라 버튼이 비활성이다', async () => {
      renderWithI18n(<App />);
      await resolveLast(easy);
      expect((screen.getByRole('button', { name: 'Hint 0' }) as HTMLButtonElement).disabled).toBe(true);
    });

    it('힌트를 보여 주면 1회를 쓰고, 적용하면 정답을 채우며 숫자 패드로 돌아온다', async () => {
      const user = userEvent.setup();
      const button = await startMedium();
      await user.click(button);

      const panel = await screen.findByRole('region', { name: /Single|Pointing|Pair/ });
      expect(within(panel).getByRole('button', { name: 'Apply' })).toBeTruthy();
      // 포커스는 힌트 영역이 그려진 뒤 effect에서 옮기므로 기다린다. (바로 검사하면 간헐적으로 실패한다)
      await waitFor(() => expect(document.activeElement?.textContent).toBe('Apply'));
      expect(screen.queryByRole('button', { name: 'Enter 1' })).toBeNull(); // 숫자 패드 대신 힌트
      expect(savedJson().hintsLeft).toBe(0);

      const focus = cells().findIndex((cell) => cell.hasAttribute('data-hint-focus'));
      expect(focus).toBeGreaterThanOrEqual(0);
      expect(cells()[focus]!.getAttribute('aria-label')).toMatch(/, hint$/);

      await user.click(within(panel).getByRole('button', { name: 'Apply' }));
      expect(screen.queryByRole('region')).toBeNull();
      expect(screen.getByRole('button', { name: 'Enter 1' })).toBeTruthy();
      // 다 쓴 힌트 버튼은 도구 줄에서 비활성이다.
      expect((screen.getByRole('button', { name: 'Hint 0' }) as HTMLButtonElement).disabled).toBe(true);
      expect(cells()[focus]!.textContent).toBe(String(easy.solution[focus]));
      // 적용하면 바뀐 칸으로 포커스가 간다.
      expect(document.activeElement).toBe(cells()[focus]);
    });

    it('틀린 숫자가 있으면 다음 수보다 먼저 그 칸을 알려 주고, 적용하면 지운다', async () => {
      const user = userEvent.setup();
      const button = await startMedium();
      const firstEmpty = easy.givens.findIndex((value) => value === 0);
      const wrong = (easy.solution[firstEmpty]! % 9) + 1;
      await user.click(cells()[firstEmpty]!);
      await user.keyboard(String(wrong));
      await user.click(button);

      const panel = screen.getByRole('region', { name: 'Wrong number' });
      expect(panel.textContent).toContain(`The ${wrong} in`);
      expect(cells()[firstEmpty]!.hasAttribute('data-hint-wrong')).toBe(true);
      await user.click(within(panel).getByRole('button', { name: 'Apply' }));
      expect(cells()[firstEmpty]!.textContent).toBe('');
    });

    it('Esc로 닫고, 남은 힌트가 없어 버튼이 비활성이면 보드 칸으로 포커스를 옮긴다 (횟수는 이미 썼다)', async () => {
      const user = userEvent.setup();
      const button = await startMedium();
      await user.click(button);
      await screen.findByRole('region');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('region')).toBeNull();
      expect((screen.getByRole('button', { name: 'Hint 0' }) as HTMLButtonElement).disabled).toBe(true);
      expect(document.activeElement?.getAttribute('role')).toBe('gridcell');
    });

    it('힌트와 새 게임 메뉴가 함께 열려 있으면 Esc 한 번에 메뉴만 닫고 메뉴 버튼으로 포커스를 돌려준다', async () => {
      const user = userEvent.setup();
      const button = await startMedium();
      await user.click(button);
      await screen.findByRole('region');
      const toggle = screen.getByRole('button', { name: 'New game' });
      await user.click(toggle);
      expect(toggle.getAttribute('aria-expanded')).toBe('true');

      await user.keyboard('{Escape}');
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(screen.getByRole('region')).toBeTruthy(); // 힌트는 그대로
      expect(document.activeElement).toBe(toggle);

      // 한 번 더 누르면 이제 힌트를 닫는다.
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('region')).toBeNull();
    });

    it('마우스로 도움말을 열면 열려 있던 메뉴는 닫힌다', async () => {
      const user = userEvent.setup();
      await startMedium();
      const toggle = screen.getByRole('button', { name: 'New game' });
      await user.click(toggle);
      await user.click(screen.getByRole('button', { name: 'How to play' }));
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
    });

    it('메뉴를 연 채 도움말을 열면, 대화상자 안의 Esc는 메뉴가 가로채지 않는다', async () => {
      const user = userEvent.setup();
      await startMedium();
      const toggle = screen.getByRole('button', { name: 'New game' });
      await user.click(toggle);
      // 마우스로 도움말 버튼을 누르면 바깥 클릭으로 메뉴가 닫힌다. 키보드로 열면 메뉴가 열린 채 남으므로 이 경로를 검사한다.
      screen.getByRole('button', { name: 'How to play' }).focus();
      await user.keyboard('{Enter}');
      const dialog = screen.getByRole('dialog') as HTMLDialogElement;
      expect(dialog.open).toBe(true);
      expect(toggle.getAttribute('aria-expanded')).toBe('true');

      const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      act(() => {
        within(dialog).getByRole('button', { name: 'Close' }).dispatchEvent(esc);
      });
      // 메뉴가 preventDefault()하면 브라우저가 대화상자를 닫지 못한다.
      expect(esc.defaultPrevented).toBe(false);
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
    });

    it('힌트의 "이 기법 배우기"는 도움말을 그 기법 설명으로 열고, 닫으면 그 버튼으로 포커스를 돌려준다', async () => {
      const user = userEvent.setup();
      const button = await startMedium();
      await user.click(button);
      const panel = await screen.findByRole('region');
      const title = within(panel).getByRole('heading').textContent!;
      const learn = within(panel).getByRole('button', { name: 'Learn this technique' });
      await user.click(learn);

      const dialog = screen.getByRole('dialog', { name: 'Guide' }) as HTMLDialogElement;
      expect(dialog.open).toBe(true);
      const selectedTab = within(dialog).getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')!;
      expect(['Basic solving', 'Advanced solving']).toContain(selectedTab.textContent);
      const chip = dialog.querySelector('.lesson-chips [aria-pressed="true"]')!;
      expect(chip.textContent).toBe(title); // 힌트의 기법 이름과 같은 설명
      expect(within(dialog).getByRole('tabpanel').querySelector('h3')!.textContent).toBe(title);

      await user.click(within(dialog).getByRole('button', { name: 'Close' }));
      expect(document.activeElement).toBe(learn);
      expect(screen.getByRole('region')).toBeTruthy(); // 힌트는 그대로
    });

    it('도움말 버튼으로 열면 플레이 방법 탭부터 보여 준다', async () => {
      const user = userEvent.setup();
      const button = await startMedium();
      await user.click(button);
      await user.click(within(await screen.findByRole('region')).getByRole('button', { name: 'Learn this technique' }));
      await user.click(within(screen.getByRole('dialog', { name: 'Guide' })).getByRole('button', { name: 'Close' }));
      await user.click(screen.getByRole('button', { name: 'How to play' }));
      const dialog = screen.getByRole('dialog', { name: 'Guide' });
      const selectedTab = within(dialog).getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')!;
      expect(selectedTab.textContent).toBe('How to play');
    });

    it('힌트를 보는 중에 보드를 바꾸면 힌트를 닫는다', async () => {
      const user = userEvent.setup();
      const button = await startMedium();
      await user.click(button);
      await screen.findByRole('region');
      const other = easy.givens.findIndex((value, index) => value === 0 && !cells()[index]!.hasAttribute('data-hint-focus'));
      await user.click(cells()[other]!);
      await user.keyboard(String(easy.solution[other]));
      expect(screen.queryByRole('region')).toBeNull();
    });
  });
});

describe('공유 링크', () => {
  const open = (search: string) => window.history.replaceState(null, '', `/sudoum-sudoku/${search}`);

  it('링크로 열면 링크의 레벨·seed로 퍼즐을 만들고, 주소창의 매개변수는 지운다', async () => {
    open('?d=medium&l=L3&s=555');
    renderWithI18n(<App />);
    expect(requests.map((r) => [r.level, r.seed])).toEqual([['L3', 555]]);
    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/sudoum-sudoku/');
    await resolveLast(asLevel('L3', 555));
    expectReady('Medium', 555);
    expect(savedJson().puzzle.seed).toBe(555);
  });

  it('진행 중인 게임이 있으면 먼저 묻고, "하던 게임 계속"은 생성 없이 이어서 한다', async () => {
    const user = userEvent.setup();
    const firstEmpty = saveProgress();
    open('?d=medium&l=L3&s=555');
    renderWithI18n(<App />);
    expect(requests).toHaveLength(0);
    expect(screen.queryByRole('grid')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Shared puzzle' })).toBeTruthy();
    expect(screen.getByText('You received a Medium puzzle. You also have a game in progress (Easy). What would you like to do?')).toBeTruthy();
    // 묻는 동안 저장은 그대로 둔다.
    expect(savedJson().values[firstEmpty]).toBe(9);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Start shared puzzle' }));

    await user.click(screen.getByRole('button', { name: 'Continue my game' }));
    expect(requests).toHaveLength(0);
    expect(cells()[firstEmpty]!.textContent).toBe('9');
    expect(savedJson().values[firstEmpty]).toBe(9);
  });

  it('"받은 퍼즐 시작"은 하던 게임을 지우고 받은 퍼즐을 만든다', async () => {
    const user = userEvent.setup();
    saveProgress();
    open('?d=hard&l=L5&s=31337');
    renderWithI18n(<App />);
    await user.click(screen.getByRole('button', { name: 'Start shared puzzle' }));
    expect(requests.map((r) => [r.level, r.seed])).toEqual([['L5', 31337]]);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    await resolveLast(asLevel('L5', 31337));
    expectReady('Hard', 31337);
  });

  it('아무것도 하지 않은 게임이면 묻지 않고 받은 퍼즐을 시작한다', () => {
    saveGame(toSavedGame('easy', createGame(easy)));
    open('?d=medium&l=L3&s=555');
    renderWithI18n(<App />);
    expect(screen.queryByRole('heading', { name: 'Shared puzzle' })).toBeNull();
    expect(requests.map((r) => r.seed)).toEqual([555]);
  });

  it('하던 게임이 바로 그 퍼즐이면 묻지 않고 이어서 한다', () => {
    const firstEmpty = saveProgress();
    open(`?d=easy&l=L2&s=${easy.seed}`);
    renderWithI18n(<App />);
    expect(requests).toHaveLength(0);
    expect(cells()[firstEmpty]!.textContent).toBe('9');
  });

  it('잘못된 링크는 무시하고 평소처럼 시작한다', () => {
    const firstEmpty = saveProgress();
    open('?d=medium&l=L9&s=555');
    renderWithI18n(<App />);
    expect(requests).toHaveLength(0);
    expect(cells()[firstEmpty]!.textContent).toBe('9');
  });

  describe('공유 버튼 (☰ 메뉴)', () => {
    afterEach(() => {
      for (const key of ['clipboard', 'share', 'canShare']) delete (window.navigator as unknown as Record<string, unknown>)[key];
    });
    /** userEvent.setup()이 navigator.clipboard를 자기 것으로 바꾸므로, 그 뒤에 브라우저 기능을 흉내 낸다. */
    async function openShare(stub: (nav: Record<string, unknown>) => void) {
      const user = userEvent.setup();
      const nav: Record<string, unknown> = {};
      stub(nav);
      for (const [key, value] of Object.entries(nav)) {
        Object.defineProperty(window.navigator, key, { configurable: true, value });
      }
      renderWithI18n(<App />);
      await resolveLast(easy);
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      return { user, button: screen.getByRole('button', { name: 'Share this puzzle' }) };
    }
    // 테스트에서는 Vite base가 '/'일 수 있으므로 BASE_URL로 기대값을 만든다. (배포 경로는 build로 확인)
    const expectedUrl = `${window.location.origin}${import.meta.env.BASE_URL}?d=easy&l=L2&s=${easy.seed}`;

    it('PC에서는 링크를 복사한다', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      const { user, button } = await openShare((nav) => {
        nav.clipboard = { writeText };
        nav.share = vi.fn(); // PC 브라우저에도 공유 기능은 있을 수 있다.
      });
      await user.click(button);
      expect(writeText).toHaveBeenCalledWith(expectedUrl);
      expect(screen.getByText('Link copied.')).toBeTruthy();
    });

    it('휴대폰에서는 시스템 공유 창을 쓴다', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      const writeText = vi.fn();
      vi.spyOn(window, 'matchMedia').mockImplementation(
        (query) => ({ matches: query === '(pointer: coarse)', media: query }) as MediaQueryList,
      );
      const { user, button } = await openShare((nav) => {
        nav.share = share;
        nav.canShare = () => true;
        nav.clipboard = { writeText };
      });
      await user.click(button);
      expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: expectedUrl, title: 'Sudoum Sudoku' }));
      expect(writeText).not.toHaveBeenCalled();
    });

    it('복사할 수 없으면 링크를 보여 준다', async () => {
      const { user, button } = await openShare((nav) => {
        nav.clipboard = { writeText: vi.fn().mockRejectedValue(new Error('denied')) };
      });
      await user.click(button);
      expect((screen.getByRole('textbox', { name: 'Share link' }) as HTMLInputElement).value).toBe(expectedUrl);
      expect(screen.getByText('Copy the link below to share it.')).toBeTruthy();
    });

    it('링크 옆 복사 버튼: 클립보드가 되면 복사하고 링크는 그대로 보여 준다', async () => {
      const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(undefined);
      const { user, button } = await openShare((nav) => {
        nav.clipboard = { writeText };
      });
      await user.click(button);
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      expect(writeText).toHaveBeenLastCalledWith(expectedUrl);
      expect(screen.getByText('Link copied.')).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Copy' }));
      expect(screen.getByRole('textbox', { name: 'Share link' })).toBeTruthy();
    });

    it('링크 옆 복사 버튼: 클립보드 API가 안 되면 링크를 선택해 execCommand로 복사한다', async () => {
      const execCommand = vi.fn().mockReturnValue(true);
      Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
      const { user, button } = await openShare((nav) => {
        nav.clipboard = { writeText: vi.fn().mockRejectedValue(new Error('denied')) };
      });
      await user.click(button);
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      expect(execCommand).toHaveBeenCalledWith('copy');
      // 복사에 성공하면 포커스는 누른 복사 버튼에 남는다.
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Copy' }));
      expect(screen.getByText('Link copied.')).toBeTruthy();
      delete (document as unknown as Record<string, unknown>).execCommand;
    });

    it('링크 옆 복사 버튼: 둘 다 안 되면 직접 복사하라는 안내를 유지한다', async () => {
      Object.defineProperty(document, 'execCommand', { configurable: true, value: vi.fn().mockReturnValue(false) });
      const { user, button } = await openShare((nav) => {
        nav.clipboard = { writeText: vi.fn().mockRejectedValue(new Error('denied')) };
      });
      await user.click(button);
      await user.click(screen.getByRole('button', { name: 'Copy' }));
      expect(screen.getByText('Copy the link below to share it.')).toBeTruthy();
      // 직접 복사해야 하므로 링크를 선택한 입력란에 포커스를 둔다.
      expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Share link' }));
      delete (document as unknown as Record<string, unknown>).execCommand;
    });

    it('퍼즐을 만드는 동안은 공유할 수 없다', async () => {
      const user = userEvent.setup();
      renderWithI18n(<App />);
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      expect((screen.getByRole('button', { name: 'Share this puzzle' }) as HTMLButtonElement).disabled).toBe(true);
    });
  });
});

describe('오늘의 퍼즐', () => {
  beforeEach(() => {
    // 날짜만 고정한다. (타이머는 그대로 두어 userEvent가 동작하게)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 28, 12, 0));
  });

  async function startDaily(name: string) {
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'New game' }));
    await user.click(screen.getByRole('button', { name: 'Daily puzzle' }));
    await user.click(screen.getByRole('button', { name }));
    return user;
  }

  it('난이도를 고르면 오늘 날짜의 seed로 만들고, 오늘의 퍼즐로 저장한다', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    await startDaily('Medium');
    expect(requests.at(-1)).toMatchObject({ level: 'L3', seed: dailySeed('2026-11-28', 'medium') });
    await resolveLast(asLevel('L3', dailySeed('2026-11-28', 'medium')));
    expectDailyMeta('Medium');
    expect(savedJson().daily).toBe('2026-11-28');
    expect(savedJson().difficulty).toBe('medium');
  });

  it('지금 하고 있는 오늘의 퍼즐을 다시 고르면 처음부터 만들지 않는다', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    await startDaily('Easy');
    await resolveLast(asLevel('L2', dailySeed('2026-11-28', 'easy')));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'New game' }));
    // 오늘의 퍼즐을 하는 중이면 메뉴가 오늘의 퍼즐 쪽으로 열린다.
    expect(screen.getByRole('button', { name: 'Daily puzzle' }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: /^Easy/ }));
    expect(requests).toHaveLength(2);
  });

  it('완성하면 완료로 기록하고 연속 일수를 보여 준다', async () => {
    localStorage.setItem('sudoum.daily', JSON.stringify({ version: 1, completed: { '2026-11-27': ['hard'] } }));
    renderWithI18n(<App />);
    await resolveLast(easy);
    await startDaily('Easy');
    const puzzle = asLevel('L2', dailySeed('2026-11-28', 'easy'));
    await resolveLast(puzzle);
    solve(puzzle);
    expect(screen.getByText('Daily puzzle solved! Streak: 2 days.')).toBeTruthy();
    expect(loadDailyRecord()).toEqual({ '2026-11-28': ['easy'], '2026-11-27': ['hard'] });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'New game' }));
    expect(screen.getByText('Streak: 2 days')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Easy/ }).textContent).toContain('Done');
    expect(screen.getByRole('button', { name: /^Medium/ }).textContent).not.toContain('Done');
  });

  it('일반 퍼즐을 완성해도 오늘의 퍼즐 기록은 바뀌지 않는다', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    solve(easy);
    expect(screen.getByText('Solved! Well done.')).toBeTruthy();
    expect(localStorage.getItem('sudoum.daily')).toBeNull();
  });

  it('저장된 오늘의 퍼즐을 이어서 하면 오늘의 퍼즐로 보여 준다', () => {
    saveGame(toSavedGame('easy', createGame(easy), '2026-11-28'));
    renderWithI18n(<App />);
    expectDailyMeta('Easy');
  });
});

describe('타이머와 기록', () => {
  let now = 0;
  let visibility: DocumentVisibilityState = 'visible';
  beforeEach(() => {
    now = 0;
    visibility = 'visible';
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  });
  afterEach(() => {
    delete (document as unknown as Record<string, unknown>).visibilityState;
  });

  const timer = () => screen.getByRole('timer');
  const setVisibility = (next: DocumentVisibilityState) =>
    act(() => {
      visibility = next;
      document.dispatchEvent(new Event('visibilitychange'));
    });
  const statsJson = () => JSON.parse(localStorage.getItem('sudoum.stats') ?? 'null');

  it('막대에 난이도·타이머·새 게임 순서로 보이고, 시드와 힌트는 막대에 없다 (힌트는 도구 줄)', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    const bar = document.querySelector('.game-bar')!;
    const order = [...bar.querySelectorAll('.meta, [role="timer"], .new-game > button')].map(
      (el) => el.className || el.getAttribute('role'),
    );
    expect(order).toEqual(['meta', 'timer', 'tool compact']);
    expect(bar.querySelector('.hint-button')).toBeNull();
    expect(document.querySelector('.tools .hint-button')).not.toBeNull();
    expect(bar.textContent).not.toContain(String(easy.seed));
    expect(timer().textContent).toBe('00:00');
    expect(timer().getAttribute('aria-label')).toBe('Elapsed time 00:00');
  });

  it('보이는 동안만 재고, 화면을 벗어나면 멈추며 그때까지의 시간을 저장한다', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    now = 65_000;
    await waitFor(() => expect(timer().textContent).toBe('01:05'));

    await setVisibility('hidden');
    expect(savedJson().elapsedMs).toBe(65_000);
    now = 600_000; // 다른 탭에 있던 시간은 세지 않는다
    await setVisibility('visible');
    now = 610_000;
    await waitFor(() => expect(timer().textContent).toBe('01:15'));
  });

  it('화면이 보이는 채로 페이지를 떠나도(pagehide) 멈추고 저장하며, 뒤로 가기로 돌아오면(pageshow) 이어서 잰다', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    const firstEmpty = easy.givens.indexOf(0);
    fireEvent.click(cells()[firstEmpty]!);
    fireEvent.keyDown(window, { key: '9' });
    now = 20_000;
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(savedJson().elapsedMs).toBe(20_000);
    now = 500_000; // 다른 페이지에 있던 시간
    act(() => {
      window.dispatchEvent(new Event('pageshow'));
    });
    now = 505_000;
    await waitFor(() => expect(timer().textContent).toBe('00:25'));
  });

  it('이어서 하면 저장된 시간부터 잰다', async () => {
    let state = createGame(easy);
    state = gameReducer(state, { type: 'select', index: easy.givens.indexOf(0) });
    state = gameReducer(state, { type: 'input', digit: 9 });
    saveGame(toSavedGame('easy', state, null, 222_000));
    renderWithI18n(<App />);
    expect(timer().textContent).toBe('03:42');
    now = 1000;
    await waitFor(() => expect(timer().textContent).toBe('03:43'));
  });

  it('완성하면 타이머가 멈추고, 기록에 더한 뒤 이번 기록과 최고 기록을 비교해 보여 준다', async () => {
    localStorage.setItem(
      'sudoum.stats',
      JSON.stringify({
        version: 1,
        byDifficulty: { easy: { completed: 1, noHint: 1, totalMs: 60_000, bestMs: 60_000 } },
      }),
    );
    renderWithI18n(<App />);
    await resolveLast(easy);
    now = 90_000;
    solve(easy);
    expect(screen.getByText('Time 01:30 · Best 01:00')).toBeTruthy();
    expect(statsJson().byDifficulty.easy).toEqual({ completed: 2, noHint: 2, totalMs: 150_000, bestMs: 60_000 });
    // 완성한 뒤에는 시간이 가지 않는다.
    now = 200_000;
    await new Promise((r) => setTimeout(r, 600));
    expect(timer().textContent).toBe('01:30');
  });

  it('처음 완성하거나 더 빨리 완성하면 최고 기록이라고 알려 준다', async () => {
    renderWithI18n(<App />);
    await resolveLast(easy);
    now = 42_000;
    solve(easy);
    expect(screen.getByText('Time 00:42 · New best!')).toBeTruthy();
    expect(statsJson().byDifficulty.easy.bestMs).toBe(42_000);
  });

  it('힌트를 쓴 게임은 완료 수에는 넣고 최고 기록에는 넣지 않는다', async () => {
    const hard = asLevel('L5', 31337);
    saveGame(toSavedGame('hard', gameReducer(createGame(hard, 3), { type: 'useHint' })));
    renderWithI18n(<App />);
    now = 10_000;
    solve(hard);
    expect(screen.getByText('Time 00:10 · Hints used, so it does not count toward your best')).toBeTruthy();
    expect(statsJson().byDifficulty.hard).toEqual({ completed: 1, noHint: 0, totalMs: 10_000, bestMs: null });
  });

  it('☰ 메뉴에서 타이머를 숨기면 기억하고, 숨겨도 시간은 계속 재어 기록한다', async () => {
    const user = userEvent.setup();
    renderWithI18n(<App />);
    await resolveLast(easy);
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const toggle = screen.getByRole('checkbox', { name: 'Show timer' });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    await user.click(toggle);
    expect(screen.queryByRole('timer')).toBeNull();
    expect(localStorage.getItem('sudoum.showTimer')).toBe('false');

    now = 30_000;
    solve(easy);
    expect(statsJson().byDifficulty.easy.totalMs).toBe(30_000);
  });

  it('기록 대화상자: 난이도별 기록을 보여 주고, 확인을 거쳐 초기화하며, 닫으면 ☰ 버튼으로 포커스를 돌려준다', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'sudoum.stats',
      JSON.stringify({
        version: 1,
        byDifficulty: { medium: { completed: 3, noHint: 2, totalMs: 540_000, bestMs: 150_000 } },
      }),
    );
    localStorage.setItem('sudoum.daily', JSON.stringify({ version: 1, completed: { '2026-11-28': ['easy'] } }));
    renderWithI18n(<App />);
    await resolveLast(easy);
    const menu = screen.getByRole('button', { name: 'Menu' });
    await user.click(menu);
    await user.click(screen.getByRole('button', { name: 'Statistics' }));

    const dialog = screen.getByRole('dialog', { name: 'Statistics' });
    const medium = within(dialog).getByRole('row', { name: /^Medium/ });
    expect(within(medium).getAllByRole('cell').map((c) => c.textContent)).toEqual(['3', '02:30', '03:00', '2']);
    const easyRow = within(dialog).getByRole('row', { name: /^Easy/ });
    expect(within(easyRow).getAllByRole('cell').map((c) => c.textContent)).toEqual(['0', '–', '–', '0']);

    // 한 번 누르면 묻기만 하고, 취소에 포커스를 둔다.
    await user.click(within(dialog).getByRole('button', { name: 'Reset statistics' }));
    expect(statsJson()).not.toBeNull();
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(within(dialog).getByRole('button', { name: 'Clear' }));
    expect(localStorage.getItem('sudoum.stats')).toBeNull();
    expect(within(medium).getAllByRole('cell')[0]!.textContent).toBe('0');
    // 오늘의 퍼즐 기록(연속 일수)은 지우지 않는다.
    expect(localStorage.getItem('sudoum.daily')).not.toBeNull();
    expect((within(dialog).getByRole('button', { name: 'Reset statistics' }) as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Close' }));

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(document.activeElement).toBe(menu);
  });
});
