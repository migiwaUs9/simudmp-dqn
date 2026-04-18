import { CardType, Civilization, Keyword, Race, Zone } from './enums';

/** エフェクト発動タイミング */
export enum TriggerTiming {
  ON_PLAY = 'on_play',
  ON_ATTACK = 'on_attack',
  ON_BLOCK = 'on_block',
  ON_DESTROYED = 'on_destroyed',
  ON_LEAVE_BATTLE_ZONE = 'on_leave_battle_zone',
  ON_WIN_BATTLE = 'on_win_battle',
  WHILE_IN_BATTLE_ZONE = 'while_in_battle_zone',
  START_OF_TURN = 'start_of_turn',
  END_OF_TURN = 'end_of_turn',
  ON_SHIELD_TRIGGER = 'on_shield_trigger',
  ON_SUPER_S_TRIGGER = 'on_super_s_trigger',
  ON_OTHER_CREATURE_PLAY = 'on_other_creature_play',
}

/** カードフィルター */
export interface CardFilter {
  type?: CardType[];
  civilization?: Civilization[];
  maxCost?: number;
  minCost?: number;
  maxPower?: number;
  minPower?: number;
  race?: Race[];
  hasKeyword?: Keyword[];
  name?: string | RegExp;
}

/** ターゲット選択方法 */
export type TargetSelection =
  | 'all'
  | 'random'
  | { type: 'ai_choice'; count: number };

/** ターゲットセレクター */
export interface TargetSelector {
  zone: Zone;
  controller: 'self' | 'opponent' | 'any';
  filter?: CardFilter;
  selection: TargetSelection;
}

/** 条件チェック */
export interface ConditionCheck {
  type: 'mana_count' | 'creature_count' | 'hand_count' | 'shield_count' | 'graveyard_count' | 'has_civilization_in_mana' | 'cards_underneath_count';
  controller: 'self' | 'opponent';
  operator: '>=' | '<=' | '==' | '>' | '<';
  value: number;
  civilization?: Civilization;
}

/** エフェクトコンテキスト（CUSTOMハンドラー用） */
export interface EffectContext {
  gameState: unknown; // GameStateへの参照（循環参照回避のためunknown）
  sourceCardInstanceId: number;
  sourcePlayerId: 0 | 1;
  triggerInfo?: {
    attackTarget?: { type: 'player' | 'creature'; instanceId?: number };
    destroyedBy?: number;
    playedCard?: { instanceId: number; defId: string };
  };
  logger: { log: (msg: string) => void };
  chooseCards: (options: {
    zone: Zone;
    controller: 'self' | 'opponent' | 'any';
    filter?: CardFilter;
    count: number;
    message?: string;
  }) => number[]; // returns instanceIds
}

/** エフェクトアクション */
export type EffectAction =
  | { type: 'DRAW'; count: number }
  | { type: 'DESTROY'; target: TargetSelector; count?: number }
  | { type: 'BOUNCE'; target: TargetSelector; count?: number }
  | { type: 'BOUNCE_TO_HAND'; target: TargetSelector; count?: number }
  | { type: 'DISCARD'; target: TargetSelector; count?: number; random?: boolean }
  | { type: 'POWER_BOOST'; target: TargetSelector; amount: number; duration: 'turn' | 'permanent' }
  | { type: 'POWER_MINUS'; target: TargetSelector; amount: number; duration: 'turn' | 'permanent' }
  | { type: 'TAP'; target: TargetSelector }
  | { type: 'UNTAP'; target: TargetSelector }
  | { type: 'MANA_BOOST'; count: number }
  | { type: 'SHIELD_ADD'; count: number }
  | { type: 'GRANT_KEYWORD'; keyword: Keyword; target: TargetSelector; duration: 'turn' | 'permanent' }
  | { type: 'SEARCH_DECK'; filter: CardFilter; count: number; destination: 'hand' | 'mana' | 'battleZone' }
  | { type: 'GRAVEYARD_TO_BATTLEZONE'; target: TargetSelector; count: number }
  | { type: 'GRAVEYARD_TO_HAND'; target: TargetSelector; count: number }
  | { type: 'MILL'; count: number }
  | { type: 'CONDITIONAL'; condition: ConditionCheck; then: EffectAction[]; else?: EffectAction[] }
  | { type: 'CHOOSE'; options: EffectAction[][]; count: number }
  | { type: 'FOR_EACH'; source: TargetSelector; effect: EffectAction[] }
  | { type: 'SELF_DESTROY' }
  | { type: 'CUSTOM'; resolve: (ctx: EffectContext) => void };

/** エフェクト定義 */
export interface EffectDefinition {
  trigger: TriggerTiming;
  condition?: ConditionCheck;
  actions: EffectAction[];
  optional?: boolean;
}
