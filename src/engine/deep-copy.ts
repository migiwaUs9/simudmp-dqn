import { GameState, PlayerState } from '../types/game-state';
import { CardInstance, CreatureInstance, ManaCard } from '../types/card';

/** CardInstanceのコピー */
function copyCardInstance(c: CardInstance): CardInstance {
  return { definitionId: c.definitionId, instanceId: c.instanceId };
}

/** CreatureInstanceのコピー */
function copyCreatureInstance(c: CreatureInstance): CreatureInstance {
  return {
    definitionId: c.definitionId,
    instanceId: c.instanceId,
    tapped: c.tapped,
    summoningSickness: c.summoningSickness,
    addedPower: c.addedPower,
    temporaryKeywords: [...c.temporaryKeywords],
    evolutionSource: c.evolutionSource?.map(copyCardInstance),
    cardsUnderneath: c.cardsUnderneath?.map(copyCardInstance),
  };
}

/** ManaCardのコピー */
function copyManaCard(m: ManaCard): ManaCard {
  return { definitionId: m.definitionId, instanceId: m.instanceId, tapped: m.tapped };
}

/** PlayerStateのコピー */
function copyPlayerState(p: PlayerState): PlayerState {
  return {
    deck: p.deck.map(copyCardInstance),
    hand: p.hand.map(copyCardInstance),
    manaZone: p.manaZone.map(copyManaCard),
    battleZone: p.battleZone.map(copyCreatureInstance),
    shieldZone: p.shieldZone.map(copyCardInstance),
    graveyard: p.graveyard.map(copyCardInstance),
  };
}

/** GameStateのディープコピー */
export function deepCopyGameState(state: GameState): GameState {
  return {
    turn: state.turn,
    activePlayerId: state.activePlayerId,
    phase: state.phase,
    players: [copyPlayerState(state.players[0]), copyPlayerState(state.players[1])],
    winner: state.winner,
    winReason: state.winReason,
    isFirstTurn: state.isFirstTurn,
    nextInstanceId: state.nextInstanceId,
    turnData: state.turnData ? { ...state.turnData } : undefined,
  };
}
