import { CardType, Civilization, Keyword, Race } from './enums';
import { EffectDefinition } from './effects';

/** キーワードエントリ（パラメータ付き） */
export interface KeywordEntry {
  keyword: Keyword;
  value?: number; // e.g. パワーアタッカー+2000, ニンジャ・ストライク5
}

/** カード定義（マスターデータ） */
export interface CardDefinition {
  id: string;
  name: string;
  nameEn?: string;
  type: CardType;
  civilizations: Civilization[];
  cost: number;
  power?: number;
  races?: Race[];
  keywords?: KeywordEntry[];
  effects?: EffectDefinition[];
  shieldTrigger?: boolean;
  superShieldTrigger?: boolean;
  /** 進化条件（進化クリーチャー用） */
  evolutionFrom?: (races: Race[], civilizations: Civilization[]) => boolean;
  /**
   * ツインパクト: 呪文側の定義
   * typeがCREATUREの場合、これが定義されていると呪文側でもプレイ可能
   */
  twinpactSpell?: {
    cost: number;
    effects?: EffectDefinition[];
  };
  /**
   * 無色フラグ: trueの場合、文明要件チェックをスキップ
   * (Civilization.ZEROを持つカード向け)
   */
  colorless?: boolean;
}

/** ゲーム中のカードインスタンス */
export interface CardInstance {
  definitionId: string;
  instanceId: number;
}

/** バトルゾーンのクリーチャーインスタンス */
export interface CreatureInstance extends CardInstance {
  tapped: boolean;
  summoningSickness: boolean;
  addedPower: number;
  temporaryKeywords: Keyword[];
  /** 進化元カード（進化クリーチャー用） */
  evolutionSource?: CardInstance[];
  /** 下に敷かれているカード（無月の門など） */
  cardsUnderneath?: CardInstance[];
}

/** マナゾーンのカードインスタンス */
export interface ManaCard extends CardInstance {
  tapped: boolean;
}
