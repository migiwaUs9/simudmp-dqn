import { CardDefinition, CreatureInstance, GameState, Keyword, PlayerState } from '../types';
import { CardRegistry } from '../cards';
import { battleZoneToGraveyard, breakShield } from './zones';
import { declareDirectAttackWin } from './win-condition';
import { GameLogger, cardName } from '../utils/logger';

/** クリーチャーの実効パワーを計算 */
export function getEffectivePower(creature: CreatureInstance): number {
  const def = CardRegistry.getById(creature.definitionId)!;
  let power = (def.power ?? 0) + creature.addedPower;

  // パワーアタッカー（攻撃時のみだが、ここでは基本パワーとして計算）
  const paKeyword = def.keywords?.find(k => k.keyword === Keyword.POWER_ATTACKER);
  if (paKeyword?.value) {
    // パワーアタッカーは攻撃時にのみ適用 - 呼び出し側で管理
  }

  return power;
}

/** クリーチャーがキーワードを持つかチェック */
export function hasKeyword(creature: CreatureInstance, keyword: Keyword): boolean {
  const def = CardRegistry.getById(creature.definitionId)!;
  const hasStatic = def.keywords?.some(k => k.keyword === keyword) ?? false;
  const hasTemp = creature.temporaryKeywords.includes(keyword);
  return hasStatic || hasTemp;
}

/** 攻撃可能なクリーチャーのリストを返す */
export function getAttackers(player: PlayerState, attackCount: number = 0): CreatureInstance[] {
  return player.battleZone.filter(c => {
    if (c.tapped) return false;
    if (c.summoningSickness && !hasKeyword(c, Keyword.SPEED_ATTACKER)) return false;
    if (hasKeyword(c, Keyword.CANNOT_ATTACK)) return false;
    if (hasKeyword(c, Keyword.CANNOT_ATTACK_UNLESS_OTHER_ATTACKS) && attackCount === 0) return false;
    return true;
  });
}

/** ブロック可能なクリーチャーのリストを返す */
export function getBlockers(player: PlayerState): CreatureInstance[] {
  return player.battleZone.filter(c =>
    !c.tapped && hasKeyword(c, Keyword.BLOCKER)
  );
}

/** シールドブレイク数を計算 */
export function getBreakCount(creature: CreatureInstance): number {
  if (hasKeyword(creature, Keyword.WORLD_BREAKER)) {
    // ワールドブレイカー: 全シールドブレイク（呼び出し側で処理）
    return 99;
  }
  if (hasKeyword(creature, Keyword.QUAD_BREAKER)) return 4;
  if (hasKeyword(creature, Keyword.TRIPLE_BREAKER)) return 3;
  if (hasKeyword(creature, Keyword.DOUBLE_BREAKER)) return 2;
  return 1;
}

/** 攻撃対象の種類 */
export type AttackTarget =
  | { type: 'player' }
  | { type: 'creature'; instanceId: number };

/**
 * シールドブレイクを実行
 * @returns ブレイクされたカード（ST判定に使う）
 */
export function executeShieldBreak(
  defender: PlayerState,
  breakCount: number,
  logger: GameLogger,
  chooseShield: (shields: number) => number[],
): { brokenCards: Array<{ definitionId: string; instanceId: number }> } {
  const actualBreaks = Math.min(breakCount, defender.shieldZone.length);
  const brokenCards: Array<{ definitionId: string; instanceId: number }> = [];

  if (actualBreaks === 0) return { brokenCards };

  // シールドを選択してブレイク
  const indices = chooseShield(defender.shieldZone.length);
  // インデックスを大きい順にソートして削除時のずれを防ぐ
  const sortedIndices = indices.slice(0, actualBreaks).sort((a, b) => b - a);

  for (const idx of sortedIndices) {
    const card = defender.shieldZone[idx];
    if (card) {
      brokenCards.push({ definitionId: card.definitionId, instanceId: card.instanceId });
      breakShield(defender, idx);
      logger.log(`    シールドブレイク: ${cardName(card.definitionId)}`);
    }
  }

  return { brokenCards };
}

/**
 * クリーチャー同士のバトル解決
 * @returns 破壊されたクリーチャーのinstanceId配列
 */
export function resolveBattle(
  attacker: CreatureInstance,
  defender: CreatureInstance,
  attackerOwner: PlayerState,
  defenderOwner: PlayerState,
  logger: GameLogger,
): { attackerDestroyed: boolean; defenderDestroyed: boolean } {
  const attackerDef = CardRegistry.getById(attacker.definitionId)!;
  const defenderDef = CardRegistry.getById(defender.definitionId)!;

  let attackerPower = getEffectivePower(attacker);
  let defenderPower = getEffectivePower(defender);

  // パワーアタッカー加算（攻撃側のみ）
  const paBuff = attackerDef.keywords?.find(k => k.keyword === Keyword.POWER_ATTACKER);
  if (paBuff?.value) {
    attackerPower += paBuff.value;
  }

  logger.log(`    バトル: ${attackerDef.name}(${attackerPower}) vs ${defenderDef.name}(${defenderPower})`);

  let attackerDestroyed = false;
  let defenderDestroyed = false;

  if (attackerPower > defenderPower) {
    defenderDestroyed = true;
  } else if (defenderPower > attackerPower) {
    attackerDestroyed = true;
  } else {
    // 同パワー: 両方破壊
    attackerDestroyed = true;
    defenderDestroyed = true;
  }

  // スレイヤー処理
  if (hasKeyword(attacker, Keyword.SLAYER) && !defenderDestroyed) {
    defenderDestroyed = true;
    logger.log(`    スレイヤー発動: ${defenderDef.name}を破壊`);
  }
  if (hasKeyword(defender, Keyword.SLAYER) && !attackerDestroyed) {
    attackerDestroyed = true;
    logger.log(`    スレイヤー発動: ${attackerDef.name}を破壊`);
  }

  if (defenderDestroyed) {
    battleZoneToGraveyard(defenderOwner, defender.instanceId);
    logger.log(`    → ${defenderDef.name} 破壊`);
  }
  if (attackerDestroyed) {
    battleZoneToGraveyard(attackerOwner, attacker.instanceId);
    logger.log(`    → ${attackerDef.name} 破壊`);
  }

  return { attackerDestroyed, defenderDestroyed };
}
