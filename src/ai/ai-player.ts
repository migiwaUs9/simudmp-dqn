import { CardDefinition, CreatureInstance, GameState, ManaCard, PlayerState, Civilization } from '../types';
import { AttackTarget } from '../engine/combat';

/** AI判断インターフェース */
export interface AIPlayer {
  /** マナチャージ: 手札からマナゾーンに置くカードを選択（nullならチャージしない） */
  chooseManaCharge(hand: CardDefinition[], handInstances: { id: number; defId: string }[], state: GameState, playerId: 0 | 1): number | null;

  /** メインフェーズ: プレイするカードを選択（nullならフェーズ終了） */
  chooseCardToPlay(playable: CardDefinition[], hand: { id: number; defId: string }[], state: GameState, playerId: 0 | 1): number | null;

  /** マナ支払い: どのマナをタップするか選択 */
  chooseManaToTap(untapped: ManaCard[], cost: number, requiredCivs: Civilization[]): number[];

  /** 攻撃: どのクリーチャーでどこを攻撃するか（nullなら攻撃終了） */
  chooseAttack(attackers: CreatureInstance[], state: GameState, playerId: 0 | 1): { attackerInstanceId: number; target: AttackTarget } | null;

  /** ブロック: どのブロッカーでブロックするか（nullならブロックしない） */
  chooseBlock(blockers: CreatureInstance[], attacker: CreatureInstance, state: GameState, playerId: 0 | 1): number | null;

  /** シールドブレイク: どのシールドをブレイクするか */
  chooseShieldsToBreak(shieldCount: number, breakCount: number): number[];

  /** エフェクト対象選択 */
  chooseTargets(candidates: { instanceId: number; defId: string }[], count: number, message?: string): number[];
}
