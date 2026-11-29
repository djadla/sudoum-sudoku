import { useEffect, useId, useRef, useState } from 'react';
import { DIFFICULTY_IDS, type DifficultyId } from '../engine/difficulty';
import { dailyStreak, todayKey, type DailyRecord } from '../game/daily';
import { useI18n } from '../i18n/I18nProvider';

type Mode = 'random' | 'daily';

interface NewGameMenuProps {
  /** 현재(또는 마지막으로 고른) 난이도 */
  readonly current: DifficultyId;
  /** 지금 게임이 오늘의 퍼즐이면 그 날짜, 아니면 null */
  readonly currentDaily?: string | null;
  readonly onNewGame: (difficulty: DifficultyId) => void;
  /** 오늘의 퍼즐 시작 (난이도마다 하나, ADR-0004) */
  readonly onDaily?: (difficulty: DifficultyId, date: string) => void;
  readonly dailyRecord?: DailyRecord;
}

/**
 * "새 게임" 버튼과 난이도 목록.
 * 진행 중인 게임을 실수로 잃지 않도록, 난이도를 바꾸는 것만으로는 새 게임을 시작하지 않고
 * 버튼을 눌러 목록을 연 뒤 난이도를 골라야 시작한다.
 * 위쪽의 "새 퍼즐 / 오늘의 퍼즐"로 무작위 퍼즐과 오늘의 퍼즐을 고른다. 오늘의 퍼즐은 완료 표시와 연속 일수를 보여 준다.
 */
export function NewGameMenu({ current, currentDaily = null, onNewGame, onDaily, dailyRecord = {} }: NewGameMenuProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  // 열 때마다 지금 게임의 종류로 시작하고, 날짜도 그때 다시 읽는다. (앱을 켜 둔 채 날짜가 바뀌는 경우)
  const [mode, setMode] = useState<Mode>('random');
  const [today, setToday] = useState(todayKey);
  const toggle = () => {
    if (!open) {
      setMode(currentDaily !== null && onDaily ? 'daily' : 'random');
      setToday(todayKey());
    }
    setOpen(!open);
  };
  const isCurrent = (id: DifficultyId) =>
    id === current && (mode === 'daily' ? currentDaily === today : currentDaily === null);
  const done = dailyRecord[today] ?? [];
  const streak = dailyStreak(dailyRecord, today);
  const panelId = useId();
  const titleId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // 열면 현재 난이도 버튼으로 포커스를 옮기고, Esc로 닫으면 "새 게임" 버튼으로 돌려준다.
  // Esc 한 번에는 맨 위의 화면 하나만 닫는다: 메뉴는 힌트보다 위에 뜨므로 capture 단계에서 먼저 받고,
  // preventDefault()로 처리했음을 알린다. (힌트는 이미 처리된 Esc를 무시한다, Game.tsx)
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    (
      panel?.querySelector<HTMLButtonElement>('[aria-current="true"]') ??
      panel?.querySelector<HTMLButtonElement>('.difficulty-list button')
    )?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // 모달 대화상자(도움말)는 메뉴보다 위에 있으므로 그 안의 Esc는 대화상자가 닫도록 그대로 둔다.
      // (여기서 preventDefault()하면 브라우저의 기본 대화상자 닫기까지 막힌다)
      if (event.target instanceof Element && event.target.closest('dialog')) return;
      event.preventDefault();
      setOpen(false);
      toggleRef.current?.focus();
    }
    // 메뉴 바깥을 누르면 닫는다. ☰ 메뉴와 같은 방식이라, 한쪽 메뉴를 열면 다른 쪽은 저절로 닫힌다.
    // (누른 곳의 동작은 막지 않는다: 보드 칸을 누르면 메뉴가 닫히고 칸도 선택된다)
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || toggleRef.current?.contains(target)) return;
      setOpen(false);
    }
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div className="new-game">
      <button
        ref={toggleRef}
        type="button"
        className="tool compact"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
      >
        {t('newGame.button')}
      </button>
      {open && (
        <div
          ref={panelRef}
          id={panelId}
          className="new-game-panel"
          role="group"
          aria-labelledby={titleId}
          data-no-game-keys
        >
          <p id={titleId} className="new-game-title">
            {t('newGame.title')}
          </p>
          {onDaily && (
            <div className="game-mode" role="group" aria-label={t('newGame.modeLabel')}>
              {(['random', 'daily'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  className="tool"
                  aria-pressed={mode === item}
                  onClick={() => setMode(item)}
                >
                  {t(item === 'random' ? 'newGame.random' : 'newGame.daily')}
                </button>
              ))}
            </div>
          )}
          {mode === 'daily' && <p className="daily-streak">{t('newGame.streak', { days: streak })}</p>}
          <div className="difficulty-list">
            {DIFFICULTY_IDS.map((id) => (
              <button
                key={id}
                type="button"
                className="tool"
                aria-current={isCurrent(id)}
                onClick={() => {
                  setOpen(false);
                  if (mode === 'daily') onDaily?.(id, today);
                  else onNewGame(id);
                }}
              >
                {t(`difficulty.${id}`)}
                {mode === 'daily' && done.includes(id) && (
                  <span className="tool-state"> · ✓ {t('newGame.done')}</span>
                )}
                {isCurrent(id) && <span className="tool-state"> · {t('newGame.current')}</span>}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="tool new-game-cancel"
            onClick={() => {
              setOpen(false);
              toggleRef.current?.focus();
            }}
          >
            {t('newGame.cancel')}
          </button>
        </div>
      )}
    </div>
  );
}
