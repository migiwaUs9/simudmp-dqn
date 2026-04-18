import {
  GameState, GameConfig, GameResult, GamePhase, WinReason,
  CardInstance, CardType, Keyword, Civilization
} from '../types';
import { CardRegistry } from '../cards';
import { AIPlayer } from '../ai/ai-player';
import { SeededRandom } from '../utils/random';
import { GameLogger, cardName } from '../utils/logger';
import { drawCard, handToManaZone, handToBattleZone } from './zones';
import { untapAll, canPayMana, payMana, getPlayableCards } from './mana';
import { getAttackers, getBlockers, getBreakCount, getEffectivePower, hasKeyword, executeShieldBreak, resolveBattle, AttackTarget } from './combat';
import { checkDeckOut, declareDirectAttackWin } from './win-condition';
import { resolveOnPlayEffects, resolveOnAttackEffects, resolveShieldTrigger, resolveOnOtherCreaturePlay, resolveEndOfTurnEffects } from './effect-resolver';

/** デッキ（カードIDリスト）からカードインスタンスを生成 */
function buildDeck(cardIds: string[], startId: number): CardInstance[] {
  let nextId = startId;
  return cardIds.map(id => ({
    definitionId: id,
    instanceId: nextId++,
  }));
}

/** ゲーム初期状態を作成 */
export function createInitialState(
  deck1Ids: string[],
  deck2Ids: string[],
  rng: SeededRandom,
): GameState {
  const deck1 = rng.shuffle(buildDeck(deck1Ids, 1));
  const deck2 = rng.shuffle(buildDeck(deck2Ids, 1000));

  const state: GameState = {
    turn: 1,
    activePlayerId: 0,
    phase: GamePhase.GAME_START,
    players: [
      {
        deck: deck1,
        hand: [],
        manaZone: [],
        battleZone: [],
        shieldZone: [],
        graveyard: [],
      },
      {
        deck: deck2,
        hand: [],
        manaZone: [],
        battleZone: [],
        shieldZone: [],
        graveyard: [],
      },
    ],
    winner: null,
    winReason: null,
    isFirstTurn: true,
    nextInstanceId: 2000,
  };

  // シールドを5枚セット
  for (let p = 0; p < 2; p++) {
    for (let i = 0; i < 5; i++) {
      const card = state.players[p].deck.shift();
      if (card) state.players[p].shieldZone.push(card);
    }
  }

  // 手札を5枚ドロー
  for (let p = 0; p < 2; p++) {
    for (let i = 0; i < 5; i++) {
      drawCard(state.players[p]);
    }
  }

  return state;
}

/** ゲームのメインターンループ（共通処理） */
function runTurnLoop(
  state: GameState,
  ais: [AIPlayer, AIPlayer],
  logger: GameLogger,
  firstPlayer: 0 | 1,
  maxTurns?: number,   // undefined = 無制限（runGame用）
): void {
  const startTurn = state.turn;

  while (state.winner === null && state.turn <= 100) {
    if (maxTurns !== undefined && state.turn - startTurn >= maxTurns) break;

    const pid = state.activePlayerId;
    const opponent = (pid === 0 ? 1 : 0) as 0 | 1;
    const player = state.players[pid];
    const ai = ais[pid];

    logger.turnHeader(state.turn, pid, state);

    // --- アンタップフェーズ ---
    state.phase = GamePhase.UNTAP;
    untapAll(player);

    // --- ドローフェーズ ---
    state.phase = GamePhase.DRAW;
    if (!state.isFirstTurn) {
      const drawn = drawCard(player);
      if (!drawn) {
        checkDeckOut(state);
        break;
      }
      logger.log(`  ドロー: ${cardName(drawn.definitionId)}`);
    }

    // --- マナチャージフェーズ ---
    state.phase = GamePhase.MANA_CHARGE;
    if (player.hand.length > 0) {
      const handDefs = player.hand.map(c => CardRegistry.getById(c.definitionId)!);
      const handInsts = player.hand.map(c => ({ id: c.instanceId, defId: c.definitionId }));
      const chargeId = ai.chooseManaCharge(handDefs, handInsts, state, pid);
      if (chargeId !== null) {
        const card = player.hand.find(c => c.instanceId === chargeId);
        if (card) {
          handToManaZone(player, chargeId);
          logger.log(`  マナチャージ: ${cardName(card.definitionId)}`);
        }
      }
    }

    // --- メインフェーズ ---
    state.phase = GamePhase.MAIN;
    state.turnData = state.turnData || {};
    state.turnData[`fireSummons_${pid}`] = 0;
    let playCount = 0;
    while (playCount < 20) {
      const playable = getPlayableCards(player, state);
      if (playable.length === 0) break;

      const handInsts = player.hand.map(c => ({ id: c.instanceId, defId: c.definitionId }));
      const chosenId = ai.chooseCardToPlay(playable, handInsts, state, pid);
      if (chosenId === null) break;

      const cardInst = player.hand.find(c => c.instanceId === chosenId);
      if (!cardInst) break;

      const cardDef = CardRegistry.getById(cardInst.definitionId);
      if (!cardDef || !canPayMana(player, cardDef, state)) break;

      const paid = payMana(player, cardDef, (untapped, cost, civs) =>
        ai.chooseManaToTap(untapped, cost, civs)
      , state);
      if (!paid) break;

      if (cardDef.type === CardType.CREATURE || cardDef.type === CardType.EVOLUTION_CREATURE) {
        if (cardDef.civilizations.includes(Civilization.FIRE)) {
          state.turnData![`fireSummons_${pid}`]++;
        }
        const creature = handToBattleZone(player, chosenId);
        if (creature) {
          logger.log(`  召喚: ${cardDef.name} (コスト${cardDef.cost} / パワー${cardDef.power})`);
          if (hasKeyword(creature, Keyword.SPEED_ATTACKER)) {
            creature.summoningSickness = false;
          }
          resolveOnPlayEffects(cardDef, creature.instanceId, pid, state, ai, logger);
          resolveOnOtherCreaturePlay(cardDef, creature.instanceId, pid, state, ai, logger);
        }
      } else if (cardDef.type === CardType.SPELL) {
        const card = player.hand.find(c => c.instanceId === chosenId);
        if (card) {
          const idx = player.hand.indexOf(card);
          player.hand.splice(idx, 1);
          resolveOnPlayEffects(cardDef, card.instanceId, pid, state, ai, logger);
          player.graveyard.push(card);
          logger.log(`  呪文発動: ${cardDef.name} (コスト${cardDef.cost})`);
        }
      }

      playCount++;
    }

    // --- 攻撃フェーズ ---
    state.phase = GamePhase.ATTACK;
    const defenderPlayer = state.players[opponent];
    let attackCount = 0;

    while (state.winner === null && attackCount < 20) {
      const attackers = getAttackers(player, attackCount);
      if (attackers.length === 0) break;

      const forcedAttacker = attackers.find(a => hasKeyword(a, Keyword.ATTACK_EACH_TURN));
      let attackDecision;
      if (forcedAttacker) {
        attackDecision = ai.chooseAttack([forcedAttacker], state, pid) || { attackerInstanceId: forcedAttacker.instanceId, target: { type: 'player' as const } };
      } else {
        attackDecision = ai.chooseAttack(attackers, state, pid);
      }
      if (!attackDecision) break;

      const attacker = player.battleZone.find(c => c.instanceId === attackDecision.attackerInstanceId);
      if (!attacker) break;

      const attackerDef = CardRegistry.getById(attacker.definitionId)!;
      attacker.tapped = true;

      resolveOnAttackEffects(attackerDef, attacker.instanceId, pid, state, ai, logger);

      if (attackDecision.target.type === 'player') {
        logger.log(`  攻撃: ${attackerDef.name}(${getEffectivePower(attacker)}) → プレイヤー`);

        if (!hasKeyword(attacker, Keyword.ATTACK_CANNOT_BE_BLOCKED)) {
          const blockers = getBlockers(defenderPlayer);
          if (blockers.length > 0) {
            const blockerId = ais[opponent].chooseBlock(blockers, attacker, state, opponent);
            if (blockerId !== null) {
              const blocker = defenderPlayer.battleZone.find(c => c.instanceId === blockerId);
              if (blocker) {
                const blockerDef = CardRegistry.getById(blocker.definitionId)!;
                logger.log(`    ブロック: ${blockerDef.name}(${getEffectivePower(blocker)})`);
                blocker.tapped = true;
                resolveBattle(attacker, blocker, player, defenderPlayer, logger);
                attackCount++;
                continue;
              }
            }
          }
        }

        if (defenderPlayer.shieldZone.length === 0) {
          logger.log(`  ★ ダイレクトアタック! プレイヤー${pid + 1}の勝利!`);
          declareDirectAttackWin(state, pid);
          break;
        }

        const breakCount = getBreakCount(attacker);
        const { brokenCards } = executeShieldBreak(
          defenderPlayer,
          breakCount,
          logger,
          (shieldCount) => ai.chooseShieldsToBreak(shieldCount, breakCount),
        );
        for (const broken of brokenCards) {
          resolveShieldTrigger(broken, opponent, state, ais[opponent], logger);
        }

      } else if (attackDecision.target.type === 'creature') {
        const targetId = attackDecision.target.instanceId;
        const targetCreature = defenderPlayer.battleZone.find(c => c.instanceId === targetId);
        if (targetCreature && targetCreature.tapped) {
          const targetDef = CardRegistry.getById(targetCreature.definitionId)!;
          logger.log(`  攻撃: ${attackerDef.name}(${getEffectivePower(attacker)}) → ${targetDef.name}(${getEffectivePower(targetCreature)})`);
          resolveBattle(attacker, targetCreature, player, defenderPlayer, logger);
        }
      }

      attackCount++;
    }

    // --- エンドフェーズ ---
    state.phase = GamePhase.END_OF_TURN;
    resolveEndOfTurnEffects(state, pid, ais[pid], logger);

    for (const creature of player.battleZone) {
      creature.summoningSickness = false;
    }
    for (const creature of player.battleZone) {
      creature.temporaryKeywords = [];
      creature.addedPower = 0;
    }

    if (state.isFirstTurn) {
      state.isFirstTurn = false;
    }
    state.activePlayerId = opponent;
    if (opponent === firstPlayer) {
      state.turn++;
    }
  }
}

/** 1ゲームを実行 */
export function runGame(
  deck1Ids: string[],
  deck2Ids: string[],
  ai1: AIPlayer,
  ai2: AIPlayer,
  config: GameConfig,
): GameResult {
  const rng = new SeededRandom(config.seed);
  const logger = new GameLogger(config.verbose);

  const state = createInitialState(deck1Ids, deck2Ids, rng);
  const ais: [AIPlayer, AIPlayer] = [ai1, ai2];

  const firstPlayer = config.fixedFirstPlayer !== undefined
    ? config.fixedFirstPlayer
    : ((rng.next() < 0.5 ? 0 : 1) as 0 | 1);
  state.activePlayerId = firstPlayer;

  logger.log(`════════════════════════════════`);
  logger.log(`  ゲーム開始: プレイヤー${firstPlayer + 1}が先攻`);
  logger.log(`════════════════════════════════`);

  runTurnLoop(state, ais, logger, firstPlayer);

  // 100ターン超過は引き分け扱い（先攻勝ち）
  if (state.winner === null) {
    state.winner = firstPlayer;
    state.winReason = WinReason.DECK_OUT;
  }

  return {
    winner: state.winner as 0 | 1,
    winReason: state.winReason!,
    turns: state.turn,
    firstPlayerId: firstPlayer,
  };
}

/**
 * 途中状態から最大 maxTurns ターン分だけゲームを進める（プレイアウト用）
 * 終了時の winner を返す。打ち切り時は null。
 */
export function continueGame(
  state: GameState,
  ais: [AIPlayer, AIPlayer],
  maxTurns: number,
): 0 | 1 | null {
  const logger = new GameLogger(false);
  const firstPlayer = state.activePlayerId;
  runTurnLoop(state, ais, logger, firstPlayer, maxTurns);
  return state.winner;
}
