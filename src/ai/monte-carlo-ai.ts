import {
  CardDefinition, CreatureInstance, GameState, ManaCard, Civilization, Keyword, CardType, Race,
} from '../types';
import { AIPlayer } from './ai-player';
import { AttackTarget, hasKeyword } from '../engine/combat';
import { CardRegistry } from '../cards';
import { SeededRandom } from '../utils/random';
import { deepCopyGameState } from '../engine/deep-copy';
import { continueGame } from '../engine/game';
import { HeuristicAI } from './heuristic-ai';
import { handToBattleZone } from '../engine/zones';
import { payMana, canPayMana } from '../engine/mana';

/**
 * モンテカルロAI
 * 各判断ポイントで候補行動ごとにプレイアウトを複数回実施し、
 * スコアが最も高い行動を選択する。
 */
export class MonteCarloAI implements AIPlayer {
  private rng: SeededRandom;
  /** プレイアウト用の独立RNG（実ゲームのRNGを消費しない） */
  private playoutRng: SeededRandom;
  private playoutsPerAction: number;
  private maxPlayoutTurns: number;
  private rolloutAI: HeuristicAI;

  constructor(rng: SeededRandom, playoutsPerAction = 20, maxPlayoutTurns = 15) {
    this.rng = rng;
    this.playoutRng = new SeededRandom(Math.floor(rng.next() * 1e9));
    this.playoutsPerAction = playoutsPerAction;
    this.maxPlayoutTurns = maxPlayoutTurns;
    this.rolloutAI = new HeuristicAI(new SeededRandom(Math.floor(rng.next() * 1e9)));
  }

  /**
   * 候補リストの各行動についてプレイアウトし、スコアで評価する。
   * heuristicFallback: MCで区別できない場合のフォールバック結果
   */
  private evaluateCandidates<T>(
    candidates: T[],
    state: GameState,
    playerId: 0 | 1,
    apply: (stateCopy: GameState, candidate: T) => void,
    heuristicFallback?: T | null,
  ): T | null {
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    const opponentId = (playerId === 0 ? 1 : 0) as 0 | 1;
    const scores: { candidate: T; totalScore: number }[] = [];

    for (const candidate of candidates) {
      let totalScore = 0;

      for (let i = 0; i < this.playoutsPerAction; i++) {
        const stateCopy = deepCopyGameState(state);
        try {
          apply(stateCopy, candidate);
        } catch { continue; }

        // apply で勝敗が確定した場合
        if (stateCopy.winner !== null) {
          totalScore += stateCopy.winner === playerId ? 100 : -100;
          continue;
        }

        // 行動適用後の即座の盤面評価（重み付き）
        const immediateScore = this.evaluatePosition(stateCopy, playerId);

        // プレイアウトは相手ターンから開始
        stateCopy.activePlayerId = opponentId;

        const seed = Math.floor(this.playoutRng.next() * 1e9);
        const ai0 = new HeuristicAI(new SeededRandom(seed));
        const ai1 = new HeuristicAI(new SeededRandom(seed + 1));
        const ais: [AIPlayer, AIPlayer] = [ai0, ai1];

        const startTurn = stateCopy.turn;
        const winner = continueGame(stateCopy, ais, this.maxPlayoutTurns);

        let playoutScore: number;
        if (winner === playerId) {
          // 早く勝つほど高スコア（最大100点）
          const turnsUsed = stateCopy.turn - startTurn;
          playoutScore = 100 - turnsUsed * 3;
        } else if (winner === opponentId) {
          // 相手が勝つ場合（遅いほどまだマシ）
          const turnsUsed = stateCopy.turn - startTurn;
          playoutScore = -100 + turnsUsed * 3;
        } else {
          // 打ち切り: 盤面評価
          playoutScore = this.evaluatePosition(stateCopy, playerId);
        }

        // 即座の盤面評価30% + プレイアウト結果70%
        totalScore += immediateScore * 0.3 + playoutScore * 0.7;
      }

      const avgScore = totalScore / this.playoutsPerAction;
      scores.push({ candidate, totalScore: avgScore });

    }

    // スコアでソート
    scores.sort((a, b) => b.totalScore - a.totalScore);

    // 上位候補のスコア差が小さい場合はヒューリスティックにフォールバック
    if (scores.length >= 2 && heuristicFallback !== undefined) {
      const diff = scores[0].totalScore - scores[1].totalScore;
      if (diff < 2) {
        return heuristicFallback;
      }
    }

    return scores[0]?.candidate ?? null;
  }

  /** 盤面評価スコア（-50〜+50の範囲、自分有利で正） */
  private evaluatePosition(state: GameState, playerId: 0 | 1): number {
    const opp = (playerId === 0 ? 1 : 0) as 0 | 1;
    const my = state.players[playerId];
    const op = state.players[opp];

    let score = 0;

    // シールド差（相手のシールドが少ないほど有利）
    score += (my.shieldZone.length - op.shieldZone.length) * 8;

    // 盤面パワー差
    const myPower = my.battleZone.reduce((s, c) => {
      const d = CardRegistry.getById(c.definitionId);
      return s + (d?.power ?? 0) / 1000;
    }, 0);
    const opPower = op.battleZone.reduce((s, c) => {
      const d = CardRegistry.getById(c.definitionId);
      return s + (d?.power ?? 0) / 1000;
    }, 0);
    score += (myPower - opPower) * 2;

    // 盤面クリーチャー数差
    score += (my.battleZone.length - op.battleZone.length) * 3;

    // 手札差
    score += (my.hand.length - op.hand.length) * 1;

    // マナ差
    score += (my.manaZone.length - op.manaZone.length) * 0.5;

    return Math.max(-50, Math.min(50, score));
  }

  chooseManaCharge(
    hand: CardDefinition[],
    handInstances: { id: number; defId: string }[],
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (handInstances.length === 0) return null;

    const player = state.players[playerId];
    const manaCount = player.manaZone.length;
    if (manaCount >= 7 && handInstances.length <= 2) return null;

    // ヒューリスティックのフォールバック値を取得
    const heuFallback = this.rolloutAI.chooseManaCharge(hand, handInstances, state, playerId);

    type Candidate = number | null;
    const candidates: Candidate[] = [
      ...handInstances.map(h => h.id as Candidate),
      null,
    ];

    const best = this.evaluateCandidates(
      candidates, state, playerId,
      (sc, candidate) => {
        if (candidate === null) return;
        const p = sc.players[playerId];
        const cardIdx = p.hand.findIndex(c => c.instanceId === candidate);
        if (cardIdx === -1) return;
        const card = p.hand.splice(cardIdx, 1)[0];
        p.manaZone.push({ ...card, tapped: false });
      },
      heuFallback,
    );

    return best ?? null;
  }

  chooseCardToPlay(
    playable: CardDefinition[],
    hand: { id: number; defId: string }[],
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (playable.length === 0) return null;

    // ヒューリスティックのフォールバック値
    const heuFallback = this.rolloutAI.chooseCardToPlay(playable, hand, state, playerId);

    type Candidate = number | null;
    const playableIds = playable.map(p => {
      const found = hand.find(h => h.defId === p.id);
      return found ? found.id : null;
    }).filter(id => id !== null) as number[];

    const candidates: Candidate[] = [...playableIds, null];

    const best = this.evaluateCandidates(
      candidates, state, playerId,
      (sc, candidate) => {
        if (candidate === null) return;
        const p = sc.players[playerId];
        const cardInst = p.hand.find(c => c.instanceId === candidate);
        if (!cardInst) return;
        const cardDef = CardRegistry.getById(cardInst.definitionId);
        if (!cardDef) return;

        if (canPayMana(p, cardDef, sc)) {
          payMana(p, cardDef, (untapped, cost, civs) =>
            this.rolloutAI.chooseManaToTap(untapped, cost, civs), sc);
        }

        if (cardDef.type === CardType.CREATURE || cardDef.type === CardType.EVOLUTION_CREATURE) {
          const creature = handToBattleZone(p, candidate);
          if (creature && hasKeyword(creature, Keyword.SPEED_ATTACKER)) {
            creature.summoningSickness = false;
          }
        } else if (cardDef.type === CardType.SPELL) {
          const idx = p.hand.findIndex(c => c.instanceId === candidate);
          if (idx !== -1) {
            const card = p.hand.splice(idx, 1)[0];
            p.graveyard.push(card);
          }
        }
      },
      heuFallback,
    );

    return best ?? null;
  }

  chooseManaToTap(untapped: ManaCard[], cost: number, requiredCivs: Civilization[]): number[] {
    return this.rolloutAI.chooseManaToTap(untapped, cost, requiredCivs);
  }

  chooseAttack(
    attackers: CreatureInstance[],
    state: GameState,
    playerId: 0 | 1,
  ): { attackerInstanceId: number; target: AttackTarget } | null {
    // 攻撃判断はヒューリスティックに委譲
    // MCの1回ずつ評価では「シールドブレイク→相手に手札が増える」リスクを過大評価し
    // 攻撃を止めてしまうため、ヒューリスティックの攻撃戦略をそのまま使う
    return this.rolloutAI.chooseAttack(attackers, state, playerId);
  }

  chooseBlock(
    blockers: CreatureInstance[],
    attacker: CreatureInstance,
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    return this.rolloutAI.chooseBlock(blockers, attacker, state, playerId);
  }

  chooseShieldsToBreak(shieldCount: number, breakCount: number): number[] {
    return this.rolloutAI.chooseShieldsToBreak(shieldCount, breakCount);
  }

  chooseTargets(candidates: { instanceId: number; defId: string }[], count: number, message?: string): number[] {
    return this.rolloutAI.chooseTargets(candidates, count, message);
  }
}
