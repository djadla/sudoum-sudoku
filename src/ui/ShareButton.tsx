import { useRef, useState } from 'react';
import { buildShareUrl, type SharedPuzzle } from '../game/share';
import { useI18n } from '../i18n/I18nProvider';

// 게임 이름은 번역하지 않는다. (ADR-0002)
const GAME_NAME = 'Sudoum Sudoku';

/** 앱 주소. 정적 자원과 마찬가지로 Vite base를 따른다. (예: https://djadla.github.io/sudoum-sudoku/) */
export function appBaseUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).toString();
}

/**
 * 휴대폰(터치가 주 입력)이면 시스템 공유 창을 쓴다. PC는 공유 창이 있어도 링크 복사가 더 익숙하므로 복사한다. (ADR-0004)
 */
function prefersShareSheet(data: ShareData): boolean {
  if (typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare === 'function' && !navigator.canShare(data)) return false;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
}

/** 복사 아이콘(겹친 두 사각형)과 복사 완료 아이콘(✓). 글자 색을 따른다. */
function CopyIcon({ done }: { readonly done: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {done ? (
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      ) : (
        <>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
        </>
      )}
    </svg>
  );
}

type Result =
  | { readonly kind: 'copied' }
  /** 자동 복사에 실패해 링크를 보여 주는 중. copied: 옆의 복사 버튼으로 복사했는지 */
  | { readonly kind: 'manual'; readonly url: string; readonly copied: boolean }
  | null;

/** ☰ 메뉴의 "이 퍼즐 공유". 퍼즐이 없으면(만드는 중 등) 비활성화한다. */
export function ShareButton({ puzzle }: { readonly puzzle: SharedPuzzle | null }) {
  const { t } = useI18n();
  const [result, setResult] = useState<Result>(null);
  const linkRef = useRef<HTMLInputElement>(null);

  /**
   * 링크 옆 복사 버튼. 사용자가 직접 누른 동작이라 자동 복사가 막힌 브라우저에서도 대개 복사된다.
   * 클립보드 API가 안 되면 입력란을 선택해 execCommand('copy')로 한 번 더 시도한다.
   * 그래도 안 되면 링크를 선택해 둔 채로 두어 직접 복사하게 한다.
   * 포커스: 복사에 성공하면 누른 버튼에 그대로 둔다. (execCommand를 위해 입력란을 선택했다면 선택을 풀고 돌려놓는다)
   */
  async function copyLink(url: string, button: HTMLButtonElement) {
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      const input = linkRef.current;
      if (input) {
        input.focus();
        input.select();
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
        if (copied) {
          input.setSelectionRange(0, 0);
          button.focus();
        }
      }
    }
    setResult({ kind: 'manual', url, copied });
  }

  async function share() {
    if (!puzzle) return;
    const url = buildShareUrl(appBaseUrl(), puzzle);
    const data: ShareData = {
      title: GAME_NAME,
      text: t('share.text', { difficulty: t(`difficulty.${puzzle.difficulty}`) }),
      url,
    };
    if (prefersShareSheet(data)) {
      try {
        await navigator.share(data);
        setResult(null);
        return;
      } catch (error) {
        // 사용자가 공유 창을 닫은 경우는 아무것도 하지 않는다. 그 밖의 실패는 복사로 넘어간다.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setResult({ kind: 'copied' });
    } catch {
      // 클립보드를 쓸 수 없으면(권한, 오래된 브라우저) 링크를 보여 주고 직접 복사하게 한다.
      setResult({ kind: 'manual', url, copied: false });
    }
  }

  return (
    <div className="share">
      <button type="button" className="tool" disabled={!puzzle} onClick={() => void share()}>
        {t('share.button')}
      </button>
      <p className="share-status" role="status">
        {result?.kind === 'copied' && t('share.copied')}
        {result?.kind === 'manual' && t(result.copied ? 'share.copied' : 'share.manual')}
      </p>
      {result?.kind === 'manual' && (
        <div className="share-link-row">
          <input
            ref={linkRef}
            className="share-link"
            type="text"
            readOnly
            value={result.url}
            aria-label={t('share.link')}
            onFocus={(event) => event.currentTarget.select()}
          />
          {/* 좁은 메뉴에서 입력란을 넓게 쓰도록 아이콘만 보이고, 이름은 aria-label·title로 알린다. */}
          <button
            type="button"
            className="tool compact share-copy"
            aria-label={t('share.copy')}
            title={t('share.copy')}
            onClick={(event) => void copyLink(result.url, event.currentTarget)}
          >
            <CopyIcon done={result.copied} />
          </button>
        </div>
      )}
    </div>
  );
}
