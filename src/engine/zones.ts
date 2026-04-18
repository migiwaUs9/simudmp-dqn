import { CardInstance, CreatureInstance, ManaCard, PlayerState } from '../types';
import { Zone } from '../types/enums';

/** ゾーンからカードを取得 */
export function getCardsInZone(player: PlayerState, zone: Zone): CardInstance[] {
  switch (zone) {
    case Zone.DECK: return player.deck;
    case Zone.HAND: return player.hand;
    case Zone.MANA_ZONE: return player.manaZone;
    case Zone.BATTLE_ZONE: return player.battleZone;
    case Zone.SHIELD_ZONE: return player.shieldZone;
    case Zone.GRAVEYARD: return player.graveyard;
  }
}

/** カードをゾーンから取り除く（instanceIdで検索） */
export function removeFromZone(player: PlayerState, zone: Zone, instanceId: number): CardInstance | undefined {
  const cards = getCardsInZone(player, zone);
  const index = cards.findIndex(c => c.instanceId === instanceId);
  if (index === -1) return undefined;
  return cards.splice(index, 1)[0];
}

/** 手札からバトルゾーンへ（クリーチャー召喚） */
export function handToBattleZone(player: PlayerState, instanceId: number): CreatureInstance | undefined {
  const card = removeFromZone(player, Zone.HAND, instanceId);
  if (!card) return undefined;
  const creature: CreatureInstance = {
    ...card,
    tapped: false,
    summoningSickness: true,
    addedPower: 0,
    temporaryKeywords: [],
  };
  player.battleZone.push(creature);
  return creature;
}

/** 手札からマナゾーンへ（マナチャージ） */
export function handToManaZone(player: PlayerState, instanceId: number): ManaCard | undefined {
  const card = removeFromZone(player, Zone.HAND, instanceId);
  if (!card) return undefined;
  const manaCard: ManaCard = {
    ...card,
    tapped: false,
  };
  player.manaZone.push(manaCard);
  return manaCard;
}

/** バトルゾーンから墓地へ */
export function battleZoneToGraveyard(player: PlayerState, instanceId: number): CardInstance | undefined {
  const card = removeFromZone(player, Zone.BATTLE_ZONE, instanceId);
  if (!card) return undefined;
  const baseCard: CardInstance = {
    definitionId: card.definitionId,
    instanceId: card.instanceId,
  };
  player.graveyard.push(baseCard);
  return baseCard;
}

/** デッキからドロー */
export function drawCard(player: PlayerState): CardInstance | undefined {
  const card = player.deck.shift();
  if (!card) return undefined;
  player.hand.push(card);
  return card;
}

/** デッキトップをマナゾーンへ */
export function deckToManaZone(player: PlayerState): ManaCard | undefined {
  const card = player.deck.shift();
  if (!card) return undefined;
  const manaCard: ManaCard = {
    ...card,
    tapped: false,
  };
  player.manaZone.push(manaCard);
  return manaCard;
}

/** シールドをブレイク（手札に加える） */
export function breakShield(player: PlayerState, index: number): CardInstance | undefined {
  if (index < 0 || index >= player.shieldZone.length) return undefined;
  const card = player.shieldZone.splice(index, 1)[0];
  player.hand.push(card);
  return card;
}
