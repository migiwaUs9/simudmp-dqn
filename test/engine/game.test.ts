import { describe, it, expect, beforeEach } from 'vitest';
import { runGame, createInitialState } from '../../src/engine/game';
import { initializeCards } from '../../src/cards';
import { RandomAI } from '../../src/ai/random-ai';
import { SeededRandom } from '../../src/utils/random';
import { WinReason } from '../../src/types';

beforeEach(() => {
  // カードレジストリの再初期化（テスト間で状態がリセットされるように）
  try {
    initializeCards();
  } catch {
    // 既に登録済みの場合は無視
  }
});

// テスト用デッキ: 各文明のバニラクリーチャー40枚
function createTestDeck(cardIds: string[]): string[] {
  const deck: string[] = [];
  for (const id of cardIds) {
    for (let i = 0; i < 4; i++) {
      deck.push(id);
    }
  }
  // 40枚に満たない場合は最初のカードで埋める
  while (deck.length < 40) {
    deck.push(cardIds[0]);
  }
  return deck;
}

describe('Game Engine', () => {
  it('初期状態が正しく作成される', () => {
    const deck1 = createTestDeck(['la-ura-giga', 'gran-gure', 'toel']);
    const deck2 = createTestDeck(['brawler-zyler', 'armored-blaster-valdios', 'deadly-fighter-braid-claw']);
    const rng = new SeededRandom(42);
    const state = createInitialState(deck1, deck2, rng);

    // 各プレイヤー: デッキ30枚、手札5枚、シールド5枚
    for (let p = 0; p < 2; p++) {
      expect(state.players[p].deck.length).toBe(30);
      expect(state.players[p].hand.length).toBe(5);
      expect(state.players[p].shieldZone.length).toBe(5);
      expect(state.players[p].manaZone.length).toBe(0);
      expect(state.players[p].battleZone.length).toBe(0);
      expect(state.players[p].graveyard.length).toBe(0);
    }
  });

  it('ゲームが正常に終了する（ランダムAI同士）', () => {
    const deck1 = createTestDeck(['la-ura-giga', 'gran-gure', 'toel', 'silver-axe']);
    const deck2 = createTestDeck(['brawler-zyler', 'armored-blaster-valdios', 'deadly-fighter-braid-claw', 'hunter-fish']);

    const rng1 = new SeededRandom(100);
    const rng2 = new SeededRandom(200);
    const ai1 = new RandomAI(rng1);
    const ai2 = new RandomAI(rng2);

    const result = runGame(deck1, deck2, ai1, ai2, { seed: 42, verbose: false });

    expect(result.winner).toBeGreaterThanOrEqual(0);
    expect(result.winner).toBeLessThanOrEqual(1);
    expect(result.turns).toBeGreaterThan(0);
    expect([WinReason.DIRECT_ATTACK, WinReason.DECK_OUT]).toContain(result.winReason);
  });

  it('同じシードで同じ結果になる（再現性）', () => {
    const deck1 = createTestDeck(['la-ura-giga', 'gran-gure']);
    const deck2 = createTestDeck(['brawler-zyler', 'armored-blaster-valdios']);

    const results: ReturnType<typeof runGame>[] = [];
    for (let i = 0; i < 3; i++) {
      const rng1 = new SeededRandom(100);
      const rng2 = new SeededRandom(200);
      results.push(runGame(deck1, deck2, new RandomAI(rng1), new RandomAI(rng2), { seed: 42, verbose: false }));
    }

    expect(results[0].winner).toBe(results[1].winner);
    expect(results[1].winner).toBe(results[2].winner);
    expect(results[0].turns).toBe(results[1].turns);
    expect(results[1].turns).toBe(results[2].turns);
  });

  it('10回連続ゲームが全て正常終了する', () => {
    const deck1 = createTestDeck(['la-ura-giga', 'gran-gure', 'toel', 'silver-axe', 'fighter-dual-fang']);
    const deck2 = createTestDeck(['brawler-zyler', 'armored-blaster-valdios', 'deadly-fighter-braid-claw', 'hunter-fish', 'bloody-squito']);

    for (let i = 0; i < 10; i++) {
      const rng1 = new SeededRandom(i * 100);
      const rng2 = new SeededRandom(i * 100 + 50);
      const result = runGame(deck1, deck2, new RandomAI(rng1), new RandomAI(rng2), { seed: i, verbose: false });

      expect(result.winner).toBeGreaterThanOrEqual(0);
      expect(result.winner).toBeLessThanOrEqual(1);
      expect(result.winReason).toBeDefined();
    }
  });
});
