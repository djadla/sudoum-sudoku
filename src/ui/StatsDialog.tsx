import { useEffect, useId, useRef, useState } from 'react';
import { DIFFICULTY_IDS } from '../engine/difficulty';
import { averageMs, formatDuration, type Stats } from '../game/stats';
import { useI18n } from '../i18n/I18nProvider';

interface StatsDialogProps {
  readonly open: boolean;
  readonly stats: Stats;
  readonly onClose: () => void;
  readonly onReset: () => void;
}

/**
 * 난이도별 기록(완료 수·최고 기록·평균 시간·힌트 없이 완료한 수). (ADR-0005)
 * 도움말과 같은 방식: 브라우저 기본 모달 `<dialog>`를 쓰고, 닫기는 close 이벤트 한 곳에서 처리한다.
 * 초기화는 대화상자 안에서 한 번 더 확인한다. (브라우저 confirm 창은 쓰지 않는다)
 */
export function StatsDialog({ open, stats, onClose, onReset }: StatsDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const resetRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setConfirming(false);
      dialog.showModal();
      closeRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // 확인 단계로 들어가면 "취소"에, 나오면 "기록 초기화"에 포커스를 둔다. (실수로 두 번 눌러 지우지 않게 취소가 먼저)
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!dialogRef.current?.open) return;
    // 지운 뒤에는 "기록 초기화"가 비활성이 되므로 닫기 버튼으로 옮긴다.
    const target = confirming ? cancelRef.current : resetRef.current?.disabled ? closeRef.current : resetRef.current;
    target?.focus();
  }, [confirming]);

  const empty = t('stats.empty');
  const hasAny = DIFFICULTY_IDS.some((id) => stats[id].completed > 0);

  return (
    <dialog ref={dialogRef} className="guide stats" aria-labelledby={titleId} onClose={onClose} data-no-game-keys>
      <div className="guide-header">
        <h2 id={titleId}>{t('stats.title')}</h2>
        <button ref={closeRef} type="button" className="tool compact" onClick={() => dialogRef.current?.close()}>
          {t('stats.close')}
        </button>
      </div>

      <div className="stats-table-wrap">
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">{t('stats.difficulty')}</th>
              <th scope="col">{t('stats.completed')}</th>
              <th scope="col">{t('stats.best')}</th>
              <th scope="col">{t('stats.average')}</th>
              <th scope="col">{t('stats.noHint')}</th>
            </tr>
          </thead>
          <tbody>
            {DIFFICULTY_IDS.map((id) => {
              const row = stats[id];
              const average = averageMs(row);
              return (
                <tr key={id}>
                  <th scope="row">{t(`difficulty.${id}`)}</th>
                  <td>{row.completed}</td>
                  <td>{row.bestMs === null ? empty : formatDuration(row.bestMs)}</td>
                  <td>{average === null ? empty : formatDuration(average)}</td>
                  <td>{row.noHint}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="stats-note">{t('stats.note')}</p>

      {confirming ? (
        <div className="stats-confirm" role="group" aria-label={t('stats.reset')}>
          <p>{t('stats.resetConfirm')}</p>
          <div className="stats-actions">
            <button
              type="button"
              className="tool compact danger"
              onClick={() => {
                onReset();
                setConfirming(false);
              }}
            >
              {t('stats.resetYes')}
            </button>
            <button ref={cancelRef} type="button" className="tool compact" onClick={() => setConfirming(false)}>
              {t('stats.resetNo')}
            </button>
          </div>
        </div>
      ) : (
        <div className="stats-actions">
          <button
            ref={resetRef}
            type="button"
            className="tool compact"
            disabled={!hasAny}
            onClick={() => setConfirming(true)}
          >
            {t('stats.reset')}
          </button>
        </div>
      )}
    </dialog>
  );
}
