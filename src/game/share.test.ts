import { describe, expect, it } from 'vitest';
import { buildShareUrl, parseShareParams, withoutShareParams } from './share';

const BASE = 'https://djadla.github.io/sudoum-sudoku/';

describe('공유 링크', () => {
  it('난이도·레벨·seed를 넣고, 다시 읽으면 같은 퍼즐이다', () => {
    const url = buildShareUrl(BASE, { difficulty: 'medium', level: 'L3', seed: 12345 });
    expect(url).toBe(`${BASE}?d=medium&l=L3&s=12345`);
    expect(parseShareParams(new URL(url).search)).toEqual({ difficulty: 'medium', level: 'L3', seed: 12345 });
  });

  it('기본 경로(/sudoum-sudoku/)를 유지하고 기존 검색어·해시는 버린다', () => {
    expect(buildShareUrl(`${BASE}?x=1#top`, { difficulty: 'easy', level: 'L2', seed: 1 })).toBe(`${BASE}?d=easy&l=L2&s=1`);
  });

  it('이전 대응표의 레벨도 받는다 (대응표가 바뀌어도 같은 퍼즐)', () => {
    expect(parseShareParams('?d=medium&l=L4&s=7')).toEqual({ difficulty: 'medium', level: 'L4', seed: 7 });
  });

  it.each([
    ['', '매개변수 없음'],
    ['?d=insane&l=L3&s=1', '모르는 난이도'],
    ['?d=medium&l=L6&s=1', '다른 난이도의 레벨'],
    ['?d=medium&l=L3', 'seed 없음'],
    ['?d=medium&l=L3&s=0', 'seed 0'],
    ['?d=medium&l=L3&s=-5', '음수 seed'],
    ['?d=medium&l=L3&s=1.5', '소수 seed'],
    ['?d=medium&l=L3&s=1e3', '지수 표기'],
    ['?d=medium&l=L3&s=2147483648', '범위를 넘는 seed'],
    ['?d=medium&l=L3&s=', '빈 seed'],
  ])('잘못된 링크는 무시한다: %s (%s)', (search) => {
    expect(parseShareParams(search)).toBeNull();
  });

  it('공유 매개변수만 지우고 다른 매개변수와 경로는 남긴다', () => {
    expect(withoutShareParams(`${BASE}?d=easy&l=L2&s=1&lang=ko#x`)).toBe(`${BASE}?lang=ko#x`);
    expect(withoutShareParams(`${BASE}?d=easy&l=L2&s=1`)).toBe(BASE);
  });
});
