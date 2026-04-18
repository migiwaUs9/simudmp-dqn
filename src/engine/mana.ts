import { CardDefinition, ManaCard, PlayerState, Civilization, GameState, Race, Keyword, CardType } from '../types';
import { CardRegistry } from '../cards';
import { hasKeyword } from './combat';

/** BZにいるP12000以上のクリーチャー数を取得 */
function countP12kInBZ(player: PlayerState): number {
  return player.battleZone.filter(c => {
    const d = CardRegistry.getById(c.definitionId);
    return (d?.power ?? 0) >= 12000;
  }).length;
}

/** カードの修正コストを計算 */
export function getModifiedCost(player: PlayerState, card: CardDefinition, state?: GameState): number {
  let cost = card.cost;
  
  // 一番隊チュチュリス (Beat Jockey cost -1)
  if (card.races?.includes(Race.BEAT_JOCKEY)) {
    const chuchurisCount = player.battleZone.filter(c => CardRegistry.getById(c.definitionId)?.name.includes('チュチュリス')).length;
    cost -= chuchurisCount;
  }
  
  // 堕魔 ヴォガイガ (Magic Tool cost -1)
  if (card.races?.includes(Race.MAGIC_TOOL)) {
    const vogaigaCount = player.battleZone.filter(c => CardRegistry.getById(c.definitionId)?.name.includes('ヴォガイガ')).length;
    cost -= vogaigaCount;
  }
  
  // マスターB・A・D / B・A・D 2："罰怒"ブランド
  if (card.name === '"罰怒"ブランド' && state) {
    const pId = state.players[0] === player ? 0 : 1;
    const fireSummons = state.turnData?.[`fireSummons_${pId}`] ?? 0;
    if (fireSummons > 0) {
      cost -= (fireSummons * 2) + 2;
    }
  }

  // NEO進化: フェリックス・ミザリィ
  if (card.name === 'フェリックス・ミザリィ') {
     const hasDark = player.battleZone.some(c => CardRegistry.getById(c.definitionId)?.civilizations.includes(Civilization.DARKNESS));
     if (hasDark) cost -= 2;
  }

  // マスターG・G・G："轟轟轟"ブランド
  if (card.name === '"轟轟轟"ブランド') {
    if (player.hand.length === 1 && player.hand[0].definitionId === card.id) {
       return 0; 
    }
  }

  // ===== W・シンパシー: P12000以上 =====
  // ゲイル・ヴェスパー自身のWシンパシー
  if (card.id === 'gail_vesper') {
    const p12k = countP12kInBZ(player);
    cost -= p12k * 2;
  }

  // ゲイル・ヴェスパーがBZにいる場合、手札の全クリーチャー/D2フィールドにWシンパシー付与
  const gailCount = player.battleZone.filter(c => c.definitionId === 'gail_vesper').length;
  if (gailCount > 0) {
    const isCreatureOrField =
      card.type === CardType.CREATURE ||
      card.type === CardType.EVOLUTION_CREATURE ||
      card.type === CardType.D2_FIELD;
    if (isCreatureOrField && card.id !== 'gail_vesper') {
      const p12k = countP12kInBZ(player);
      // ゲイルが複数体いれば倍率も重複
      cost -= p12k * 2 * gailCount;
    }
  }

  // 最小コスト制限
  if (card.name === '"罰怒"ブランド') {
    return Math.max(1, cost);
  } else if (card.races?.includes(Race.BEAT_JOCKEY) || card.races?.includes(Race.MAGIC_TOOL)) {
     return Math.max(1, cost);
  }

  return Math.max(0, cost);
}

/** マナ支払い可能かチェック */
export function canPayMana(player: PlayerState, card: CardDefinition, state?: GameState): boolean {
  const cost = getModifiedCost(player, card, state);
  const untappedMana = player.manaZone.filter(m => !m.tapped);
  if (untappedMana.length < cost) return false;

  if (cost === 0 && card.name === '"轟轟轟"ブランド') return true;

  // 無色カード（エムラクール）は文明チェックなし
  if (card.colorless || card.civilizations.includes(Civilization.ZERO) || card.civilizations.length === 0) {
    return true;
  }

  // 文明チェック: カードの各文明について、マナゾーンにその文明のカードが1枚以上必要
  for (const civ of card.civilizations) {
    if (civ === Civilization.ZERO) continue; // ZEROは文明要件なし
    const hasCiv = untappedMana.some(m => {
      const def = CardRegistry.getById(m.definitionId);
      return def?.civilizations.includes(civ) ?? false;
    });
    if (!hasCiv) return false;
  }

  return true;
}

/** ツインパクト呪文側のマナ支払い可能かチェック */
export function canPayTwinpactSpell(player: PlayerState, card: CardDefinition, state?: GameState): boolean {
  if (!card.twinpactSpell) return false;
  const cost = card.twinpactSpell.cost;
  const untappedMana = player.manaZone.filter(m => !m.tapped);
  if (untappedMana.length < cost) return false;

  // 自然文明のツインパクト呪文は自然マナが必要
  for (const civ of card.civilizations) {
    if (civ === Civilization.ZERO) continue;
    const hasCiv = untappedMana.some(m => {
      const def = CardRegistry.getById(m.definitionId);
      return def?.civilizations.includes(civ) ?? false;
    });
    if (!hasCiv) return false;
  }
  return true;
}

/** マナを支払う（タップするカードを選択） */
export function payMana(
  player: PlayerState,
  card: CardDefinition,
  chooseMana: (untapped: ManaCard[], cost: number, requiredCivs: Civilization[]) => number[],
  state?: GameState
): boolean {
  if (!canPayMana(player, card, state)) return false;

  const cost = getModifiedCost(player, card, state);
  if (cost === 0 && card.name === '"轟轟轟"ブランド') return true;
  if (cost === 0) return true; // コスト0は支払い不要

  const untapped = player.manaZone.filter(m => !m.tapped);
  // 無色はどのマナでも支払い可（requireCivs空）
  const requiredCivs = (card.colorless || card.civilizations.includes(Civilization.ZERO))
    ? []
    : card.civilizations.filter(c => c !== Civilization.ZERO);
  const toTap = chooseMana(untapped, cost, requiredCivs);

  if (toTap.length !== cost) return false;

  // 文明要件の検証（無色は不要）
  if (!card.colorless && !card.civilizations.includes(Civilization.ZERO)) {
    for (const civ of requiredCivs) {
      const covers = toTap.some(id => {
        const mana = player.manaZone.find(m => m.instanceId === id);
        if (!mana) return false;
        const def = CardRegistry.getById(mana.definitionId);
        return def?.civilizations.includes(civ) ?? false;
      });
      if (!covers) return false;
    }
  }

  // タップ実行
  for (const instanceId of toTap) {
    const mana = player.manaZone.find(m => m.instanceId === instanceId);
    if (mana) mana.tapped = true;
  }

  return true;
}

/** ツインパクト呪文側のマナを支払う */
export function payTwinpactSpellMana(
  player: PlayerState,
  card: CardDefinition,
  chooseMana: (untapped: ManaCard[], cost: number, requiredCivs: Civilization[]) => number[],
): boolean {
  if (!card.twinpactSpell) return false;
  const cost = card.twinpactSpell.cost;
  if (cost === 0) return true;

  const untapped = player.manaZone.filter(m => !m.tapped);
  const requiredCivs = card.civilizations.filter(c => c !== Civilization.ZERO);
  const toTap = chooseMana(untapped, cost, requiredCivs);

  if (toTap.length !== cost) return false;

  for (const instanceId of toTap) {
    const mana = player.manaZone.find(m => m.instanceId === instanceId);
    if (mana) mana.tapped = true;
  }
  return true;
}

/** アンタップフェーズ: マナゾーンとバトルゾーンの全カードをアンタップ */
export function untapAll(player: PlayerState): void {
  for (const mana of player.manaZone) {
    mana.tapped = false;
  }
  for (const creature of player.battleZone) {
    if (hasKeyword(creature, Keyword.CANNOT_UNTAP_START_OF_TURN)) continue;
    creature.tapped = false;
  }
}

/** プレイ可能なカードのリストを返す（クリーチャー面） */
export function getPlayableCards(player: PlayerState, state?: GameState): CardDefinition[] {
  const playable: CardDefinition[] = [];
  const seen = new Set<string>();
  for (const cardInst of player.hand) {
    if (seen.has(cardInst.definitionId)) continue;
    seen.add(cardInst.definitionId);
    const def = CardRegistry.getById(cardInst.definitionId);
    if (def && canPayMana(player, def, state)) {
      playable.push(def);
    }
  }
  return playable;
}

/** プレイ可能なツインパクト呪文側のリストを返す */
export function getPlayableTwinpactSpells(player: PlayerState, state?: GameState): CardDefinition[] {
  const playable: CardDefinition[] = [];
  const seen = new Set<string>();
  for (const cardInst of player.hand) {
    const key = cardInst.definitionId + '_spell';
    if (seen.has(key)) continue;
    seen.add(key);
    const def = CardRegistry.getById(cardInst.definitionId);
    if (def?.twinpactSpell && canPayTwinpactSpell(player, def, state)) {
      playable.push(def);
    }
  }
  return playable;
}
