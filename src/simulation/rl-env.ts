import { GameState, GamePhase, CardType, PlayerState } from '../types';
import { CardRegistry } from '../cards';
import { SeededRandom } from '../utils/random';
import { drawCard, handToManaZone, handToBattleZone } from '../engine/zones';
import { untapAll, canPayMana, payMana, getPlayableCards, canPayTwinpactSpell, payTwinpactSpellMana, getPlayableTwinpactSpells } from '../engine/mana';
import { resolveOnPlayEffects, resolveOnOtherCreaturePlay } from '../engine/effect-resolver';
import { ACTION_SPACE_SIZE, ACTION_PASS, ACTION_TWINPACT_SPELL, getCardIndex } from './env-actions';
import { extractStateVector } from './env-state';
import { GameLogger } from '../utils/logger';
import { GailVesperAI } from '../ai/gail-vesper-ai';
import { RLConfig } from '../config';

export interface EnvState {
  stateVector: number[];
  validActions: number[];
  phase: 'MANA_CHARGE' | 'MAIN';
}

export interface StepResult {
  nextState: EnvState | null;
  reward: number;
  done: boolean;
  emrakulCount: number;
  turn: number;
}

/** 盤面のP12000以上の数をカウント */
function countP12kInBZ(player: PlayerState): number {
  return player.battleZone.filter(c => (CardRegistry.getById(c.definitionId)?.power ?? 0) >= 12000).length;
}

/**
 * RL学習用のジェネレータベースの環境
 */
export class SolitaireRLEnv {
  private generator!: Generator<EnvState, void, number>;
  private deckIds: string[];
  public currentEnvState: EnvState | null = null;
  private lastReward = 0;
  private done = false;
  private emrakulCount = 0;
  private turnCount = 0;
  
  constructor(deckIds: string[]) {
    this.deckIds = deckIds;
  }

  public reset(seed: number): EnvState {
    this.generator = this.gameLoop(seed);
    const res = this.generator.next();
    this.currentEnvState = res.value as EnvState;
    this.done = res.done ?? false;
    this.lastReward = 0;
    this.emrakulCount = 0;
    this.turnCount = 1;
    return this.currentEnvState;
  }

  public step(actionIndex: number): StepResult {
    if (this.done) throw new Error("Environment is already done");
    
    const res = this.generator.next(actionIndex);
    this.done = res.done ?? false;
    this.currentEnvState = res.done ? null : res.value as EnvState;

    return {
      nextState: this.currentEnvState,
      reward: this.lastReward,
      done: this.done,
      emrakulCount: this.emrakulCount,
      turn: this.turnCount,
    };
  }

  private *gameLoop(seed: number): Generator<EnvState, void, number> {
    const maxTurns = 15;
    const rng = new SeededRandom(seed);
    const logger = new GameLogger(false);
    // ターゲット選択など一部の操作はヒューリスティックAIを流用
    const ai = new GailVesperAI(new SeededRandom(seed + 1));

    let nextId = 1;
    const player: PlayerState = {
      deck: rng.shuffle(this.deckIds.map(id => ({ definitionId: id, instanceId: nextId++ }))),
      hand: [], manaZone: [], battleZone: [], shieldZone: [], graveyard: [],
    };

    for (let i = 0; i < 5; i++) {
        const c = player.deck.shift();
        if (c) player.shieldZone.push(c);
    }
    for (let i = 0; i < 5; i++) {
      drawCard(player);
    }

    const state: GameState = {
      turn: 1, activePlayerId: 0, phase: GamePhase.MAIN,
      players: [player, { deck: [], hand: [], manaZone: [], battleZone: [], shieldZone: [], graveyard: [] }],
      winner: null, winReason: null, isFirstTurn: true, nextInstanceId: 10000,
      extraTurnPending: false, isExtraTurn: false,
    };

    let totalEmrakulCount = 0;
    let trueTurn = 1;

    while (trueTurn <= maxTurns) {
      state.phase = GamePhase.UNTAP;
      untapAll(player);
      this.lastReward = 0; // ターン開始時にリセット

      if (player.manaZone.length >= 5) {
        const ziekInMana = player.manaZone.filter(m => m.definitionId === 'ziek_nachtfalter');
        for (const ziek of ziekInMana) {
          const idx = player.manaZone.findIndex(m => m.instanceId === ziek.instanceId);
          if (idx >= 0) {
            player.manaZone.splice(idx, 1);
            player.hand.push({ definitionId: ziek.definitionId, instanceId: ziek.instanceId });
            break;
          }
        }
      }

      state.phase = GamePhase.DRAW;
      if (!state.isFirstTurn) {
        if (!drawCard(player)) break; // 山札切れ
      }

      // === MANA_CHARGE ===
      state.phase = GamePhase.MANA_CHARGE;
      if (player.hand.length > 0) {
        const validActions: number[] = [ACTION_PASS];
        const added = new Set<number>();
        for (const card of player.hand) {
          const idx = getCardIndex(card.definitionId);
          if (idx >= 0 && !added.has(idx)) {
            validActions.push(idx);
            added.add(idx);
          }
        }

        const action = yield { stateVector: extractStateVector(state, 'MANA_CHARGE'), validActions, phase: 'MANA_CHARGE' as const };
        
        if (action !== ACTION_PASS) {
          const targetCard = player.hand.find(c => getCardIndex(c.definitionId) === action);
          if (targetCard) handToManaZone(player, targetCard.instanceId);
        }
      }

      // === MAIN ===
      state.phase = GamePhase.MAIN;
      state.turnData = {};
      let playCount = 0;

      while (playCount < 30) {
        const bzFull = player.battleZone.length >= 7;
        const playableCreatures = bzFull ? [] : getPlayableCards(player, state).filter(d =>
          d.type === CardType.CREATURE || d.type === CardType.D2_FIELD || d.type === CardType.EVOLUTION_CREATURE
        );
        const playableSpells = getPlayableCards(player, state).filter(d => d.type === CardType.SPELL);
        const playableTwinSpells = getPlayableTwinpactSpells(player, state);

        const validActions: number[] = [ACTION_PASS];
        const added = new Set<number>();
        for (const c of playableCreatures) { const idx = getCardIndex(c.id); if (idx >= 0 && !added.has(idx)) { validActions.push(idx); added.add(idx); } }
        for (const c of playableSpells) { const idx = getCardIndex(c.id); if (idx >= 0 && !added.has(idx)) { validActions.push(idx); added.add(idx); } }
        if (playableTwinSpells.length > 0) validActions.push(ACTION_TWINPACT_SPELL);

        if (validActions.length === 1) break; // PASSのみ

        const action = yield { stateVector: extractStateVector(state, 'MAIN'), validActions, phase: 'MAIN' as const };

        if (action === ACTION_PASS) break;

        let chosenDef;
        let isTwinSpell = false;
        if (action === ACTION_TWINPACT_SPELL) {
          chosenDef = CardRegistry.getById('ichigocchi_tank');
          isTwinSpell = true;
        } else {
          chosenDef = player.hand.map(c => CardRegistry.getById(c.definitionId)!).find(d => getCardIndex(d.id) === action);
        }

        if (!chosenDef) break;
        const cardInst = player.hand.find(c => c.definitionId === chosenDef.id);
        if (!cardInst) break;

        if (isTwinSpell && chosenDef.twinpactSpell) {
          if (!payTwinpactSpellMana(player, chosenDef, ai.chooseManaToTap.bind(ai))) break;
          player.hand.splice(player.hand.indexOf(cardInst), 1);
          if (chosenDef.twinpactSpell.effects) {
            const { resolveEffect } = require('../engine/effect-resolver');
            const ctx = { state, sourcePlayerId: 0, sourceCardInstanceId: cardInst.instanceId, ai, logger };
            for (const effect of chosenDef.twinpactSpell.effects) resolveEffect(effect, ctx);
          }
          player.graveyard.push(cardInst);
        } else if (chosenDef.type === CardType.SPELL) {
          if (!payMana(player, chosenDef, ai.chooseManaToTap.bind(ai), state)) break;
          player.hand.splice(player.hand.indexOf(cardInst), 1);
          resolveOnPlayEffects(chosenDef, cardInst.instanceId, 0, state, ai, logger);
          player.graveyard.push(cardInst);
        } else {
          if (bzFull) break;
          if (!payMana(player, chosenDef, ai.chooseManaToTap.bind(ai), state)) break;
          const creature = handToBattleZone(player, cardInst.instanceId);
          if (!creature) break;

          if (chosenDef.id === 'emrakul') {
            totalEmrakulCount++;
            this.lastReward += RLConfig.rewards.emrakulSummon; // エムラクール召喚報酬
          }

          resolveOnPlayEffects(chosenDef, creature.instanceId, 0, state, ai, logger);
          if ((chosenDef.power ?? 0) >= 12000) {
            resolveOnOtherCreaturePlay(chosenDef, creature.instanceId, 0, state, ai, logger);
          }
        }
        playCount++;
      }

      // --- 中間報酬計算 (ターン終了時) ---
      const p12k = countP12kInBZ(player);
      const gail = player.battleZone.some(c => c.definitionId === 'gail_vesper');
      this.lastReward += p12k * RLConfig.rewards.p12kInBz;
      this.lastReward += player.manaZone.length * RLConfig.rewards.manaCharge;
      if (gail) this.lastReward += RLConfig.rewards.gailVesperSummon;
      this.emrakulCount = totalEmrakulCount;

      const pendingExtra = state.extraTurnPending;
      state.extraTurnPending = false;
      if (pendingExtra) {
        state.isExtraTurn = true;
      } else {
        state.isExtraTurn = false;
        state.turn++;
        trueTurn++;
        this.turnCount = state.turn;
      }
      state.isFirstTurn = false;

      if (totalEmrakulCount >= 2 && !pendingExtra) break;
      if (totalEmrakulCount >= 1 && state.isExtraTurn === false) break;
    }

    // ゲーム終了時ペナルティ
    if (totalEmrakulCount === 0) {
      this.lastReward -= RLConfig.rewards.failurePenalty; // 失敗ペナルティ
    }
    this.lastReward -= (state.turn * RLConfig.rewards.turnPenalty); // ターン経過ペナルティ
  }
}
