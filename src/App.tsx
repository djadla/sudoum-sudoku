import { useCallback, useEffect, useRef, useState } from 'react';
import type { Difficulty } from 'sudoku-core';
import { DEFAULT_DIFFICULTY, HINT_ALLOWANCE, levelOf, type DifficultyId } from './engine/difficulty';
import { dailySeed, randomSeed } from './engine/seed';
import { dailyStreak, todayKey } from './game/daily';
import {
  clearSavedGame,
  loadDailyRecord,
  loadDifficulty,
  loadShowCandidates,
  loadSavedGame,
  saveDailyCompleted,
  saveDifficulty,
  saveGame,
  toSavedGame,
  type SavedGame,
} from './game/persistence';
import { parseShareParams, withoutShareParams, type SharedPuzzle } from './game/share';
import { createGame, restoreGame, type GameState } from './game/state';
import { useI18n } from './i18n/I18nProvider';
import { GenerationCancelledError, generatePuzzle } from './workers/generatePuzzle';
import { Game } from './ui/Game';
import { AppMenu } from './ui/AppMenu';
import { GuideDialog } from './ui/GuideDialog';
import type { LessonTarget } from './ui/guide/lessons';
import { NewGameMenu } from './ui/NewGameMenu';
import { SharedPrompt } from './ui/SharedPrompt';

// 게임 이름은 번역하지 않는다. (ADR-0002)
const GAME_NAME = 'Sudoum Sudoku';

/** 만들 퍼즐. 무작위·오늘의 퍼즐·공유받은 퍼즐 모두 레벨과 seed로 정해진다. */
interface PuzzleRequest {
  readonly difficulty: DifficultyId;
  readonly level: Difficulty;
  readonly seed: number;
  /** 오늘의 퍼즐이면 그 날짜 */
  readonly daily: string | null;
}

type Phase =
  | { readonly kind: 'loading'; readonly difficulty: DifficultyId; readonly request: PuzzleRequest }
  | { readonly kind: 'error'; readonly difficulty: DifficultyId; readonly request: PuzzleRequest }
  | {
      readonly kind: 'choose';
      readonly difficulty: DifficultyId;
      readonly saved: SavedGame;
      readonly shared: SharedPuzzle;
    }
  | {
      readonly kind: 'ready';
      readonly difficulty: DifficultyId;
      readonly game: GameState;
      readonly daily: string | null;
    };

const randomRequest = (difficulty: DifficultyId): PuzzleRequest => ({
  difficulty,
  level: levelOf(difficulty),
  seed: randomSeed(),
  daily: null,
});

const sharedRequest = (shared: SharedPuzzle): PuzzleRequest => ({ ...shared, daily: null });

const loading = (request: PuzzleRequest): Phase => ({ kind: 'loading', difficulty: request.difficulty, request });

function resumePhase(saved: SavedGame): Phase {
  return {
    kind: 'ready',
    difficulty: saved.difficulty,
    game: { ...restoreGame(saved.puzzle, saved.values, saved.notes, saved.hintsLeft), showCandidates: loadShowCandidates() },
    daily: saved.daily,
  };
}

/** 숫자·메모를 하나라도 넣었거나 힌트를 썼는지. 아무것도 하지 않은 게임은 물어보지 않고 바꾼다. */
function hasProgress(saved: SavedGame): boolean {
  return (
    saved.values.some((value, index) => value !== saved.puzzle.givens[index]) ||
    saved.notes.some((mask) => mask !== 0) ||
    saved.hintsLeft < HINT_ALLOWANCE[saved.difficulty]
  );
}

/**
 * 시작 화면을 정한다.
 * - 공유 링크로 열었으면 받은 퍼즐을 시작한다. 진행 중인 다른 게임이 있으면 먼저 묻는다. (ADR-0004)
 * - 저장된 게임이 있으면 이어서 하고, 없으면 마지막으로 고른 난이도로 새 퍼즐을 만든다.
 */
function initialPhase(search: string): Phase {
  const saved = loadSavedGame();
  const shared = parseShareParams(search);
  if (shared) {
    const same = saved && saved.puzzle.seed === shared.seed && saved.puzzle.difficulty === shared.level;
    if (saved && same) return resumePhase(saved);
    if (saved && hasProgress(saved)) return { kind: 'choose', difficulty: saved.difficulty, saved, shared };
    return loading(sharedRequest(shared));
  }
  if (saved) return resumePhase(saved);
  return loading(randomRequest(loadDifficulty() ?? DEFAULT_DIFFICULTY));
}

export function App() {
  const { t } = useI18n();
  // StrictMode에서 초기화 함수가 두 번 불려도 같은 결과가 나오도록, 주소창 정리는 아래 effect에서 한다.
  const [phase, setPhase] = useState(() => initialPhase(window.location.search));
  const [dailyRecord, setDailyRecord] = useState(loadDailyRecord);
  // 공유 매개변수는 읽은 뒤 주소창에서 지운다. 새로 고침하거나 북마크해도 같은 질문을 다시 하지 않는다.
  useEffect(() => {
    const clean = withoutShareParams(window.location.href);
    if (clean !== window.location.href) window.history.replaceState(window.history.state, '', clean);
  }, []);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTarget, setGuideTarget] = useState<LessonTarget | null>(null);
  // 도움말을 연 요소. 닫으면 그곳으로 포커스를 돌려준다. (도움말 버튼 또는 힌트의 "이 기법 배우기")
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const openGuide = useCallback((target: LessonTarget | null) => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setGuideTarget(target);
    setGuideOpen(true);
  }, []);
  // 힌트 버튼을 넣을 자리 (Game이 portal로 채운다)
  const [hintSlot, setHintSlot] = useState<HTMLDivElement | null>(null);
  const guideButtonRef = useRef<HTMLButtonElement>(null);
  const closeGuide = useCallback(() => {
    setGuideOpen(false);
    // 닫으면 연 요소로 포커스를 돌려준다. 그 요소가 사라졌으면 도움말 버튼으로.
    const back = returnFocusRef.current;
    if (back?.isConnected) back.focus();
    else guideButtonRef.current?.focus();
  }, []);
  // 새 게임을 연달아 요청하면 마지막 요청의 결과만 반영한다.
  const latestRequest = useRef(0);

  const startPuzzle = useCallback((request: PuzzleRequest) => {
    const id = ++latestRequest.current;
    clearSavedGame();
    setPhase(loading(request));
    generatePuzzle(request.level, request.seed).then(
      (puzzle) => {
        if (id !== latestRequest.current) return;
        setPhase({
          kind: 'ready',
          difficulty: request.difficulty,
          game: { ...createGame(puzzle, HINT_ALLOWANCE[request.difficulty]), showCandidates: loadShowCandidates() },
          daily: request.daily,
        });
      },
      (error: unknown) => {
        if (error instanceof GenerationCancelledError || id !== latestRequest.current) return;
        console.warn('[game] 퍼즐 생성 실패', error);
        setPhase({ kind: 'error', difficulty: request.difficulty, request });
      },
    );
  }, []);

  const startNewGame = useCallback(
    (difficulty: DifficultyId) => {
      saveDifficulty(difficulty);
      startPuzzle(randomRequest(difficulty));
    },
    [startPuzzle],
  );

  const startDaily = useCallback(
    (difficulty: DifficultyId, date: string) => {
      // 지금 하고 있는 바로 그 오늘의 퍼즐이면 처음부터 다시 만들지 않는다.
      if (phase.kind === 'ready' && phase.daily === date && phase.difficulty === difficulty) return;
      saveDifficulty(difficulty);
      startPuzzle({ difficulty, level: levelOf(difficulty), seed: dailySeed(date, difficulty), daily: date });
    },
    [phase, startPuzzle],
  );

  // 로딩 상태로 시작했다면 첫 퍼즐을 만든다.
  useEffect(() => {
    if (phase.kind === 'loading' && latestRequest.current === 0) startPuzzle(phase.request);
  }, [phase, startPuzzle]);

  const difficulty = phase.difficulty;
  const daily = phase.kind === 'ready' ? phase.daily : null;
  // 완성한 게임은 이어할 필요가 없으므로 저장을 지운다. 다시 열면 같은 난이도의 새 퍼즐로 시작한다.
  // 오늘의 퍼즐이면 그 날짜에 완료로 기록한다. (다음 날 끝내도 시작한 날의 퍼즐로 기록)
  const onGameChange = useCallback(
    (state: GameState) => {
      if (state.status === 'solved') {
        clearSavedGame();
        if (daily !== null) setDailyRecord(saveDailyCompleted(daily, difficulty));
      } else {
        saveGame(toSavedGame(difficulty, state, daily));
      }
    },
    [difficulty, daily],
  );

  const difficultyName = t(`difficulty.${difficulty}`);
  const meta = (
    <p className="meta">
      {phase.kind !== 'ready'
        ? difficultyName
        : daily !== null
          ? t('puzzle.dailyMeta', { difficulty: difficultyName })
          : t('puzzle.meta', { difficulty: difficultyName, seed: phase.game.puzzle.seed })}
    </p>
  );
  // 막대는 단계가 바뀌어도 같은 자리에 그려, 새 게임 메뉴가 다시 마운트되지 않게 한다.
  const newGameMenu = (
    <NewGameMenu
      current={difficulty}
      currentDaily={daily}
      onNewGame={startNewGame}
      onDaily={startDaily}
      dailyRecord={dailyRecord}
    />
  );
  const share: SharedPuzzle | null =
    phase.kind === 'ready' ? { difficulty, level: phase.game.puzzle.difficulty, seed: phase.game.puzzle.seed } : null;

  return (
    <main className="app">
      <header className="app-header">
        <h1>{GAME_NAME}</h1>
        <div className="header-actions">
          {/* 좁은 화면에서도 헤더가 한 줄에 들어가도록 기호(?)만 보이고, 이름은 aria-label로 읽힌다. */}
          <button
            ref={guideButtonRef}
            type="button"
            className="tool icon"
            aria-label={t('guide.button')}
            title={t('guide.button')}
            aria-haspopup="dialog"
            onClick={() => openGuide(null)}
          >
            ?
          </button>
          <AppMenu share={share} />
        </div>
      </header>
      <GuideDialog open={guideOpen} onClose={closeGuide} target={guideTarget} />

      <div className="game-bar">
        {meta}
        <div ref={setHintSlot} className="hint-slot" />
        {newGameMenu}
      </div>

      {phase.kind === 'ready' ? (
        <Game
          key={`${difficulty}:${phase.game.puzzle.seed}:${daily ?? ''}`}
          initialState={phase.game}
          onChange={onGameChange}
          hintSlot={hintSlot}
          onLearn={openGuide}
          solvedMessage={
            daily !== null ? t('status.dailySolved', { days: dailyStreak(dailyRecord, todayKey()) }) : undefined
          }
        />
      ) : phase.kind === 'choose' ? (
        <SharedPrompt
          difficulty={phase.shared.difficulty}
          current={phase.saved.difficulty}
          onStart={() => startPuzzle(sharedRequest(phase.shared))}
          onContinue={() => setPhase(resumePhase(phase.saved))}
        />
      ) : (
        <div className="board-placeholder" role="status">
          {phase.kind === 'loading' ? (
            <p>{t('status.generating', { difficulty: t(`difficulty.${difficulty}`) })}</p>
          ) : (
            <>
              <p>{t('status.failed')}</p>
              <button type="button" className="tool compact" onClick={() => startPuzzle(phase.request)}>
                {t('status.retry')}
              </button>
            </>
          )}
        </div>
      )}
    </main>
  );
}
