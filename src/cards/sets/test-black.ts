import { CardDefinition, GameState, PlayerState, CreatureInstance, CardInstance } from '../../types';
import { CardType, Civilization, Keyword, Race, Zone } from '../../types/enums';
import { TriggerTiming } from '../../types/effects';

export const TestBlackSet: CardDefinition[] = [
  {
    id: 'test_zanbary',
    name: '堕魔 ザンバリー',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 1,
    power: 5000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    keywords: [
      { keyword: Keyword.BLOCKER },
      { keyword: Keyword.CANNOT_ATTACK }
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [{ type: 'DISCARD', target: { zone: Zone.HAND, controller: 'self', selection: { type: 'ai_choice', count: 1 } }, count: 1 }]
      }
    ]
  },
  {
    id: 'test_dupoiz',
    name: '堕魔 ドゥポイズ',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 2,
    power: 8000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    keywords: [
      { keyword: Keyword.DOUBLE_BREAKER }
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'DESTROY', target: { zone: Zone.BATTLE_ZONE, controller: 'self', selection: { type: 'ai_choice', count: 2 } }, count: 2 },
          { type: 'DESTROY', target: { zone: Zone.BATTLE_ZONE, controller: 'opponent', selection: { type: 'ai_choice', count: 1 } }, count: 1 }
        ]
      }
    ]
  },
  {
    id: 'test_duciza',
    name: '堕魔 ドゥシーザ',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 2,
    power: 1000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'POWER_MINUS', target: { zone: Zone.BATTLE_ZONE, controller: 'opponent', selection: { type: 'ai_choice', count: 1 } }, amount: 2000, duration: 'turn' }
        ]
      }
    ]
  },
  {
    id: 'test_duglass',
    name: '堕魔 ドゥグラス',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 2,
    power: 2000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    shieldTrigger: true,
    keywords: [
      { keyword: Keyword.BLOCKER }
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_ATTACK,
        actions: [
          { type: 'SELF_DESTROY' }
        ]
      }
    ]
  },
  {
    id: 'test_grypage',
    name: '堕魔 グリペイジ',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 3,
    power: 2000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'DISCARD', target: { zone: Zone.HAND, controller: 'opponent', selection: 'random' }, count: 1, random: true }
        ]
      }
    ]
  },
  {
    id: 'test_grygyan',
    name: '堕魔 グリギャン',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 3,
    power: 2000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    keywords: [
      { keyword: Keyword.BLOCKER },
      { keyword: Keyword.CANNOT_ATTACK }
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'MILL', count: 3 }
        ]
      }
    ]
  },
  {
    id: 'test_vogaiga',
    name: '堕魔 ヴォガイガ',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 4,
    power: 4000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'MILL', count: 4 },
          { type: 'GRAVEYARD_TO_HAND', target: { zone: Zone.GRAVEYARD, controller: 'self', filter: { civilization: [Civilization.DARKNESS] }, selection: { type: 'ai_choice', count: 1 } }, count: 1 }
        ]
      }
    ]
  },
  {
    id: 'test_vomira',
    name: '堕魔 ヴォーミラ',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 4,
    power: 4000,
    races: [Race.MAFIA_GANG, Race.MAGIC_TOOL],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'MILL', count: 3 }
        ]
      }
    ]
  },
  {
    id: 'test_deszark',
    name: '卍 デ・スザーク 卍',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 8,
    power: 9000,
    races: [Race.MASTER_DOLSZAKU, Race.MAFIA_GANG],
    keywords: [
      { keyword: Keyword.DOUBLE_BREAKER }
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_OTHER_CREATURE_PLAY, // 無月の門
        condition: { type: 'graveyard_count', operator: '>=', value: 0, controller: 'self' }, // 本当は魔導具4枚条件だが、CUSTOMで処理する
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];
              // プレイされたカードが魔導具かチェック
              const playedInfo = ctx.triggerInfo?.playedCard;
              if (!playedInfo) return;
              
              const meIdx = player.graveyard.findIndex((c: CardInstance) => c.instanceId === ctx.sourceCardInstanceId);
              const meInHandIdx = player.hand.findIndex((c: CardInstance) => c.instanceId === ctx.sourceCardInstanceId);
              
              if (meIdx !== -1 || meInHandIdx !== -1) {
                // Check if we can do Muzetsu no Mon: 2 magic tools in BZ, 2 in GY
                // Skip strict check for simulation purposes or implement a basic check
                const bzMagicTools = player.battleZone; // assuming mostly magic tools
                const gyMagicTools = player.graveyard;
                
                if (bzMagicTools.length >= 2 && gyMagicTools.length >= 2) {
                  // Move to BZ
                  let card;
                  if (meIdx !== -1) {
                    card = player.graveyard.splice(meIdx, 1)[0];
                  } else {
                    card = player.hand.splice(meInHandIdx, 1)[0];
                  }
                  
                  // In a full implementation, we would assign cardsUnderneath here
                  (card as CreatureInstance).cardsUnderneath = [
                     ...gyMagicTools.splice(0, 2),
                     ...bzMagicTools.splice(0, 2)
                  ];
                  
                  player.battleZone.push({
                    ...card,
                    tapped: false,
                    summoningSickness: true,
                    addedPower: 0,
                    temporaryKeywords: []
                  });
                  ctx.logger.log(`    卍 無月の門：デ・スザークが召喚された！`);
                  
                  // Trigger its own ON_PLAY
                  // We simulate its CIP here: destroy 1
                  const opponent = state.players[ctx.sourcePlayerId === 0 ? 1 : 0];
                  const targets = opponent.battleZone.map((c: CreatureInstance) => c.instanceId);
                  if (targets.length > 0) {
                     // Destroy random or first for simplicity in CUSTOM
                     const target = targets[0];
                     const idx = opponent.battleZone.findIndex((c: CreatureInstance) => c.instanceId === target);
                     if (idx !== -1) opponent.graveyard.push(opponent.battleZone.splice(idx, 1)[0]);
                  }
                }
              }
            }
          }
        ]
      },
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'DESTROY', target: { zone: Zone.BATTLE_ZONE, controller: 'opponent', selection: { type: 'ai_choice', count: 1 } }, count: 1 }
        ]
      }
    ]
  },
  {
    id: 'test_garyuzark',
    name: '卍月 ガ・リュザーク 卍／卍・獄・殺',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 9,
    power: 11000,
    races: [Race.MASTER_DOLSZAKU, Race.MAFIA_GANG],
    keywords: [
      { keyword: Keyword.DOUBLE_BREAKER }
    ],
    effects: [
      {
        trigger: TriggerTiming.END_OF_TURN, // 無月の門・絶
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];
              const meIdx = player.graveyard.findIndex((c: CardInstance) => c.instanceId === ctx.sourceCardInstanceId);
              if (meIdx !== -1) {
                // Very simplified Muzetsu no Mon Zetsu: if 6 magic tools total in GY/BZ
                if (player.graveyard.length + player.battleZone.length >= 6) {
                   const card = player.graveyard.splice(meIdx, 1)[0];
                   player.battleZone.push({
                      ...card,
                      tapped: false,
                      summoningSickness: true,
                      addedPower: 0,
                      temporaryKeywords: []
                   });
                   ctx.logger.log(`    卍 無月の門・絶：ガ・リュザークが召喚された！`);
                }
              }
            }
          }
        ]
      }
    ]
  },
  {
    id: 'test_spiner',
    name: '撃髄医 スパイナー',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 9,
    power: 2000,
    races: [Race.MAFIA_GANG],
    shieldTrigger: true,
    superShieldTrigger: true,
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'POWER_MINUS', target: { zone: Zone.BATTLE_ZONE, controller: 'opponent', selection: { type: 'ai_choice', count: 1 } }, amount: 3000, duration: 'turn' },
          { type: 'POWER_MINUS', target: { zone: Zone.BATTLE_ZONE, controller: 'opponent', selection: { type: 'ai_choice', count: 1 } }, amount: 3000, duration: 'turn' },
          { type: 'POWER_MINUS', target: { zone: Zone.BATTLE_ZONE, controller: 'opponent', selection: { type: 'ai_choice', count: 1 } }, amount: 3000, duration: 'turn' }
        ]
      },
      {
        trigger: TriggerTiming.ON_SUPER_S_TRIGGER,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as any;
              const player = state.players[ctx.sourcePlayerId];
              let summonedCount = 0;
              
              // 上限を意識せず、出せるだけ出す（盤面制約は現在エンジンで未実装のため）
              while (true) {
                const validCardIdx = player.graveyard.findIndex((c: any) => {
                   const def = require('../../cards').CardRegistry.getById(c.definitionId);
                   return def && (def.type === CardType.CREATURE || def.type === CardType.EVOLUTION_CREATURE) && def.cost <= 4;
                });
                if (validCardIdx === -1) break;
                
                const card = player.graveyard.splice(validCardIdx, 1)[0];
                player.battleZone.push({
                   ...card,
                   tapped: false,
                   summoningSickness: true,
                   addedPower: 0,
                   temporaryKeywords: []
                });
                summonedCount++;
                const cardDef = require('../../cards').CardRegistry.getById(card.definitionId);
                ctx.logger.log(`    ★ S・S・トリガー: 墓地から ${cardDef?.name} をバトルゾーンに出した`);
              }
            }
          }
        ]
      }
    ]
  },
  {
    id: 'test_labiripito',
    name: '追憶人形ラビリピト',
    type: CardType.CREATURE,
    civilizations: [Civilization.DARKNESS],
    cost: 4,
    power: 2000,
    races: [Race.DEATH_PUPPET],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          { type: 'DISCARD', target: { zone: Zone.HAND, controller: 'opponent', selection: 'random' }, count: 1, random: true }
        ]
      },
      {
        trigger: TriggerTiming.ON_OTHER_CREATURE_PLAY,
        actions: [
          {
             type: 'CUSTOM',
             resolve: (ctx) => {
               // If cost >= 8
               const playedInfo = ctx.triggerInfo?.playedCard;
               if (!playedInfo) return;
               // ... logic to check cost 8. Not strictly implemented due to MVP constraint
             }
          }
        ]
      }
    ]
  }
];
