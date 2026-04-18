import { GameState, PlayerState, CreatureInstance, Keyword } from '../types';
import { CardRegistry } from '../cards';
import { getEffectivePower, hasKeyword, getBreakCount } from '../engine/combat';

/** 盤面評価: プレイヤーの有利度をスコアで返す（正=有利、負=不利） */
export function evaluateBoard(state: GameState, playerId: 0 | 1): number {
  const player = state.players[playerId];
  const opponentId = (playerId === 0 ? 1 : 0) as 0 | 1;
  const opponent = state.players[opponentId];

  let score = 0;

  // シールド差（大きいほど安全）
  score += (player.shieldZone.length - opponent.shieldZone.length) * 500;

  // 手札差（リソース）
  score += (player.hand.length - opponent.hand.length) * 200;

  // マナ差
  score += (player.manaZone.length - opponent.manaZone.length) * 100;

  // バトルゾーンのクリーチャー評価
  score += evaluateCreatures(player) - evaluateCreatures(opponent);

  // リーサル脅威ボーナス: 自分の合計ブレイク数 >= 相手のシールド+1
  const totalBreaks = player.battleZone
    .filter(c => !c.tapped && !c.summoningSickness)
    .reduce((sum, c) => sum + getBreakCount(c), 0);
  if (totalBreaks >= opponent.shieldZone.length + 1) {
    score += 3000; // リーサル可能
  }

  // 相手のリーサル脅威ペナルティ
  const opponentBreaks = opponent.battleZone
    .filter(c => !c.tapped && !c.summoningSickness)
    .reduce((sum, c) => sum + getBreakCount(c), 0);
  if (opponentBreaks >= player.shieldZone.length + 1) {
    score -= 3000;
  }

  return score;
}

/** クリーチャー群のスコア */
function evaluateCreatures(player: PlayerState): number {
  let score = 0;
  for (const creature of player.battleZone) {
    score += evaluateSingleCreature(creature);
  }
  return score;
}

/** 個別クリーチャーのスコア */
function evaluateSingleCreature(creature: CreatureInstance): number {
  const def = CardRegistry.getById(creature.definitionId);
  if (!def) return 0;

  let score = 0;

  // 基本パワーによるスコア
  const power = getEffectivePower(creature);
  score += power / 5; // パワー1000 = 200点

  // キーワードボーナス
  if (hasKeyword(creature, Keyword.BLOCKER)) score += 300;
  if (hasKeyword(creature, Keyword.SPEED_ATTACKER)) score += 200;
  if (hasKeyword(creature, Keyword.DOUBLE_BREAKER)) score += 400;
  if (hasKeyword(creature, Keyword.TRIPLE_BREAKER)) score += 800;
  if (hasKeyword(creature, Keyword.SLAYER)) score += 300;
  if (hasKeyword(creature, Keyword.ATTACK_CANNOT_BE_BLOCKED)) score += 300;

  // タップ中はやや減点
  if (creature.tapped) score *= 0.7;

  // 召喚酔いは減点
  if (creature.summoningSickness) score *= 0.8;

  return score;
}
