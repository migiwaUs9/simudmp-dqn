import { GameState, PlayerState } from '../types';
import { CardRegistry } from '../cards';
import { getCardIndex } from './env-actions';

/**
 * ゲーム状態をAIに入力するためのベクトル（[0, 1]の一次元配列）に変換する
 */
export function extractStateVector(state: GameState, phase: 'MANA_CHARGE' | 'MAIN'): number[] {
  const player = state.players[0]; // ソリティアは自プレイヤーのみ
  const vec: number[] = [];

  // 基本情報 (4次元)
  vec.push(Math.min(state.turn, 15) / 15.0);
  vec.push(Math.min(player.manaZone.length, 15) / 15.0);
  vec.push(Math.min(player.hand.length, 10) / 10.0);
  vec.push(player.deck.length / 40.0);

  // コンポジション（各カード種別枚数）の集計
  const handComp = new Array(12).fill(0);
  player.hand.forEach(c => {
    const idx = getCardIndex(c.definitionId);
    if (idx >= 0) handComp[idx]++;
  });
  handComp.forEach(c => vec.push(Math.min(c, 4) / 4.0)); // 12次元

  const bzComp = new Array(12).fill(0);
  player.battleZone.forEach(c => {
    const idx = getCardIndex(c.definitionId);
    if (idx >= 0) bzComp[idx]++;
  });
  bzComp.forEach(c => vec.push(Math.min(c, 7) / 7.0)); // 12次元

  const manaComp = new Array(12).fill(0);
  player.manaZone.forEach(c => {
    const idx = getCardIndex(c.definitionId);
    if (idx >= 0) manaComp[idx]++;
  });
  manaComp.forEach(c => vec.push(Math.min(c, 15) / 15.0)); // 12次元

  // BZ集計 (6次元)
  const bzTotal = player.battleZone.length;
  const p12kCount = player.battleZone.filter(c => (CardRegistry.getById(c.definitionId)?.power ?? 0) >= 12000).length;
  const gailCount = bzComp[getCardIndex('gail_vesper')] || 0;
  const emrakulCount = bzComp[getCardIndex('emrakul')] || 0;

  vec.push(bzTotal / 7.0);
  vec.push(p12kCount / 7.0);
  vec.push(gailCount / 4.0);
  vec.push(emrakulCount / 3.0);
  vec.push(state.isExtraTurn ? 1.0 : 0.0);
  vec.push(state.extraTurnPending ? 1.0 : 0.0);

  // 単独フラグ等 (5次元)
  const d2Active = bzComp[getCardIndex('memento_shrine')] > 0 ? 1.0 : 0.0;
  vec.push(d2Active);

  vec.push(phase === 'MANA_CHARGE' ? 1.0 : 0.0);
  vec.push(phase === 'MAIN' ? 1.0 : 0.0);

  const availableMana = player.manaZone.filter(m => !m.tapped).length;
  vec.push(Math.min(availableMana, 15) / 15.0);

  vec.push(player.graveyard.length / 40.0);

  // 全 51 次元
  return vec;
}
