import { useEffect, useRef, type Ref } from 'react';
import { useI18n } from '../i18n/I18nProvider';

interface ControlsProps {
  readonly noteMode: boolean;
  readonly showCandidates: boolean;
  readonly disabled: boolean;
  /** 보드에 9개가 모두 놓인 숫자 (버튼을 비활성화한다) */
  readonly completed: ReadonlySet<number>;
  readonly canUndo: boolean;
  /** 남은 힌트 횟수와 힌트 버튼 (ADR-0003) */
  readonly hintsLeft: number;
  readonly canHint: boolean;
  readonly onHint: () => void;
  /** 힌트를 닫은 뒤 포커스를 돌려줄 힌트 버튼 */
  readonly hintButtonRef?: Ref<HTMLButtonElement>;
  readonly onDigit: (digit: number) => void;
  readonly onErase: () => void;
  readonly onToggleNoteMode: () => void;
  readonly onToggleCandidates: () => void;
  readonly onUndo: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function Controls(props: ControlsProps) {
  const { noteMode, showCandidates, disabled, canUndo, completed, hintsLeft, canHint, hintButtonRef } = props;
  const { onDigit, onErase, onToggleNoteMode, onToggleCandidates, onUndo, onHint } = props;
  const { t } = useI18n();
  const padRef = useRef<HTMLDivElement>(null);

  // 숫자 버튼으로 9번째를 채워 그 버튼이 비활성화되면 키보드 초점이 사라진다.
  // 이때 다음으로 쓸 수 있는 숫자 버튼(없으면 앞쪽)으로 초점을 옮긴다.
  const completedKey = [...completed].sort().join(',');
  useEffect(() => {
    const pad = padRef.current;
    const active = document.activeElement;
    if (!pad || !(active instanceof HTMLButtonElement) || !pad.contains(active) || !active.disabled) return;
    const buttons = [...pad.querySelectorAll<HTMLButtonElement>('button')];
    const from = buttons.indexOf(active);
    const next = [...buttons.slice(from + 1), ...buttons.slice(0, from)].find((button) => !button.disabled);
    next?.focus();
  }, [completedKey]);

  return (
    <div className="controls" role="group" aria-label={t('controls.label')}>
      <div className="tools">
        {/* 좁은 화면에서는 기호(↶)만 보이고, 이름은 화면 낭독기가 읽는다. (styles.css .tool-label)
            다시 하기는 자주 쓰지 않아 버튼을 두지 않고 키보드(Ctrl/⌘+Shift+Z)로만 한다. (2026-11-30 사용자 결정) */}
        <button type="button" className="tool" onClick={onUndo} disabled={disabled || !canUndo}>
          <span className="tool-icon" aria-hidden="true">
            ↶
          </span>
          <span className="tool-label">{t('controls.undo')}</span>
        </button>
        <button type="button" className="tool" onClick={onErase} disabled={disabled}>
          {t('controls.erase')}
        </button>
        <button
          type="button"
          className="tool"
          aria-pressed={noteMode}
          onClick={onToggleNoteMode}
          disabled={disabled}
        >
          {t('controls.notes')} <span className="tool-state">{noteMode ? t('controls.on') : t('controls.off')}</span>
        </button>
        <button
          type="button"
          className="tool"
          aria-pressed={showCandidates}
          onClick={onToggleCandidates}
          disabled={disabled}
        >
          {/* 좁은 화면에서는 짧은 이름만 보인다. 보이는 이름과 화면 낭독기가 읽는 이름이 같도록
              (WCAG 2.5.3 Label in Name) 한쪽을 display: none으로 완전히 숨긴다. */}
          {/* 공백은 이름 글자 안에 붙인다. 공백만 있는 텍스트 노드가 display: none 요소 옆에 있으면
              Chrome 접근성 트리에서 빠져 "CandidatesOff"처럼 붙어 읽힌다. (메모 버튼의 "Notes "와 같은 방식) */}
          <span className="label-wide">{`${t('controls.candidates')} `}</span>
          <span className="label-narrow">{`${t('controls.candidatesShort')} `}</span>
          <span className="tool-state">{showCandidates ? t('controls.on') : t('controls.off')}</span>
        </button>
        {/* 힌트: 이름 아래에 남은 횟수를 작게 둔다. (메모·후보 버튼과 같은 두 줄 방식, 읽는 이름은 "힌트 3") */}
        <button
          ref={hintButtonRef}
          type="button"
          className="tool hint-button"
          onClick={onHint}
          disabled={disabled || !canHint}
        >
          {`${t('hint.label')} `}
          <span className="tool-state">{hintsLeft}</span>
        </button>
      </div>
      <div ref={padRef} className="number-pad" data-note-mode={noteMode || undefined}>
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            className="digit"
            aria-label={noteMode ? t('controls.digitNote', { digit }) : t('controls.digitInput', { digit })}
            onClick={() => onDigit(digit)}
            disabled={disabled || completed.has(digit)}
          >
            {digit}
          </button>
        ))}
      </div>
    </div>
  );
}
