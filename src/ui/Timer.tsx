import { useEffect, useState } from 'react';
import { formatDuration } from '../game/stats';
import type { Stopwatch } from '../game/stopwatch';
import { useI18n } from '../i18n/I18nProvider';

/**
 * 보드 위 막대의 경과 시간. 스톱워치를 0.5초마다 읽어 이 요소만 다시 그린다.
 * role="timer"는 화면 낭독기가 1초마다 읽지 않는다(aria-live 꺼짐). 이름에 지금 시간을 담아 필요할 때 읽게 한다.
 */
export function Timer({ stopwatch }: { readonly stopwatch: Stopwatch }) {
  const { t } = useI18n();
  const [ms, setMs] = useState(() => stopwatch.elapsed());

  useEffect(() => {
    setMs(stopwatch.elapsed());
    const id = window.setInterval(() => setMs(stopwatch.elapsed()), 500);
    return () => window.clearInterval(id);
  }, [stopwatch]);

  const time = formatDuration(ms);
  return (
    <span className="timer" role="timer" aria-label={t('timer.label', { time })}>
      {time}
    </span>
  );
}
