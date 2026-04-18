import { describe, it, expect } from 'vitest';
import { SeededRandom } from '../../src/utils/random';

describe('SeededRandom', () => {
  it('同じシードで同じ結果を返す', () => {
    const rng1 = new SeededRandom(42);
    const rng2 = new SeededRandom(42);
    for (let i = 0; i < 100; i++) {
      expect(rng1.next()).toBe(rng2.next());
    }
  });

  it('異なるシードで異なる結果を返す', () => {
    const rng1 = new SeededRandom(42);
    const rng2 = new SeededRandom(99);
    const results1 = Array.from({ length: 10 }, () => rng1.next());
    const results2 = Array.from({ length: 10 }, () => rng2.next());
    expect(results1).not.toEqual(results2);
  });

  it('0〜1の範囲の値を返す', () => {
    const rng = new SeededRandom(123);
    for (let i = 0; i < 1000; i++) {
      const val = rng.next();
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });

  it('nextIntが指定範囲内の整数を返す', () => {
    const rng = new SeededRandom(456);
    for (let i = 0; i < 100; i++) {
      const val = rng.nextInt(3, 8);
      expect(val).toBeGreaterThanOrEqual(3);
      expect(val).toBeLessThan(8);
      expect(Number.isInteger(val)).toBe(true);
    }
  });

  it('shuffleが全要素を保持する', () => {
    const rng = new SeededRandom(789);
    const original = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const shuffled = rng.shuffle(original);
    expect(shuffled.sort((a, b) => a - b)).toEqual(original);
  });

  it('shuffleが元配列を変更しない', () => {
    const rng = new SeededRandom(101);
    const original = [1, 2, 3, 4, 5];
    const copy = [...original];
    rng.shuffle(original);
    expect(original).toEqual(copy);
  });

  it('pickが指定数の要素を返す', () => {
    const rng = new SeededRandom(202);
    const array = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const picked = rng.pick(array, 3);
    expect(picked.length).toBe(3);
    for (const item of picked) {
      expect(array).toContain(item);
    }
  });
});
