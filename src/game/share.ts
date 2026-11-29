import type { Difficulty } from 'sudoku-core';
import { isDifficultyId, isLevelOf, type DifficultyId } from '../engine/difficulty';
import { isValidSeed } from '../engine/seed';

/**
 * 퍼즐 공유 링크. 난이도·레벨·seed를 모두 넣어, 난이도 대응표가 바뀌어도 같은 퍼즐을 연다. (ADR-0004)
 * 예: https://djadla.github.io/sudoum-sudoku/?d=medium&l=L3&s=12345
 */
export interface SharedPuzzle {
  readonly difficulty: DifficultyId;
  readonly level: Difficulty;
  readonly seed: number;
}

const PARAMS = ['d', 'l', 's'] as const;

/** @param base 앱 주소 (origin + Vite base) */
export function buildShareUrl(base: string, puzzle: SharedPuzzle): string {
  const url = new URL(base);
  url.search = new URLSearchParams({ d: puzzle.difficulty, l: puzzle.level, s: String(puzzle.seed) }).toString();
  url.hash = '';
  return url.toString();
}

/**
 * 주소의 검색 문자열에서 공유 퍼즐을 읽는다. 없거나 잘못되면 null.
 * 레벨은 그 난이도의 지금 레벨이거나 이전 대응표의 레벨이어야 한다. (저장된 게임과 같은 기준)
 */
export function parseShareParams(search: string): SharedPuzzle | null {
  const params = new URLSearchParams(search);
  const difficulty = params.get('d');
  const level = params.get('l');
  const seedText = params.get('s');
  if (!isDifficultyId(difficulty) || !isLevelOf(difficulty, level) || seedText === null) return null;
  if (!/^\d+$/.test(seedText)) return null;
  const seed = Number(seedText);
  if (!isValidSeed(seed)) return null;
  return { difficulty, level, seed };
}

/** 공유 매개변수를 뺀 주소. 읽은 뒤 주소창에서 지워, 새로 고침해도 다시 묻지 않게 한다. */
export function withoutShareParams(href: string): string {
  const url = new URL(href);
  for (const name of PARAMS) url.searchParams.delete(name);
  return url.toString();
}
