import { describe, expect, it } from 'vitest';
import { createStopwatch } from './stopwatch';

describe('스톱워치', () => {
  function clock() {
    let now = 1000;
    return { now: () => now, advance: (ms: number) => (now += ms) };
  }

  it('잰 시간만 더하고, 멈춘 동안은 세지 않는다', () => {
    const c = clock();
    const sw = createStopwatch(5000, c.now);
    expect(sw.elapsed()).toBe(5000);
    c.advance(3000); // 시작 전
    expect(sw.elapsed()).toBe(5000);
    sw.start();
    expect(sw.running).toBe(true);
    c.advance(2000);
    expect(sw.elapsed()).toBe(7000);
    sw.stop();
    expect(sw.running).toBe(false);
    c.advance(60_000); // 화면을 벗어나 있던 시간
    expect(sw.elapsed()).toBe(7000);
    sw.start();
    c.advance(1000);
    expect(sw.elapsed()).toBe(8000);
  });

  it('start·stop을 거듭 불러도 한 번만 반영한다', () => {
    const c = clock();
    const sw = createStopwatch(0, c.now);
    sw.start();
    c.advance(1000);
    sw.start(); // 이미 재는 중: 시작 시각을 바꾸지 않는다
    c.advance(1000);
    sw.stop();
    sw.stop();
    expect(sw.elapsed()).toBe(2000);
  });

  it('시계가 거꾸로 가거나 음수로 시작해도 시간이 줄지 않는다', () => {
    const c = clock();
    const sw = createStopwatch(-50, c.now);
    expect(sw.elapsed()).toBe(0);
    sw.start();
    c.advance(-500);
    expect(sw.elapsed()).toBe(0);
  });
});
