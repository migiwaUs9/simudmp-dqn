import { describe, it, expect, beforeAll } from 'vitest';
import { initializeCards, CardRegistry } from '../../src/cards';
import { resolveOnPlayEffects, resolveShieldTrigger } from '../../src/engine/effect-resolver';
import { createInitialState } from '../../src/engine/game';
import { SeededRandom } from '../../src/utils/random';
import { GameLogger } from '../../src/utils/logger';
import { RandomAI } from '../../src/ai/random-ai';
import { handToBattleZone } from '../../src/engine/zones';
import { GameState, CreatureInstance } from '../../src/types';

beforeAll(() => {
  initializeCards();
});

function setupTestGame(): { state: GameState; ai: RandomAI; logger: GameLogger } {
  const deck1 = Array(40).fill('la-ura-giga');
  const deck2 = Array(40).fill('brawler-zyler');
  const rng = new SeededRandom(42);
  const state = createInitialState(deck1, deck2, rng);
  const ai = new RandomAI(new SeededRandom(100));
  const logger = new GameLogger(false);
  return { state, ai, logger };
}

describe('Effect Resolver', () => {
  it('エナジー・ライト: 2枚ドロー', () => {
    const { state, ai, logger } = setupTestGame();
    const player = state.players[0];
    const handBefore = player.hand.length;

    const cardDef = CardRegistry.resolve('エナジー・ライト');
    resolveOnPlayEffects(cardDef, 999, 0, state, ai, logger);

    expect(player.hand.length).toBe(handBefore + 2);
  });

  it('サイバー・ブレイン: 3枚ドロー', () => {
    const { state, ai, logger } = setupTestGame();
    const player = state.players[0];
    const handBefore = player.hand.length;

    const cardDef = CardRegistry.resolve('サイバー・ブレイン');
    resolveOnPlayEffects(cardDef, 999, 0, state, ai, logger);

    expect(player.hand.length).toBe(handBefore + 3);
  });

  it('デーモン・ハンド: 相手クリーチャー1体破壊', () => {
    const { state, ai, logger } = setupTestGame();
    // 相手のバトルゾーンにクリーチャーを配置
    const opponent = state.players[1];
    opponent.battleZone.push({
      definitionId: 'brawler-zyler',
      instanceId: 5000,
      tapped: false,
      summoningSickness: false,
      addedPower: 0,
      temporaryKeywords: [],
    });

    const cardDef = CardRegistry.resolve('デーモン・ハンド');
    resolveOnPlayEffects(cardDef, 999, 0, state, ai, logger);

    expect(opponent.battleZone.length).toBe(0);
    expect(opponent.graveyard.length).toBe(1);
  });

  it('スパイラル・ゲート: クリーチャー1体バウンス', () => {
    const { state, ai, logger } = setupTestGame();
    const opponent = state.players[1];
    const handBefore = opponent.hand.length;
    opponent.battleZone.push({
      definitionId: 'brawler-zyler',
      instanceId: 5001,
      tapped: false,
      summoningSickness: false,
      addedPower: 0,
      temporaryKeywords: [],
    });

    const cardDef = CardRegistry.resolve('スパイラル・ゲート');
    resolveOnPlayEffects(cardDef, 999, 0, state, ai, logger);

    expect(opponent.battleZone.length).toBe(0);
    expect(opponent.hand.length).toBe(handBefore + 1);
  });

  it('青銅の鎧: デッキからマナ加速', () => {
    const { state, ai, logger } = setupTestGame();
    const player = state.players[0];
    const manaBefore = player.manaZone.length;
    const deckBefore = player.deck.length;

    const cardDef = CardRegistry.resolve('bronze-arm-tribe-effect');
    resolveOnPlayEffects(cardDef, 999, 0, state, ai, logger);

    expect(player.manaZone.length).toBe(manaBefore + 1);
    expect(player.deck.length).toBe(deckBefore - 1);
  });

  it('ホーリー・スパーク: 相手クリーチャー全タップ', () => {
    const { state, ai, logger } = setupTestGame();
    const opponent = state.players[1];
    // 3体配置
    for (let i = 0; i < 3; i++) {
      opponent.battleZone.push({
        definitionId: 'brawler-zyler',
        instanceId: 6000 + i,
        tapped: false,
        summoningSickness: false,
        addedPower: 0,
        temporaryKeywords: [],
      });
    }

    const cardDef = CardRegistry.resolve('ホーリー・スパーク');
    resolveOnPlayEffects(cardDef, 999, 0, state, ai, logger);

    for (const creature of opponent.battleZone) {
      expect(creature.tapped).toBe(true);
    }
  });

  it('シールドトリガー: デーモン・ハンドがSTで発動', () => {
    const { state, ai, logger } = setupTestGame();
    // 攻撃側(player 0)のバトルゾーンにクリーチャー配置
    const attacker = state.players[0];
    attacker.battleZone.push({
      definitionId: 'brawler-zyler',
      instanceId: 7000,
      tapped: false,
      summoningSickness: false,
      addedPower: 0,
      temporaryKeywords: [],
    });

    // 防御側(player 1)の手札にデーモン・ハンドを追加
    const defender = state.players[1];
    defender.hand.push({ definitionId: 'terror-pit', instanceId: 7001 });

    // player 1がST発動 → opponent(player 0)のクリーチャーを破壊
    const triggered = resolveShieldTrigger(
      { definitionId: 'terror-pit', instanceId: 7001 },
      1, state, ai, logger,
    );

    expect(triggered).toBe(true);
    expect(attacker.battleZone.length).toBe(0); // 攻撃側のクリーチャーが破壊された
    expect(attacker.graveyard.length).toBe(1);
    // 呪文は墓地に行く
    expect(defender.graveyard.some(c => c.instanceId === 7001)).toBe(true);
  });
});
