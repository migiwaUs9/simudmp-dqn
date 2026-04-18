import {
  GameState, CardDefinition, CardType, Keyword, Civilization, Zone,
  CreatureInstance, PlayerState,
} from '../types';
import { EffectAction, EffectDefinition, TargetSelector, ConditionCheck, TriggerTiming, CardFilter, EffectContext } from '../types/effects';
import { CardRegistry } from '../cards';
import { AIPlayer } from '../ai/ai-player';
import { GameLogger } from '../utils/logger';
import {
  drawCard, battleZoneToGraveyard, breakShield, deckToManaZone, removeFromZone,
} from './zones';
import { hasKeyword } from './combat';

/** エフェクト解決コンテキスト */
interface ResolveContext {
  state: GameState;
  sourcePlayerId: 0 | 1;
  sourceCardInstanceId: number;
  ai: AIPlayer;
  logger: GameLogger;
  triggerInfo?: EffectContext['triggerInfo'];
}

/** カードフィルターでマッチするか判定 */
function matchesFilter(defId: string, filter: CardFilter): boolean {
  const def = CardRegistry.getById(defId);
  if (!def) return false;

  if (filter.type && !filter.type.includes(def.type)) return false;
  if (filter.civilization && !filter.civilization.some(c => def.civilizations.includes(c))) return false;
  if (filter.maxCost !== undefined && def.cost > filter.maxCost) return false;
  if (filter.minCost !== undefined && def.cost < filter.minCost) return false;
  if (filter.maxPower !== undefined && (def.power ?? 0) > filter.maxPower) return false;
  if (filter.minPower !== undefined && (def.power ?? 0) < filter.minPower) return false;
  if (filter.race && def.races && !filter.race.some(r => def.races!.includes(r))) return false;
  if (filter.name) {
    if (typeof filter.name === 'string') {
      if (!def.name.includes(filter.name)) return false;
    } else {
      if (!filter.name.test(def.name)) return false;
    }
  }

  return true;
}

/** ターゲット候補を取得 */
function getTargetCandidates(
  selector: TargetSelector,
  ctx: ResolveContext,
): { instanceId: number; defId: string }[] {
  const results: { instanceId: number; defId: string }[] = [];
  const playerIds: (0 | 1)[] = [];

  if (selector.controller === 'self') playerIds.push(ctx.sourcePlayerId);
  else if (selector.controller === 'opponent') playerIds.push(ctx.sourcePlayerId === 0 ? 1 : 0);
  else { playerIds.push(0); playerIds.push(1); }

  for (const pid of playerIds) {
    const player = ctx.state.players[pid];
    let cards: Array<{ definitionId: string; instanceId: number }>;

    switch (selector.zone) {
      case Zone.BATTLE_ZONE: cards = player.battleZone; break;
      case Zone.HAND: cards = player.hand; break;
      case Zone.MANA_ZONE: cards = player.manaZone; break;
      case Zone.GRAVEYARD: cards = player.graveyard; break;
      case Zone.DECK: cards = player.deck; break;
      case Zone.SHIELD_ZONE: cards = player.shieldZone; break;
      default: cards = []; break;
    }

    for (const card of cards) {
      if (!selector.filter || matchesFilter(card.definitionId, selector.filter)) {
        results.push({ instanceId: card.instanceId, defId: card.definitionId });
      }
    }
  }

  return results;
}

/** ターゲットを選択 */
function selectTargets(
  selector: TargetSelector,
  ctx: ResolveContext,
): number[] {
  const candidates = getTargetCandidates(selector, ctx);
  if (candidates.length === 0) return [];

  if (selector.selection === 'all') {
    return candidates.map(c => c.instanceId);
  }
  if (selector.selection === 'random') {
    // ランダム1体（AIのchooseTargetsに委譲してもよいが、簡略化）
    return [candidates[Math.floor(Math.random() * candidates.length)].instanceId];
  }
  // ai_choice
  const count = selector.selection.count;
  return ctx.ai.chooseTargets(candidates, count);
}

/** 条件チェック */
function evaluateCondition(condition: ConditionCheck, ctx: ResolveContext): boolean {
  const pid = condition.controller === 'self' ? ctx.sourcePlayerId : (ctx.sourcePlayerId === 0 ? 1 : 0);
  const player = ctx.state.players[pid];

  let count: number;
  switch (condition.type) {
    case 'mana_count': count = player.manaZone.length; break;
    case 'creature_count': count = player.battleZone.length; break;
    case 'hand_count': count = player.hand.length; break;
    case 'shield_count': count = player.shieldZone.length; break;
    case 'graveyard_count': count = player.graveyard.length; break;
    case 'cards_underneath_count':
      count = player.battleZone.find(c => c.instanceId === ctx.sourceCardInstanceId)?.cardsUnderneath?.length ?? 0;
      break;
    case 'has_civilization_in_mana':
      if (!condition.civilization) return false;
      count = player.manaZone.filter(m => {
        const def = CardRegistry.getById(m.definitionId);
        return def?.civilizations.includes(condition.civilization!) ?? false;
      }).length;
      break;
    default: return false;
  }

  switch (condition.operator) {
    case '>=': return count >= condition.value;
    case '<=': return count <= condition.value;
    case '==': return count === condition.value;
    case '>': return count > condition.value;
    case '<': return count < condition.value;
    default: return false;
  }
}

/** 単一アクションを実行 */
function resolveAction(action: EffectAction, ctx: ResolveContext): void {
  switch (action.type) {
    case 'DRAW': {
      const player = ctx.state.players[ctx.sourcePlayerId];
      let drawnCount = 0;
      for (let i = 0; i < action.count; i++) {
        const drawn = drawCard(player);
        if (drawn) drawnCount++;
      }
      if (drawnCount > 0) {
        ctx.logger.log(`    → ${drawnCount}枚ドロー`);
      }
      break;
    }

    case 'DESTROY': {
      const targets = selectTargets(action.target, ctx);
      const count = action.count ?? targets.length;
      for (let i = 0; i < Math.min(count, targets.length); i++) {
        // バトルゾーンから破壊
        for (let p = 0; p < 2; p++) {
          const player = ctx.state.players[p as 0 | 1];
          const creature = player.battleZone.find(c => c.instanceId === targets[i]);
          if (creature) {
            const def = CardRegistry.getById(creature.definitionId);
            battleZoneToGraveyard(player, targets[i]);
            ctx.logger.log(`    → ${def?.name}を破壊`);
            break;
          }
        }
      }
      break;
    }

    case 'BOUNCE': {
      const targets = selectTargets(action.target, ctx);
      const count = action.count ?? targets.length;
      for (let i = 0; i < Math.min(count, targets.length); i++) {
        for (let p = 0; p < 2; p++) {
          const player = ctx.state.players[p as 0 | 1];
          const creature = player.battleZone.find(c => c.instanceId === targets[i]);
          if (creature) {
            const def = CardRegistry.getById(creature.definitionId);
            const removed = removeFromZone(player, Zone.BATTLE_ZONE, targets[i]);
            if (removed) {
              player.hand.push({ definitionId: removed.definitionId, instanceId: removed.instanceId });
              ctx.logger.log(`    → ${def?.name}を手札に戻す`);
            }
            break;
          }
        }
      }
      break;
    }

    case 'DISCARD': {
      const opponentId = ctx.sourcePlayerId === 0 ? 1 : 0;
      let targets = selectTargets(action.target, ctx);
      const opponent = ctx.state.players[opponentId];
      let count = action.count ?? targets.length;
      if (action.random && opponent.hand.length > 0) {
        // Randomly select indices
        targets = [];
        const indices = Array.from({ length: opponent.hand.length }, (_, k) => k);
        for (let i = indices.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [indices[i], indices[j]] = [indices[j], indices[i]];
        }
        for (let i = 0; i < Math.min(count, opponent.hand.length); i++) {
          targets.push(opponent.hand[indices[i]].instanceId);
        }
      }
      for (let i = 0; i < Math.min(count, targets.length); i++) {
        const card = opponent.hand.find(c => c.instanceId === targets[i]);
        if (card) {
          const idx = opponent.hand.indexOf(card);
          opponent.hand.splice(idx, 1);
          opponent.graveyard.push(card);
          const discardedDef = CardRegistry.getById(card.definitionId);
          ctx.logger.log(`    → 相手の${discardedDef?.name ?? card.definitionId}を捨てさせる`);
        }
      }
      break;
    }

    case 'POWER_BOOST': {
      const targets = selectTargets(action.target, ctx);
      for (const targetId of targets) {
        for (let p = 0; p < 2; p++) {
          const creature = ctx.state.players[p as 0 | 1].battleZone.find(c => c.instanceId === targetId);
          if (creature) {
            creature.addedPower += action.amount;
            const boostDef = CardRegistry.getById(creature.definitionId);
            ctx.logger.log(`    → ${boostDef?.name}にパワー+${action.amount}`);
            break;
          }
        }
      }
      break;
    }

    case 'POWER_MINUS': {
      const targets = selectTargets(action.target, ctx);
      for (const targetId of targets) {
        for (let p = 0; p < 2; p++) {
          const player = ctx.state.players[p as 0 | 1];
          const creature = player.battleZone.find(c => c.instanceId === targetId);
          if (creature) {
            creature.addedPower -= action.amount;
            const boostDef = CardRegistry.getById(creature.definitionId);
            ctx.logger.log(`    → ${boostDef?.name}のパワー${-action.amount}`);
            
            // パワー0以下なら破壊
            let effectivePower = (boostDef?.power ?? 0) + creature.addedPower;
            if (effectivePower <= 0) {
              battleZoneToGraveyard(player, targetId);
              ctx.logger.log(`    → パワー0以下により${boostDef?.name}を破壊`);
            }
            break;
          }
        }
      }
      break;
    }

    case 'TAP': {
      const targets = selectTargets(action.target, ctx);
      const tappedNames: string[] = [];
      for (const targetId of targets) {
        for (let p = 0; p < 2; p++) {
          const creature = ctx.state.players[p as 0 | 1].battleZone.find(c => c.instanceId === targetId);
          if (creature) {
            creature.tapped = true;
            const def = CardRegistry.getById(creature.definitionId);
            tappedNames.push(def?.name ?? creature.definitionId);
            break;
          }
        }
      }
      if (tappedNames.length > 0) {
        ctx.logger.log(`    → ${tappedNames.join(', ')}をタップ`);
      }
      break;
    }

    case 'UNTAP': {
      const targets = selectTargets(action.target, ctx);
      const untappedNames: string[] = [];
      for (const targetId of targets) {
        for (let p = 0; p < 2; p++) {
          const creature = ctx.state.players[p as 0 | 1].battleZone.find(c => c.instanceId === targetId);
          if (creature) {
            creature.tapped = false;
            const def = CardRegistry.getById(creature.definitionId);
            untappedNames.push(def?.name ?? creature.definitionId);
            break;
          }
        }
      }
      if (untappedNames.length > 0) {
        ctx.logger.log(`    → ${untappedNames.join(', ')}をアンタップ`);
      }
      break;
    }

    case 'MANA_BOOST': {
      const player = ctx.state.players[ctx.sourcePlayerId];
      for (let i = 0; i < action.count; i++) {
        deckToManaZone(player);
      }
      ctx.logger.log(`    → デッキからマナゾーンに${action.count}枚`);
      break;
    }

    case 'SHIELD_ADD': {
      const player = ctx.state.players[ctx.sourcePlayerId];
      for (let i = 0; i < action.count; i++) {
        const card = player.deck.shift();
        if (card) player.shieldZone.push(card);
      }
      ctx.logger.log(`    → シールド${action.count}枚追加`);
      break;
    }

    case 'GRANT_KEYWORD': {
      const targets = selectTargets(action.target, ctx);
      for (const targetId of targets) {
        for (let p = 0; p < 2; p++) {
          const creature = ctx.state.players[p as 0 | 1].battleZone.find(c => c.instanceId === targetId);
          if (creature) {
            if (action.duration === 'turn') {
              creature.temporaryKeywords.push(action.keyword);
            }
            // permanent keywords would need to be stored differently
            break;
          }
        }
      }
      break;
    }

    case 'SEARCH_DECK': {
      const player = ctx.state.players[ctx.sourcePlayerId];
      const candidates = player.deck
        .filter(c => matchesFilter(c.definitionId, action.filter))
        .map(c => ({ instanceId: c.instanceId, defId: c.definitionId }));

      const chosen = ctx.ai.chooseTargets(candidates, action.count);
      for (const instanceId of chosen) {
        const card = removeFromZone(player, Zone.DECK, instanceId);
        if (card) {
          switch (action.destination) {
            case 'hand':
              player.hand.push(card);
              break;
            case 'mana':
              player.manaZone.push({ ...card, tapped: false });
              break;
            case 'battleZone':
              player.battleZone.push({
                ...card,
                tapped: false,
                summoningSickness: true,
                addedPower: 0,
                temporaryKeywords: [],
              });
              break;
          }
        }
      }
      // デッキをシャッフル（簡易版: 順序そのまま）
      break;
    }

    case 'GRAVEYARD_TO_BATTLEZONE': {
      const targets = selectTargets(action.target, ctx);
      const player = ctx.state.players[ctx.sourcePlayerId];
      for (let i = 0; i < Math.min(action.count, targets.length); i++) {
        const tgt = targets[i];
        const card = player.graveyard.find(c => c.instanceId === tgt);
        if (card) {
          const idx = player.graveyard.indexOf(card);
          player.graveyard.splice(idx, 1);
          const def = CardRegistry.getById(card.definitionId);
          player.battleZone.push({
            ...card,
            tapped: false,
            summoningSickness: true,
            addedPower: 0,
            temporaryKeywords: [],
          });
          ctx.logger.log(`    → 墓地から${def?.name}をバトルゾーンに出した`);
          if (def) {
            resolveOnPlayEffects(def, card.instanceId, ctx.sourcePlayerId, ctx.state, ctx.ai, ctx.logger);
          }
        }
      }
      break;
    }

    case 'GRAVEYARD_TO_HAND': {
      const targets = selectTargets(action.target, ctx);
      const player = ctx.state.players[ctx.sourcePlayerId];
      for (let i = 0; i < Math.min(action.count, targets.length); i++) {
        const tgt = targets[i];
        const card = player.graveyard.find(c => c.instanceId === tgt);
        if (card) {
          const idx = player.graveyard.indexOf(card);
          player.graveyard.splice(idx, 1);
          player.hand.push(card);
          const def = CardRegistry.getById(card.definitionId);
          ctx.logger.log(`    → 墓地から${def?.name}を手札に追加`);
        }
      }
      break;
    }

    case 'MILL': {
      const player = ctx.state.players[ctx.sourcePlayerId];
      let amount = 0;
      for (let i = 0; i < action.count; i++) {
        const card = player.deck.shift();
        if (card) {
          player.graveyard.push(card);
          amount++;
        }
      }
      if (amount > 0) {
        ctx.logger.log(`    → 山札の上から${amount}枚を墓地に置いた`);
      }
      break;
    }

    case 'CONDITIONAL': {
      if (evaluateCondition(action.condition, ctx)) {
        for (const a of action.then) resolveAction(a, ctx);
      } else if (action.else) {
        for (const a of action.else) resolveAction(a, ctx);
      }
      break;
    }

    case 'SELF_DESTROY': {
      for (let p = 0; p < 2; p++) {
        const player = ctx.state.players[p as 0 | 1];
        if (player.battleZone.some(c => c.instanceId === ctx.sourceCardInstanceId)) {
          battleZoneToGraveyard(player, ctx.sourceCardInstanceId);
          break;
        }
      }
      break;
    }

    case 'CUSTOM': {
      action.resolve({
        gameState: ctx.state,
        sourceCardInstanceId: ctx.sourceCardInstanceId,
        sourcePlayerId: ctx.sourcePlayerId,
        triggerInfo: ctx.triggerInfo,
        logger: ctx.logger,
        chooseCards: (options) => {
          const pid = options.controller === 'self' ? ctx.sourcePlayerId
            : options.controller === 'opponent' ? (ctx.sourcePlayerId === 0 ? 1 : 0)
            : ctx.sourcePlayerId;
          const player = ctx.state.players[pid];
          let cards: Array<{ definitionId: string; instanceId: number }>;
          switch (options.zone) {
            case Zone.BATTLE_ZONE: cards = player.battleZone; break;
            case Zone.HAND: cards = player.hand; break;
            case Zone.MANA_ZONE: cards = player.manaZone; break;
            default: cards = [];
          }
          const filtered = cards.filter(c => !options.filter || matchesFilter(c.definitionId, options.filter));
          return ctx.ai.chooseTargets(
            filtered.map(c => ({ instanceId: c.instanceId, defId: c.definitionId })),
            options.count,
            options.message,
          );
        },
      });
      break;
    }
  }
}

/** エフェクト定義を解決 */
export function resolveEffect(
  effect: EffectDefinition,
  ctx: ResolveContext,
): void {
  // 条件チェック
  if (effect.condition && !evaluateCondition(effect.condition, ctx)) {
    return;
  }

  for (const action of effect.actions) {
    resolveAction(action, ctx);
  }
}

/** カードのcip（場に出た時）エフェクトを解決 */
export function resolveOnPlayEffects(
  cardDef: CardDefinition,
  instanceId: number,
  playerId: 0 | 1,
  state: GameState,
  ai: AIPlayer,
  logger: GameLogger,
): void {
  if (!cardDef.effects) return;

  const ctx: ResolveContext = {
    state,
    sourcePlayerId: playerId,
    sourceCardInstanceId: instanceId,
    ai,
    logger,
  };

  for (const effect of cardDef.effects) {
    if (effect.trigger === TriggerTiming.ON_PLAY) {
      resolveEffect(effect, ctx);
    }
  }
}

/** カードの攻撃時エフェクトを解決 */
export function resolveOnAttackEffects(
  cardDef: CardDefinition,
  instanceId: number,
  playerId: 0 | 1,
  state: GameState,
  ai: AIPlayer,
  logger: GameLogger,
): void {
  if (!cardDef.effects) return;

  const ctx: ResolveContext = {
    state,
    sourcePlayerId: playerId,
    sourceCardInstanceId: instanceId,
    ai,
    logger,
  };

  for (const effect of cardDef.effects) {
    if (effect.trigger === TriggerTiming.ON_ATTACK) {
      resolveEffect(effect, ctx);
    }
  }
}

/** シールドトリガー判定と発動 */
export function resolveShieldTrigger(
  brokenCard: { definitionId: string; instanceId: number },
  defenderId: 0 | 1,
  state: GameState,
  ai: AIPlayer,
  logger: GameLogger,
): boolean {
  const cardDef = CardRegistry.getById(brokenCard.definitionId);
  if (!cardDef) return false;

  const hasST = cardDef.shieldTrigger || cardDef.superShieldTrigger ||
    cardDef.keywords?.some(k => k.keyword === Keyword.SHIELD_TRIGGER);

  if (!hasST) return false;

  logger.log(`    ★ S・トリガー: ${cardDef.name}`);
  const defender = state.players[defenderId];

  // 手札にあるはず（breakShieldで手札に追加されている）
  if (cardDef.type === CardType.SPELL) {
    // 呪文: コスト踏み倒しで発動、その後墓地へ
    const card = defender.hand.find(c => c.instanceId === brokenCard.instanceId);
    if (card) {
      // エフェクト解決
      if (cardDef.effects) {
        const ctx: ResolveContext = {
          state,
          sourcePlayerId: defenderId,
          sourceCardInstanceId: brokenCard.instanceId,
          ai,
          logger,
        };
        for (const effect of cardDef.effects) {
          if (effect.trigger === TriggerTiming.ON_PLAY) {
            resolveEffect(effect, ctx);
          }
          if (effect.trigger === TriggerTiming.ON_SUPER_S_TRIGGER && defender.shieldZone.length === 0 && cardDef.superShieldTrigger) {
            resolveEffect(effect, ctx);
          }
        }
      }
      // 墓地へ
      const idx = defender.hand.indexOf(card);
      defender.hand.splice(idx, 1);
      defender.graveyard.push(card);
    }
  } else if (cardDef.type === CardType.CREATURE || cardDef.type === CardType.EVOLUTION_CREATURE) {
    // クリーチャー: コスト踏み倒しで場に出す
    const card = defender.hand.find(c => c.instanceId === brokenCard.instanceId);
    if (card) {
      const idx = defender.hand.indexOf(card);
      defender.hand.splice(idx, 1);
      const creature: CreatureInstance = {
        definitionId: card.definitionId,
        instanceId: card.instanceId,
        tapped: false,
        summoningSickness: true,
        addedPower: 0,
        temporaryKeywords: [],
      };
      defender.battleZone.push(creature);
      // cipエフェクト発動
      resolveOnPlayEffects(cardDef, brokenCard.instanceId, defenderId, state, ai, logger);
      if (cardDef.superShieldTrigger && defender.shieldZone.length === 0 && cardDef.effects) {
        const ctx: ResolveContext = {
          state,
          sourcePlayerId: defenderId,
          sourceCardInstanceId: brokenCard.instanceId,
          ai,
          logger,
        };
        for (const effect of cardDef.effects) {
          if (effect.trigger === TriggerTiming.ON_SUPER_S_TRIGGER) {
            resolveEffect(effect, ctx);
          }
        }
      }
    }
  }

  return true;
}

/** 他のカードがプレイされた時のエフェクトを解決 */
export function resolveOnOtherCreaturePlay(
  playedCardDef: CardDefinition,
  playedInstanceId: number,
  playerId: 0 | 1,
  state: GameState,
  ai: AIPlayer,
  logger: GameLogger,
): void {
  const ctx: ResolveContext = {
    state,
    sourcePlayerId: playerId,
    sourceCardInstanceId: -1,
    ai,
    logger,
  };

  for (let p = 0; p < 2; p++) {
    const playerState = state.players[p as 0 | 1];
    const checkZones = [playerState.hand, playerState.graveyard, playerState.battleZone];
    for (const zoneCards of checkZones) {
       for (const card of zoneCards) {
          const def = CardRegistry.getById(card.definitionId);
          if (def?.effects) {
             for (const effect of def.effects) {
                if (effect.trigger === TriggerTiming.ON_OTHER_CREATURE_PLAY) {
                   ctx.sourcePlayerId = p as 0 | 1;
                   ctx.sourceCardInstanceId = card.instanceId;
                   ctx.triggerInfo = { playedCard: { instanceId: playedInstanceId, defId: playedCardDef.id } };
                   resolveEffect(effect, ctx);
                }
             }
          }
       }
    }
  }
}

/** ターン終了時エフェクトを解決 */
export function resolveEndOfTurnEffects(
  state: GameState,
  playerId: 0 | 1,
  ai: AIPlayer,
  logger: GameLogger,
): void {
  const ctx: ResolveContext = {
    state,
    sourcePlayerId: playerId,
    sourceCardInstanceId: -1,
    ai,
    logger,
  };

  for (let pOffset = 0; pOffset < 2; pOffset++) {
     const p = ((playerId + pOffset) % 2) as 0 | 1;
     const playerState = state.players[p];
     const checkZones = [playerState.battleZone, playerState.hand, playerState.graveyard];
     for (const zoneCards of checkZones) {
        for (const card of zoneCards) {
           const def = CardRegistry.getById(card.definitionId);
           if (def?.effects) {
              for (const effect of def.effects) {
                 if (effect.trigger === TriggerTiming.END_OF_TURN) {
                    ctx.sourcePlayerId = p;
                    ctx.sourceCardInstanceId = card.instanceId;
                    resolveEffect(effect, ctx);
                 }
              }
           }
        }
     }
  }
}
