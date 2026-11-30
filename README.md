# Sudoum Sudoku

서버 없이 브라우저에서 바로 즐기는 스도쿠 두뇌 게임입니다.

플레이: https://djadla.github.io/sudoum-sudoku/

## 기능 (v1.0.0)

- **퍼즐**: 해가 정확히 하나인 퍼즐을 5단계 난이도(쉬움·보통·어려움·전문가·마스터)로 만듭니다. ([sudoku-core](https://github.com/komeilmehranfar/sudoku-core), MIT)
- **플레이**: 숫자 입력, 선택 칸과 같은 행·열·박스·숫자 강조, 충돌 표시, 실행 취소, 9개를 모두 놓은 숫자 버튼 비활성화, 키보드 단축키
- **메모와 후보**: 메모 모드, 빈칸마다 가능한 숫자를 흐리게 보여 주는 후보 보기. 후보가 보이는 칸에서 메모를 입력하면 후보에서 시작해 지우거나 더합니다.
- **힌트**: 다음 수를 기법 이름과 함께 설명하고 보드에 강조하며, 적용하면 채워 줍니다. 틀린 숫자·메모를 먼저 알려 줍니다. 난이도별 횟수 제한 ([ADR-0003](docs/adr/ADR-0003-hint-policy.md))
- **도움말**: 규칙·조작법과 기본 풀이 4개·고급 풀이 7개의 움직이는 설명. 힌트에서 "이 기법 배우기"로 바로 열립니다.
- **오늘의 퍼즐**: 난이도마다 날마다 같은 퍼즐 하나, 완료 표시와 연속 일수 ([ADR-0004](docs/adr/ADR-0004-share-link-and-daily-puzzle.md))
- **공유**: 지금 퍼즐을 링크로 보냅니다(휴대폰은 시스템 공유 창, PC는 링크 복사).
- **타이머와 기록**: 화면을 벗어나면 멈추는 타이머, 난이도별 완료 수·최고 기록·평균 시간 ([ADR-0005](docs/adr/ADR-0005-timer-and-stats.md))
- **저장**: 진행 중인 게임과 기록을 이 브라우저에 자동 저장합니다. 서버·가입이 필요 없습니다.
- **화면**: 한국어·영어, 시스템·라이트·다크 테마, 휴대폰(320px~)과 PC 화면 ([ADR-0002](docs/adr/ADR-0002-i18n-structure.md))

## 개발

Node 26 이상과 pnpm이 필요합니다.

```bash
pnpm install
pnpm dev        # http://localhost:5173/sudoum-sudoku/
pnpm test
pnpm build      # dist/ 생성
pnpm preview    # 빌드 결과 미리 보기
```

## 배포

`main`에 push하면 GitHub Actions가 타입 검사·테스트·빌드를 거쳐 GitHub Pages에 배포합니다. 저장소 **Settings → Pages → Source**를 **GitHub Actions**로 설정해야 합니다. 자세한 내용은 [ADR-0001](docs/adr/ADR-0001-deployment-method.md)을 참고하세요.

## 문서

- [요구사항 핸드오프](docs/CLAUDE_HANDOFF.md)
- [ADR 목록](docs/adr/)

## 라이선스

MIT
