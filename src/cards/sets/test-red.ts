import { CardDefinition } from '../../types';
import { CardType, Civilization, Keyword, Race, Zone } from '../../types/enums';
import { TriggerTiming } from '../../types/effects';
import { GameState, PlayerState, CreatureInstance, CardInstance } from '../../types';

export const TestRedSet: CardDefinition[] = [
  {
    id: 'test_blaze_claw',
    name: '凶戦士ブレイズ・クロー',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 1,
    power: 1000,
    races: [Race.DRAGONOID],
    keywords: [{ keyword: Keyword.ATTACK_EACH_TURN }]
  },
  {
    id: 'test_bruce_gar',
    name: 'ブルース・ガー',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 1,
    power: 1000,
    races: [Race.FIRE_BIRD],
    keywords: [{ keyword: Keyword.CANNOT_UNTAP_START_OF_TURN }]
  },
  {
    id: 'test_hop_churis',
    name: 'ホップ・チュリス',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 1,
    power: 2000,
    races: [Race.BEAT_JOCKEY],
    keywords: [{ keyword: Keyword.CANNOT_ATTACK_UNLESS_OTHER_ATTACKS }]
  },
  {
    id: 'test_great_s_drive',
    name: 'グレイト"S-駆"',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 1,
    power: 1000,
    races: [Race.BEAT_JOCKEY],
    effects: [
      {
        trigger: TriggerTiming.WHILE_IN_BATTLE_ZONE, // G・G・G
        // effect-resolver.ts で手札1枚以下の時にSpeed Attackerを直接適用するか、CUSTOMで処理するか。
        // 簡単のため、cip時および毎ターン開始時に手札1枚以下ならSAを付与する？
        // ここでは、"CUSTOM"で一時キーワードとして処理しないと面倒。
        // 代わりにengine側の combat.ts で "手札1枚以下ならSA" とハードコードハードコーディングするか、
        // あるいは TriggerTiming.ON_PLAY の時に効果を付与する形にする
        actions: []
      },
      {
        trigger: TriggerTiming.END_OF_TURN,
        condition: { type: 'hand_count', operator: '<=', value: 1, controller: 'self' },
        actions: [
          {
             type: 'CUSTOM',
             resolve: (ctx) => {
               // 自身のアンタップ確認
               const state = ctx.gameState as GameState;
               const player = state.players[ctx.sourcePlayerId];
               const me = player.battleZone.find((c: CreatureInstance) => c.instanceId === ctx.sourceCardInstanceId);
               if (me && !me.tapped) {
                 const idx = player.battleZone.indexOf(me);
                 player.battleZone.splice(idx, 1);
                 player.hand.push({ definitionId: me.definitionId, instanceId: me.instanceId });
               }
             }
          }
        ]
      }
    ]
  },
  {
    id: 'test_chuchuris',
    name: '一番隊 チュチュリス',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 2,
    power: 2000,
    races: [Race.BEAT_JOCKEY],
    // コスト軽減は mana.ts でハードコード済み
  },
  {
    id: 'test_g_totsu',
    name: '轟車 "G-突"',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 2,
    power: 4000,
    races: [Race.BEAT_JOCKEY],
    keywords: [
      { keyword: Keyword.POWER_ATTACKER, value: 2000 },
      { keyword: Keyword.DOUBLE_BREAKER }
    ],
    effects: [
      {
        trigger: TriggerTiming.WHILE_IN_BATTLE_ZONE,
        // 手札1以下でないと攻撃できない（getAttackersで対処するか）
        actions: []
      }
    ]
  },
  {
    id: 'test_missile_j',
    name: 'ミサイル"J-飛"',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 2,
    power: 2000,
    races: [Race.BEAT_JOCKEY],
    // GGGはcombat側でハードコード対応するか
  },
  {
    id: 'test_magnum',
    name: '単騎連射 マグナム',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 3,
    power: 3000,
    races: [Race.OUTRAGE],
    // 相手クリーチャー登場時置換は game.ts 等のハンドラで対応
  },
  {
    id: 'test_bad_brand',
    name: '"罰怒"ブランド',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 7,
    power: 9000,
    races: [Race.BEAT_JOCKEY],
    keywords: [
      { keyword: Keyword.DOUBLE_BREAKER }
    ],
    effects: [
      {
        trigger: TriggerTiming.WHILE_IN_BATTLE_ZONE,
        // 常在能力: 火のクリーチャー全員SAは combat で対処
        actions: []
      }
    ]
  },
  {
    id: 'test_gogogo_brand',
    name: '"轟轟轟"ブランド',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 7,
    power: 9000,
    races: [Race.BEAT_JOCKEY],
    keywords: [
      { keyword: Keyword.SPEED_ATTACKER },
      { keyword: Keyword.DOUBLE_BREAKER }
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        condition: { type: 'has_civilization_in_mana', operator: '>=', value: 1, civilization: Civilization.FIRE, controller: 'self' },
        actions: [
          { type: 'DRAW', count: 1 },
          {
            type: 'CUSTOM', // 任意の枚数を捨てて破壊
            resolve: (ctx) => {
               // 簡易実装: 手札を全部捨てる (アグロなら手札も少ないので全捨てが基本有利)
               const state = ctx.gameState as GameState;
               const player = state.players[ctx.sourcePlayerId];
               const opponent = state.players[ctx.sourcePlayerId === 0 ? 1 : 0];
               const discards = [...player.hand];
               player.hand = [];
               for (const c of discards) {
                 player.graveyard.push(c);
               }
               const destroyTargetCount = discards.length;
               if (destroyTargetCount > 0) {
                 // 相手のパワー6000以下を破壊
                 const candidates = opponent.battleZone
                    .filter((c: CreatureInstance) => ((state as any).testRegistry?.getById?.(c.definitionId)?.power ?? 0) <= 6000)
                    .map((c: CreatureInstance) => ({instanceId: c.instanceId, defId: c.definitionId}));
                 const chosen = ctx.chooseCards({
                     zone: Zone.BATTLE_ZONE,
                     controller: 'opponent',
                     count: destroyTargetCount
                 });
                 // 選択されたものを破壊
                 for (const targetId of chosen) {
                    const idx = opponent.battleZone.findIndex((c: CreatureInstance) => c.instanceId === targetId);
                    if (idx !== -1) {
                       const c = opponent.battleZone.splice(idx, 1)[0];
                       opponent.graveyard.push(c);
                    }
                 }
               }
            }
          }
        ]
      }
    ]
  }
];
