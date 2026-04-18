import { CardDefinition, CreatureInstance, GameState, ManaCard, Civilization } from '../types';
import { AIPlayer } from './ai-player';
import { AttackTarget } from '../engine/combat';
import { CardRegistry } from '../cards';
import { SeededRandom } from '../utils/random';
import { canPayMana } from '../engine/mana';

/**
 * ランダムAI: テスト・デバッグ用の最小限のAI
 * ランダムに判断するが、合法な手のみを選択する
 */
export class RandomAI implements AIPlayer {
  private rng: SeededRandom;

  constructor(rng: SeededRandom) {
    this.rng = rng;
  }

  chooseManaCharge(
    hand: CardDefinition[],
    handInstances: { id: number; defId: string }[],
    _state: GameState,
    _playerId: 0 | 1,
  ): number | null {
    if (handInstances.length === 0) return null;
    // 80%の確率でチャージ
    if (this.rng.next() < 0.8) {
      const idx = this.rng.nextInt(0, handInstances.length);
      return handInstances[idx].id;
    }
    return null;
  }

  chooseCardToPlay(
    playable: CardDefinition[],
    hand: { id: number; defId: string }[],
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (playable.length === 0) return null;
    // 70%の確率でプレイ
    if (this.rng.next() < 0.7) {
      const card = playable[this.rng.nextInt(0, playable.length)];
      const instance = hand.find(h => h.defId === card.id);
      return instance?.id ?? null;
    }
    return null;
  }

  chooseManaToTap(untapped: ManaCard[], cost: number, requiredCivs: Civilization[]): number[] {
    // 文明要件を満たすカードを優先的に選択
    const selected: number[] = [];
    const remaining = [...untapped];

    // まず各必要文明から1枚ずつ選ぶ
    for (const civ of requiredCivs) {
      const idx = remaining.findIndex(m => {
        const def = CardRegistry.getById(m.definitionId);
        return def?.civilizations.includes(civ) ?? false;
      });
      if (idx >= 0 && !selected.includes(remaining[idx].instanceId)) {
        selected.push(remaining[idx].instanceId);
        remaining.splice(idx, 1);
      }
    }

    // 残りをランダムに補充
    while (selected.length < cost && remaining.length > 0) {
      const idx = this.rng.nextInt(0, remaining.length);
      selected.push(remaining[idx].instanceId);
      remaining.splice(idx, 1);
    }

    return selected;
  }

  chooseAttack(
    attackers: CreatureInstance[],
    state: GameState,
    playerId: 0 | 1,
  ): { attackerInstanceId: number; target: AttackTarget } | null {
    if (attackers.length === 0) return null;
    // 60%の確率で攻撃
    if (this.rng.next() < 0.6) {
      const attacker = attackers[this.rng.nextInt(0, attackers.length)];
      return {
        attackerInstanceId: attacker.instanceId,
        target: { type: 'player' },
      };
    }
    return null;
  }

  chooseBlock(
    blockers: CreatureInstance[],
    _attacker: CreatureInstance,
    _state: GameState,
    _playerId: 0 | 1,
  ): number | null {
    if (blockers.length === 0) return null;
    // 40%の確率でブロック
    if (this.rng.next() < 0.4) {
      return blockers[this.rng.nextInt(0, blockers.length)].instanceId;
    }
    return null;
  }

  chooseShieldsToBreak(shieldCount: number, breakCount: number): number[] {
    const indices = Array.from({ length: shieldCount }, (_, i) => i);
    return this.rng.shuffle(indices).slice(0, Math.min(breakCount, shieldCount));
  }

  chooseTargets(candidates: { instanceId: number; defId: string }[], count: number): number[] {
    const shuffled = this.rng.shuffle(candidates);
    return shuffled.slice(0, Math.min(count, candidates.length)).map(c => c.instanceId);
  }
}
