import { useEffect, useRef } from 'react';
import type { DifficultyId } from '../engine/difficulty';
import { useI18n } from '../i18n/I18nProvider';

interface SharedPromptProps {
  /** 받은 퍼즐의 난이도 */
  readonly difficulty: DifficultyId;
  /** 하던 게임의 난이도 */
  readonly current: DifficultyId;
  readonly onStart: () => void;
  readonly onContinue: () => void;
}

/**
 * 진행 중인 게임이 있을 때 공유 링크를 열면 보드 자리에서 묻는다. (ADR-0004)
 * 하던 게임을 말없이 지우지 않도록, 어느 쪽도 고르기 전에는 아무것도 바꾸지 않는다.
 */
export function SharedPrompt({ difficulty, current, onStart, onContinue }: SharedPromptProps) {
  const { t } = useI18n();
  const startRef = useRef<HTMLButtonElement>(null);
  useEffect(() => startRef.current?.focus(), []);

  return (
    <section className="board-placeholder shared-prompt" aria-labelledby="shared-prompt-title">
      <h2 id="shared-prompt-title">{t('shared.title')}</h2>
      <p>{t('shared.body', { difficulty: t(`difficulty.${difficulty}`), current: t(`difficulty.${current}`) })}</p>
      <div className="shared-actions">
        <button ref={startRef} type="button" className="tool primary" onClick={onStart}>
          {t('shared.start')}
        </button>
        <button type="button" className="tool" onClick={onContinue}>
          {t('shared.continue')}
        </button>
      </div>
    </section>
  );
}
