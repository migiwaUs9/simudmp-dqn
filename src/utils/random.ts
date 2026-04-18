/**
 * シード付き疑似乱数生成器 (xoshiro128**)
 * 再現性のあるシミュレーションのために使用
 */
export class SeededRandom {
  private state: [number, number, number, number];

  constructor(seed: number) {
    // SplitMix32でシードから初期状態を生成
    let s = seed | 0;
    const sm32 = (): number => {
      s = (s + 0x9e3779b9) | 0;
      let t = s ^ (s >>> 16);
      t = Math.imul(t, 0x21f0aaad);
      t = t ^ (t >>> 15);
      t = Math.imul(t, 0x735a2d97);
      t = t ^ (t >>> 15);
      return t >>> 0;
    };
    this.state = [sm32(), sm32(), sm32(), sm32()];
  }

  /** 0〜1の浮動小数点数を返す */
  next(): number {
    const result = Math.imul(this.state[1] * 5, 7);
    const rotated = ((result << 7) | (result >>> 25)) >>> 0;
    const t = this.state[1] << 9;

    this.state[2] ^= this.state[0];
    this.state[3] ^= this.state[1];
    this.state[1] ^= this.state[2];
    this.state[0] ^= this.state[3];
    this.state[2] ^= t;
    this.state[3] = ((this.state[3] << 11) | (this.state[3] >>> 21)) >>> 0;

    return (rotated >>> 0) / 4294967296;
  }

  /** min以上max未満の整数を返す */
  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min)) + min;
  }

  /** 配列をシャッフル（Fisher-Yates） */
  shuffle<T>(array: T[]): T[] {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
      const j = this.nextInt(0, i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  /** 配列からランダムにn個選択 */
  pick<T>(array: T[], count: number): T[] {
    const shuffled = this.shuffle(array);
    return shuffled.slice(0, Math.min(count, array.length));
  }
}
