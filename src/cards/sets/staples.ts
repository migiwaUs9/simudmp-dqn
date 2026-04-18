import { CardDefinition, CardType, Civilization, Race, Keyword } from '../../types';
import { TriggerTiming } from '../../types/effects';
import { Zone } from '../../types/enums';

/** よく使われる定番カード（効果付き） */
export const stapleCards: CardDefinition[] = [
  // --- 除去呪文 ---
  {
    id: 'terror-pit',
    name: 'デーモン・ハンド',
    nameEn: 'Terror Pit',
    type: CardType.SPELL,
    civilizations: [Civilization.DARKNESS],
    cost: 6,
    shieldTrigger: true,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{
        type: 'DESTROY',
        target: {
          zone: Zone.BATTLE_ZONE,
          controller: 'opponent',
          selection: { type: 'ai_choice', count: 1 },
        },
      }],
    }],
  },
  {
    id: 'death-smoke',
    name: 'デス・スモーク',
    nameEn: 'Death Smoke',
    type: CardType.SPELL,
    civilizations: [Civilization.DARKNESS],
    cost: 4,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{
        type: 'DESTROY',
        target: {
          zone: Zone.BATTLE_ZONE,
          controller: 'opponent',
          filter: { /* untappedのみ — 今はフィルターなしで簡略化 */ },
          selection: { type: 'ai_choice', count: 1 },
        },
      }],
    }],
  },

  // --- バウンス呪文 ---
  {
    id: 'spiral-gate',
    name: 'スパイラル・ゲート',
    nameEn: 'Spiral Gate',
    type: CardType.SPELL,
    civilizations: [Civilization.WATER],
    cost: 2,
    shieldTrigger: true,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{
        type: 'BOUNCE',
        target: {
          zone: Zone.BATTLE_ZONE,
          controller: 'any',
          selection: { type: 'ai_choice', count: 1 },
        },
      }],
    }],
  },

  // --- ドロー呪文 ---
  {
    id: 'energy-light',
    name: 'エナジー・ライト',
    nameEn: 'Energy Light',
    type: CardType.SPELL,
    civilizations: [Civilization.LIGHT],
    cost: 3,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{ type: 'DRAW', count: 2 }],
    }],
  },
  {
    id: 'cyber-brain',
    name: 'サイバー・ブレイン',
    nameEn: 'Cyber Brain',
    type: CardType.SPELL,
    civilizations: [Civilization.WATER],
    cost: 4,
    shieldTrigger: true,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{ type: 'DRAW', count: 3 }],
    }],
  },

  // --- cipクリーチャー ---
  {
    id: 'aqua-surfer',
    name: 'アクア・サーファー',
    nameEn: 'Aqua Surfer',
    type: CardType.CREATURE,
    civilizations: [Civilization.WATER],
    cost: 6,
    power: 2000,
    races: [Race.LIQUID_PEOPLE],
    shieldTrigger: true,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{
        type: 'BOUNCE',
        target: {
          zone: Zone.BATTLE_ZONE,
          controller: 'any',
          selection: { type: 'ai_choice', count: 1 },
        },
      }],
    }],
  },
  {
    id: 'bronze-arm-tribe-effect',
    name: '青銅の鎧',
    nameEn: 'Bronze-Arm Tribe',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 3,
    power: 1000,
    races: [Race.BEAST_FOLK],
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{ type: 'MANA_BOOST', count: 1 }],
    }],
  },

  // --- 大型クリーチャー ---
  {
    id: 'bolmeteus-steel-dragon',
    name: 'ボルメテウス・ホワイト・ドラゴン',
    nameEn: 'Bolmeteus Steel Dragon',
    type: CardType.CREATURE,
    civilizations: [Civilization.FIRE],
    cost: 7,
    power: 7000,
    races: [Race.ARMORED_DRAGON],
    keywords: [{ keyword: Keyword.DOUBLE_BREAKER }],
    // 本来はシールド焼却能力だがCUSTOMで後で実装
  },
  {
    id: 'holy-awe',
    name: 'ホーリー・スパーク',
    nameEn: 'Holy Awe',
    type: CardType.SPELL,
    civilizations: [Civilization.LIGHT],
    cost: 6,
    shieldTrigger: true,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{
        type: 'TAP',
        target: {
          zone: Zone.BATTLE_ZONE,
          controller: 'opponent',
          selection: 'all',
        },
      }],
    }],
  },
  {
    id: 'natural-snare',
    name: 'ナチュラル・トラップ',
    nameEn: 'Natural Snare',
    type: CardType.SPELL,
    civilizations: [Civilization.NATURE],
    cost: 6,
    shieldTrigger: true,
    effects: [{
      trigger: TriggerTiming.ON_PLAY,
      actions: [{
        type: 'CUSTOM',
        resolve: (ctx) => {
          // 相手のクリーチャー1体をマナゾーンに送る
          const opponentId = ctx.sourcePlayerId === 0 ? 1 : 0;
          const gs = ctx.gameState as any;
          const opponent = gs.players[opponentId];
          if (opponent.battleZone.length === 0) return;
          const chosen = ctx.chooseCards({
            zone: Zone.BATTLE_ZONE,
            controller: 'opponent',
            count: 1,
            message: 'マナゾーンに送るクリーチャーを選択',
          });
          for (const id of chosen) {
            const idx = opponent.battleZone.findIndex((c: any) => c.instanceId === id);
            if (idx >= 0) {
              const card = opponent.battleZone.splice(idx, 1)[0];
              opponent.manaZone.push({ definitionId: card.definitionId, instanceId: card.instanceId, tapped: false });
            }
          }
        },
      }],
    }],
  },
];
