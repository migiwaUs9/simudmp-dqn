import { GamePhase, WinReason } from './enums';
import { CardInstance, CreatureInstance, ManaCard } from './card';

/** プレイヤー状態 */
export interface PlayerState {
  deck: CardInstance[];
  hand: CardInstance[];
  manaZone: ManaCard[];
  battleZone: CreatureInstance[];
  shieldZone: CardInstance[];
  graveyard: CardInstance[];
}

/** ゲーム全体の状態 */
export interface GameState {
  turn: number;
  activePlayerId: 0 | 1;
  phase: GamePhase;
  players: [PlayerState, PlayerState];
  winner: 0 | 1 | null;
  winReason: WinReason | null;
  /** 最初のターンかどうか（先攻1ターン目はドローなし） */
  isFirstTurn: boolean;
  /** インスタンスID採番カウンター */
  nextInstanceId: number;
  /** ターン内の一時データ（特定種族の召喚回数など） */
  turnData?: Record<string, any>;
  /** エムラクールの追加ターン予約（召喚時にtrue, 追加ターン中は不発） */
  extraTurnPending?: boolean;
  /** 現在が追加ターンかどうか */
  isExtraTurn?: boolean;
}

/** ゲーム設定 */
export interface GameConfig {
  /** 乱数シード */
  seed: number;
  /** 詳細ログ出力 */
  verbose: boolean;
  /** 強制先攻オプション */
  fixedFirstPlayer?: 0 | 1;
}

/** ゲーム結果 */
export interface GameResult {
  winner: 0 | 1;
  winReason: WinReason;
  turns: number;
  firstPlayerId: 0 | 1;
}

/** デッキ定義（カードID→枚数） */
export interface DeckList {
  name: string;
  cards: Map<string, number>;
}
