export interface Transition {
  state: number[];
  action: number;
  reward: number;
  nextState: number[] | null;
  done: boolean;
  validActions: number[];
}

/** Experience Replay バッファ */
export class ReplayBuffer {
  private buffer: Transition[];
  private maxSize: number;

  constructor(maxSize: number = 50000) {
    this.buffer = [];
    this.maxSize = maxSize;
  }

  add(transition: Transition): void {
    if (this.buffer.length >= this.maxSize) {
      this.buffer.shift(); // 古いものから削除
    }
    this.buffer.push(transition);
  }

  sample(batchSize: number): Transition[] {
    const indices = new Set<number>();
    const batch: Transition[] = [];
    const max = Math.min(batchSize, this.buffer.length);
    
    while (indices.size < max) {
      const idx = Math.floor(Math.random() * this.buffer.length);
      if (!indices.has(idx)) {
        indices.add(idx);
        batch.push(this.buffer[idx]);
      }
    }
    
    return batch;
  }

  size(): number {
    return this.buffer.length;
  }
}
