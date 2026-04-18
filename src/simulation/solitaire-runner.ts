import { GameState, GamePhase, CardType, CardInstance, CreatureInstance, PlayerState } from '../types';
import { CardRegistry } from '../cards';
import { SeededRandom } from '../utils/random';
import { GameLogger, cardName } from '../utils/logger';
import { drawCard, handToManaZone, handToBattleZone } from '../engine/zones';
import {
  untapAll, canPayMana, payMana, getPlayableCards,
  canPayTwinpactSpell, payTwinpactSpellMana, getPlayableTwinpactSpells,
} from '../engine/mana';
import { resolveOnPlayEffects, resolveOnOtherCreaturePlay } from '../engine/effect-resolver';
import { GailVesperAI } from '../ai/gail-vesper-ai';

/** ソリティア1ゲームの結果 */
export interface SolitaireResult {
  /** エムラクールを着地させたターン（0 = 未達成） */
  comboTurn: number;
  /** 着地したエムラクールの総数（追加ターン含む） */
  emrakulCount: number;
  /** ゲームが終了したターン数 */
  totalTurns: number;
  /** 追加ターンを獲得できたか */
  hadExtraTurn: boolean;
  /** 各ターン末のP12000クリーチャー数（デバッグ用） */
  p12kHistory: number[];
}

/** ソリティア設定 */
export interface SolitaireConfig {
  seed: number;
  verbose: boolean;
  maxTurns?: number;  // デフォルト15
}

/**
 * デッキIDリストからカードインスタンスを生成
 */
function buildDeck(cardIds: string[], startId: number): CardInstance[] {
  let nextId = startId;
  return cardIds.map(id => ({ definitionId: id, instanceId: nextId++ }));
}

/**
 * バトルゾーンにP12000以上のクリーチャー数を返す
 */
function countP12kInBZ(player: PlayerState): number {
  return player.battleZone.filter(c => {
    const d = CardRegistry.getById(c.definitionId);
    return (d?.power ?? 0) >= 12000;
  }).length;
}

/**
 * バトルゾーン内のエムラクール数を返す
 */
function countEmrakulInBZ(player: PlayerState): number {
  return player.battleZone.filter(c => c.definitionId === 'emrakul').length;
}

/**
 * 一人回しシミュレーションを1ゲーム実行
 */
export function runSolitaire(
  deckIds: string[],
  config: SolitaireConfig,
): SolitaireResult {
  const maxTurns = config.maxTurns ?? 15;
  const rng = new SeededRandom(config.seed);
  const logger = new GameLogger(config.verbose);
  const ai = new GailVesperAI(new SeededRandom(config.seed + 1));

  // === 初期状態構築 ===
  const shuffled = rng.shuffle(buildDeck(deckIds, 1));

  const player: PlayerState = {
    deck: shuffled,
    hand: [],
    manaZone: [],
    battleZone: [],
    shieldZone: [],
    graveyard: [],
  };

  // シールド5枚
  for (let i = 0; i < 5; i++) {
    const card = player.deck.shift();
    if (card) player.shieldZone.push(card);
  }

  // 初期手札5枚
  for (let i = 0; i < 5; i++) {
    drawCard(player);
  }

  // ゲームステートを最小限で構築（ソリティア用）
  const state: GameState = {
    turn: 1,
    activePlayerId: 0,
    phase: GamePhase.MAIN,
    players: [player, {
      // ダミーの相手プレイヤー（ソリティアでは操作しない）
      deck: [],
      hand: [],
      manaZone: [],
      battleZone: [],
      shieldZone: [],
      graveyard: [],
    }],
    winner: null,
    winReason: null,
    isFirstTurn: true,
    nextInstanceId: 10000,
    extraTurnPending: false,
    isExtraTurn: false,
  };

  // === 結果トラッキング ===
  let comboTurn = 0;
  let totalEmrakulCount = 0;
  let hadExtraTurn = false;
  const p12kHistory: number[] = [];

  logger.log('════════════════════════════════');
  logger.log('  緑単ゲイルヴェスパー ソリティア開始');
  logger.log(`  手札: ${player.hand.map(c => cardName(c.definitionId)).join(', ')}`);
  logger.log('════════════════════════════════');

  // === メインループ ===
  let trueTurn = 1; // 純粋なターン数（追加ターン含まず）

  while (trueTurn <= maxTurns) {
    const isExtra = state.isExtraTurn ?? false;
    logger.turnHeader(state.turn, 0, state);
    if (isExtra) logger.log('  ★ 追加ターン');

    // --- アンタップフェーズ ---
    state.phase = GamePhase.UNTAP;
    untapAll(player);

    // --- ジーク・ナハトファルターのターン開始時効果 ---
    // マナ5以上あればマナゾーンのジークを手札に戻せる
    if (player.manaZone.length >= 5) {
      const ziekInMana = player.manaZone.filter(m => m.definitionId === 'ziek_nachtfalter');
      for (const ziek of ziekInMana) {
        const idx = player.manaZone.findIndex(m => m.instanceId === ziek.instanceId);
        if (idx >= 0) {
          player.manaZone.splice(idx, 1);
          player.hand.push({ definitionId: ziek.definitionId, instanceId: ziek.instanceId });
          logger.log(`  ジーク: マナから手札に回収`);
          break; // 1回のみ（ルール上1ターン1回）
        }
      }
    }

    // --- ドローフェーズ ---
    state.phase = GamePhase.DRAW;
    if (!state.isFirstTurn) {
      const drawn = drawCard(player);
      if (drawn) logger.log(`  ドロー: ${cardName(drawn.definitionId)}`);
      else {
        logger.log('  山札切れ！終了');
        break;
      }
    }

    // --- マナチャージフェーズ ---
    state.phase = GamePhase.MANA_CHARGE;
    if (player.hand.length > 0) {
      const handDefs = player.hand.map(c => CardRegistry.getById(c.definitionId)!);
      const handInsts = player.hand.map(c => ({ id: c.instanceId, defId: c.definitionId }));
      const chargeId = ai.chooseManaCharge(handDefs, handInsts, state, 0);
      if (chargeId !== null) {
        const charged = player.hand.find(c => c.instanceId === chargeId);
        if (charged) {
          handToManaZone(player, chargeId);
          logger.log(`  マナチャージ: ${cardName(charged.definitionId)}`);
        }
      }
    }

    // --- メインフェーズ ---
    state.phase = GamePhase.MAIN;
    state.turnData = {};

    let playCount = 0;
    while (playCount < 30) {  // 無限ループ防止
      // BZ上限チェック（7枠）
      const bzFull = player.battleZone.length >= 7;

      // プレイ可能なカードを取得
      const playableCreatures = bzFull
        ? []
        : getPlayableCards(player, state).filter(d =>
            d.type === CardType.CREATURE ||
            d.type === CardType.EVOLUTION_CREATURE ||
            d.type === CardType.D2_FIELD,
          );
      const playableSpells = getPlayableCards(player, state).filter(d => d.type === CardType.SPELL);
      // ツインパクト呪文面
      const playableTwinSpells = getPlayableTwinpactSpells(player, state);

      const allPlayable = [
        ...playableCreatures.map(c => ({ def: c, asSpell: false })),
        ...playableSpells.map(c => ({ def: c, asSpell: false })),
        ...playableTwinSpells.map(c => ({ def: c, asSpell: true })),
      ];

      if (allPlayable.length === 0) break;

      // AIにカード選択させる（クリーチャー面）
      const handInsts = player.hand.map(c => ({ id: c.instanceId, defId: c.definitionId }));
      const playableDefsForAI = [...new Map(allPlayable.map(p => [p.def.id, p.def])).values()];

      let chosenId: number | null = null;
      let playAsSpell = false;

      // AIの選択
      const aiChoice = ai.chooseCardToPlay(playableDefsForAI, handInsts, state, 0);
      if (aiChoice === null) break;

      const chosenDef = CardRegistry.getById(
        player.hand.find(c => c.instanceId === aiChoice)?.definitionId ?? '',
      );
      if (!chosenDef) break;

      // ツインパクトの場合: クリーチャー or 呪文どちらで出すか
      if (chosenDef.twinpactSpell && !bzFull) {
        playAsSpell = ai.chooseToPlayTwinpactAsSpell(chosenDef, state, 0);
        // 呪文面を選んだがクリーチャー面もプレイ可能か確認
        if (!playAsSpell && !canPayMana(player, chosenDef, state)) {
          playAsSpell = true; // クリーチャー面が出せない場合は呪文面
        }
        if (playAsSpell && !canPayTwinpactSpell(player, chosenDef, state)) {
          playAsSpell = false; // 呪文面も出せなければスキップ
        }
      }

      chosenId = aiChoice;

      const cardInst = player.hand.find(c => c.instanceId === chosenId);
      if (!cardInst) break;

      // === ツインパクト呪文面でプレイ ===
      if (playAsSpell && chosenDef.twinpactSpell) {
        const paid = payTwinpactSpellMana(player, chosenDef, (untapped, cost, civs) =>
          ai.chooseManaToTap(untapped, cost, civs),
        );
        if (!paid) break;

        const idx = player.hand.indexOf(cardInst);
        player.hand.splice(idx, 1);
        logger.log(`  呪文面発動: レッツ・ゴイチゴ (コスト${chosenDef.twinpactSpell.cost})`);

        // 呪文効果を解決（ツインパクト呪文のエフェクト）
        if (chosenDef.twinpactSpell.effects) {
          const { resolveEffect } = require('../engine/effect-resolver');
          const ctx = {
            state,
            sourcePlayerId: 0 as 0 | 1,
            sourceCardInstanceId: cardInst.instanceId,
            ai,
            logger,
          };
          for (const effect of chosenDef.twinpactSpell.effects) {
            resolveEffect(effect, ctx);
          }
        }
        player.graveyard.push(cardInst);
      }
      // === 通常呪文でプレイ ===
      else if (chosenDef.type === CardType.SPELL) {
        const paid = payMana(player, chosenDef, (untapped, cost, civs) =>
          ai.chooseManaToTap(untapped, cost, civs), state,
        );
        if (!paid) break;

        const idx = player.hand.indexOf(cardInst);
        player.hand.splice(idx, 1);
        logger.log(`  呪文発動: ${chosenDef.name} (コスト${chosenDef.cost})`);
        resolveOnPlayEffects(chosenDef, cardInst.instanceId, 0, state, ai, logger);
        player.graveyard.push(cardInst);
      }
      // === クリーチャー or D2フィールド ===
      else {
        if (bzFull) break;
        if (!canPayMana(player, chosenDef, state)) break;

        const paid = payMana(player, chosenDef, (untapped, cost, civs) =>
          ai.chooseManaToTap(untapped, cost, civs), state,
        );
        if (!paid) break;

        const creature = handToBattleZone(player, chosenId);
        if (!creature) break;

        logger.log(
          `  召喚: ${chosenDef.name} (コスト${chosenDef.cost} / パワー${chosenDef.power ?? '-'})`,
        );

        // エムラクール着地チェック
        if (chosenDef.id === 'emrakul') {
          totalEmrakulCount++;
          if (comboTurn === 0) comboTurn = state.turn;
          logger.log(`  ★★★ エムラクール着地！(${totalEmrakulCount}体目, ターン${state.turn})`);
        }

        // cipエフェクト解決
        resolveOnPlayEffects(chosenDef, creature.instanceId, 0, state, ai, logger);

        // ジーク・ナハトファルターの誘発（P12000以上が登場した時）
        if ((chosenDef.power ?? 0) >= 12000) {
          resolveOnOtherCreaturePlay(chosenDef, creature.instanceId, 0, state, ai, logger);
        }
      }

      playCount++;
    }

    // --- ターン終了処理 ---
    const p12k = countP12kInBZ(player);
    p12kHistory.push(p12k);
    logger.log(
      `  ターン${state.turn}終了: BZ${player.battleZone.length}体, P12k=${p12k}, マナ=${player.manaZone.length}`,
    );

    // 追加ターン判定
    const pendingExtra = state.extraTurnPending;
    state.extraTurnPending = false;

    if (pendingExtra) {
      hadExtraTurn = true;
      state.isExtraTurn = true;
      logger.log('  → 追加ターン獲得！');
      // ターン数は増やさない（同じターン数で追加ターン）
    } else {
      state.isExtraTurn = false;
      state.turn++;
      trueTurn++;
    }

    state.isFirstTurn = false;

    // 終了条件: エムラクール2体着地済み & 追加ターンも消化
    if (totalEmrakulCount >= 2 && !pendingExtra) break;
    // 追加ターンが終わったら終了（エムラクール1体でも）
    if (totalEmrakulCount >= 1 && state.isExtraTurn === false && hadExtraTurn) break;
  }

  return {
    comboTurn,
    emrakulCount: totalEmrakulCount,
    totalTurns: state.turn,
    hadExtraTurn,
    p12kHistory,
  };
}

/**
 * N回のソリティアを実行して結果配列を返す
 */
export function runSolitaireN(
  deckIds: string[],
  config: Omit<SolitaireConfig, 'seed'> & { games: number; baseSeed: number },
): SolitaireResult[] {
  const results: SolitaireResult[] = [];
  for (let i = 0; i < config.games; i++) {
    const result = runSolitaire(deckIds, {
      seed: config.baseSeed + i,
      verbose: config.verbose && i === 0,
      maxTurns: config.maxTurns,
    });
    results.push(result);
    if ((i + 1) % 100 === 0 || i === config.games - 1) {
      const pct = (((i + 1) / config.games) * 100).toFixed(0);
      process.stdout.write(`\r  進捗: ${i + 1}/${config.games} (${pct}%)`);
    }
  }
  process.stdout.write('\n');
  return results;
}
