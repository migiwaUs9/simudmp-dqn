import { describe, it, expect } from 'vitest';
import { PlayerState, CardInstance } from '../../src/types';
import {
  drawCard,
  handToManaZone,
  handToBattleZone,
  battleZoneToGraveyard,
  breakShield,
  removeFromZone,
} from '../../src/engine/zones';
import { Zone } from '../../src/types/enums';

function createPlayerState(): PlayerState {
  return {
    deck: [
      { definitionId: 'card-a', instanceId: 1 },
      { definitionId: 'card-b', instanceId: 2 },
      { definitionId: 'card-c', instanceId: 3 },
    ],
    hand: [
      { definitionId: 'card-d', instanceId: 4 },
      { definitionId: 'card-e', instanceId: 5 },
    ],
    manaZone: [],
    battleZone: [],
    shieldZone: [
      { definitionId: 'card-f', instanceId: 6 },
      { definitionId: 'card-g', instanceId: 7 },
    ],
    graveyard: [],
  };
}

describe('Zone operations', () => {
  it('drawCard: デッキトップを手札に加える', () => {
    const player = createPlayerState();
    const drawn = drawCard(player);
    expect(drawn?.instanceId).toBe(1);
    expect(player.deck.length).toBe(2);
    expect(player.hand.length).toBe(3);
    expect(player.hand[2].instanceId).toBe(1);
  });

  it('drawCard: デッキが空ならundefined', () => {
    const player = createPlayerState();
    player.deck = [];
    const drawn = drawCard(player);
    expect(drawn).toBeUndefined();
  });

  it('handToManaZone: 手札からマナゾーンへ', () => {
    const player = createPlayerState();
    const mana = handToManaZone(player, 4);
    expect(mana?.definitionId).toBe('card-d');
    expect(mana?.tapped).toBe(false);
    expect(player.hand.length).toBe(1);
    expect(player.manaZone.length).toBe(1);
  });

  it('handToBattleZone: 手札からバトルゾーンへ', () => {
    const player = createPlayerState();
    const creature = handToBattleZone(player, 5);
    expect(creature?.definitionId).toBe('card-e');
    expect(creature?.tapped).toBe(false);
    expect(creature?.summoningSickness).toBe(true);
    expect(creature?.addedPower).toBe(0);
    expect(player.hand.length).toBe(1);
    expect(player.battleZone.length).toBe(1);
  });

  it('battleZoneToGraveyard: バトルゾーンから墓地へ', () => {
    const player = createPlayerState();
    handToBattleZone(player, 4);
    const destroyed = battleZoneToGraveyard(player, 4);
    expect(destroyed?.definitionId).toBe('card-d');
    expect(player.battleZone.length).toBe(0);
    expect(player.graveyard.length).toBe(1);
  });

  it('breakShield: シールドブレイクで手札に加わる', () => {
    const player = createPlayerState();
    const broken = breakShield(player, 0);
    expect(broken?.instanceId).toBe(6);
    expect(player.shieldZone.length).toBe(1);
    expect(player.hand.length).toBe(3);
  });

  it('removeFromZone: 存在しないinstanceIdならundefined', () => {
    const player = createPlayerState();
    const result = removeFromZone(player, Zone.HAND, 999);
    expect(result).toBeUndefined();
  });
});
