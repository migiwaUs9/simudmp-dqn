import { CardDefinition } from '../../types';
import { CardType, Civilization, Keyword, Race, Zone } from '../../types/enums';
import { TriggerTiming } from '../../types/effects';
import { GameState, PlayerState, CreatureInstance, CardInstance } from '../../types';
import { CardRegistry } from '../card-registry';

/** P12000以上のクリーチャーか判定 */
function isP12kCreature(defId: string): boolean {
  const def = CardRegistry.getById(defId);
  return (def?.power ?? 0) >= 12000;
}

/** デッキ上からカードを1枚めくり、条件に応じてマナか手札に置く共通処理 */
function revealTopAndPlace(
  player: PlayerState,
  targetHand: boolean, // true=P12000以上→手札、false=P12000以上→手札&残り→マナ
): void {
  // 呼び出し元で個別実装するため空関数
}

export const GailVesperSet: CardDefinition[] = [
  // ========================================================
  // 1. 引き裂かれし永劫、エムラクール (3枚)
  // ========================================================
  {
    id: 'emrakul',
    name: '引き裂かれし永劫、エムラクール',
    type: CardType.CREATURE,
    civilizations: [Civilization.ZERO],
    colorless: true,
    cost: 15,
    power: 15000,
    races: [Race.ELDRAZI, Race.ZENITH],
    keywords: [
      { keyword: Keyword.TRIPLE_BREAKER },
      { keyword: Keyword.ETERNAL_OMEGA },
    ],
    effects: [
      {
        // 召喚によってBZに出た時 → 追加ターン予約
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              // 追加ターン中の場合は不発
              if (state.isExtraTurn) {
                ctx.logger.log('    エムラクール: 追加ターン中のため追加ターン効果不発');
                return;
              }
              state.extraTurnPending = true;
              ctx.logger.log('    ★ エムラクール: 次のターンも自分のターン（追加ターン予約）');
            },
          },
        ],
      },
    ],
  },

  // ========================================================
  // 2. 天風のゲイル・ヴェスパー (4枚)
  //    Wシンパシーの計算はmana.tsのgetModifiedCostで処理済み
  // ========================================================
  {
    id: 'gail_vesper',
    name: '天風のゲイル・ヴェスパー',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 10,
    power: 12000,
    races: [Race.GRANSECT],
    keywords: [
      { keyword: Keyword.TRIPLE_BREAKER },
    ],
    // Wシンパシー + 手札クリーチャーへのWシンパシー付与 → mana.tsで処理
    // cipエフェクトはなし（常在能力のみ）
  },

  // ========================================================
  // 3. ジーク・ナハトファルター (3枚)
  //    ターン開始時: マナ5以上ならマナ→手札回収
  //    P12000以上がBZ登場時: 山上2~3枚マナ + マナ1枚→手札
  // ========================================================
  {
    id: 'ziek_nachtfalter',
    name: 'ジーク・ナハトファルター',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 11,
    power: 18000,
    races: [Race.GRANSECT],
    keywords: [
      { keyword: Keyword.QUAD_BREAKER },
    ],
    effects: [
      {
        // P12000以上のクリーチャーがBZに出たとき（自分のBZにジークがいる場合）
        trigger: TriggerTiming.ON_OTHER_CREATURE_PLAY,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];

              // 自分のBZにジークが存在するか確認
              const ziekInBZ = player.battleZone.some(
                c => c.instanceId === ctx.sourceCardInstanceId,
              );
              if (!ziekInBZ) return;

              // プレイされたカードがP12000以上か確認
              const playedDef = ctx.triggerInfo?.playedCard?.defId
                ? CardRegistry.getById(ctx.triggerInfo.playedCard.defId)
                : undefined;
              if (!playedDef || (playedDef.power ?? 0) < 12000) return;

              // BZに他のP12000以上が3体以上いれば山上3枚、そうでなければ2枚マナ
              const p12kCount = player.battleZone.filter(c => isP12kCreature(c.definitionId)).length;
              const millCount = p12kCount >= 3 ? 3 : 2;

              // 山札が4枚以下なら発動しない
              if (player.deck.length <= 4) return;

              for (let i = 0; i < millCount; i++) {
                const card = player.deck.shift();
                if (card) {
                  player.manaZone.push({ ...card, tapped: false });
                }
              }
              ctx.logger.log(`    ジーク誘発: 山上${millCount}枚をマナゾーンへ`);

              // マナゾーンからクリーチャー1枚を手札に戻す（AIが選択）
              const manaCandidates = player.manaZone
                .filter(m => {
                  const d = CardRegistry.getById(m.definitionId);
                  return d && (d.type === CardType.CREATURE || d.type === CardType.EVOLUTION_CREATURE);
                })
                .map(m => ({ instanceId: m.instanceId, defId: m.definitionId }));

              if (manaCandidates.length > 0) {
                const chosen = ctx.chooseCards({
                  zone: Zone.MANA_ZONE,
                  controller: 'self',
                  filter: { type: [CardType.CREATURE, CardType.EVOLUTION_CREATURE] },
                  count: 1,
                  message: 'マナゾーンから手札に戻すクリーチャーを選択',
                });
                for (const instanceId of chosen) {
                  const idx = player.manaZone.findIndex(m => m.instanceId === instanceId);
                  if (idx >= 0) {
                    const [card] = player.manaZone.splice(idx, 1);
                    player.hand.push({ definitionId: card.definitionId, instanceId: card.instanceId });
                    const def = CardRegistry.getById(card.definitionId);
                    ctx.logger.log(`    ジーク誘発: マナから${def?.name}を手札に回収`);
                  }
                }
              }
            },
          },
        ],
      },
    ],
  },

  // ========================================================
  // 4. デデカブラ (4枚)
  //    P12000以上が6体以上ないと攻撃不可（ソリティアでは攻撃フェーズなし）
  // ========================================================
  {
    id: 'dedekabra',
    name: 'デデカブラ',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 1,
    power: 12000,
    races: [Race.GRANSECT],
    keywords: [
      { keyword: Keyword.TRIPLE_BREAKER },
      { keyword: Keyword.CANNOT_ATTACK }, // 簡略化: 6体以上の条件は攻撃フェーズなしなので無害
    ],
  },

  // ========================================================
  // 5. デスマッチ・ビートル (4枚)
  //    ガードマン、攻撃不可、踏み倒しメタ（ソリティアでは不要）
  // ========================================================
  {
    id: 'deathmatch_beetle',
    name: 'デスマッチ・ビートル',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 2,
    power: 13000,
    races: [Race.GIANT_INSECT],
    keywords: [
      { keyword: Keyword.GUARDMAN },
      { keyword: Keyword.CANNOT_ATTACK },
    ],
  },

  // ========================================================
  // 6. ジャンボ・ラパダイス (4枚)
  //    S・トリガー呪文
  //    山上4枚公開→P12000以上を全て手札、残りをランダム順で山上
  // ========================================================
  {
    id: 'jumbo_lapadice',
    name: 'ジャンボ・ラパダイス',
    type: CardType.SPELL,
    civilizations: [Civilization.NATURE],
    cost: 2,
    shieldTrigger: true,
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];

              const revealed = player.deck.splice(0, Math.min(4, player.deck.length));
              const toHand: CardInstance[] = [];
              const toTop: CardInstance[] = [];

              for (const card of revealed) {
                if (isP12kCreature(card.definitionId)) {
                  toHand.push(card);
                } else {
                  toTop.push(card);
                }
              }

              for (const card of toHand) {
                player.hand.push(card);
                const def = CardRegistry.getById(card.definitionId);
                ctx.logger.log(`    ラパダイス: ${def?.name}を手札へ`);
              }

              // 残りをランダム順で山上に戻す（シャッフル）
              for (let i = toTop.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [toTop[i], toTop[j]] = [toTop[j], toTop[i]];
              }
              player.deck.unshift(...toTop);

              ctx.logger.log(`    ラパダイス: ${toHand.length}枚手札へ、${toTop.length}枚を山上に戻す`);
            },
          },
        ],
      },
    ],
  },

  // ========================================================
  // 7. ボント・プラントボ (4枚)
  //    山上1枚マナ、それがP12000以上なら追加1枚マナ
  // ========================================================
  {
    id: 'bont_plantbo',
    name: 'ボント・プラントボ',
    type: CardType.SPELL,
    civilizations: [Civilization.NATURE],
    cost: 3,
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];

              const card1 = player.deck.shift();
              if (!card1) return;

              player.manaZone.push({ ...card1, tapped: false });
              const def1 = CardRegistry.getById(card1.definitionId);
              ctx.logger.log(`    ボントプラントボ: ${def1?.name}をマナへ`);

              // P12000以上なら追加
              if ((def1?.power ?? 0) >= 12000) {
                const card2 = player.deck.shift();
                if (card2) {
                  player.manaZone.push({ ...card2, tapped: false });
                  const def2 = CardRegistry.getById(card2.definitionId);
                  ctx.logger.log(`    ボントプラントボ: P12000以上！追加で${def2?.name}をマナへ`);
                }
              }
            },
          },
        ],
      },
    ],
  },

  // ========================================================
  // 8. コレンココ・タンク (3枚)
  //    ガードマン、プレイヤー攻撃不可
  //    cip: 山上3枚公開→P12000以上は手札、残りはマナ（使用可能マナ増えない）
  // ========================================================
  {
    id: 'corenkoko_tank',
    name: 'コレンココ・タンク',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 6,
    power: 12000,
    races: [Race.GRANSECT],
    keywords: [
      { keyword: Keyword.GUARDMAN },
      { keyword: Keyword.CANNOT_ATTACK },
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];

              const revealed = player.deck.splice(0, Math.min(3, player.deck.length));
              let handCount = 0;
              let manaCount = 0;
              for (const card of revealed) {
                if (isP12kCreature(card.definitionId)) {
                  player.hand.push(card);
                  handCount++;
                  const def = CardRegistry.getById(card.definitionId);
                  ctx.logger.log(`    コレンココ: ${def?.name}を手札へ`);
                } else {
                  // マナゾーンへ（タップ状態で置く = 使用可能マナ増えない）
                  player.manaZone.push({ ...card, tapped: true });
                  manaCount++;
                  const def = CardRegistry.getById(card.definitionId);
                  ctx.logger.log(`    コレンココ: ${def?.name}をマナへ（タップ）`);
                }
              }
              ctx.logger.log(`    コレンココ: 手札+${handCount}, マナ+${manaCount}`);
            },
          },
        ],
      },
    ],
  },

  // ========================================================
  // 9. コモロキシ (4枚)
  //    スーパーS・トリガー、攻撃不可
  //    cip: 墓地1枚→マナ
  //    SST時: 相手アンタップ3体→マナ（ソリティアでは不発）
  // ========================================================
  {
    id: 'komorokishi',
    name: 'コモロキシ',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 4,
    power: 12000,
    races: [Race.GRANSECT],
    shieldTrigger: true,
    superShieldTrigger: true,
    keywords: [
      { keyword: Keyword.CANNOT_ATTACK },
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];

              if (player.graveyard.length === 0) return;

              // AIが選択（優先度: P12000以上のクリーチャーをマナへ）
              const chosen = ctx.chooseCards({
                zone: Zone.GRAVEYARD,
                controller: 'self',
                count: 1,
                message: '墓地からマナへ送るカードを選択',
              });

              for (const instanceId of chosen) {
                const idx = player.graveyard.findIndex(c => c.instanceId === instanceId);
                if (idx >= 0) {
                  const [card] = player.graveyard.splice(idx, 1);
                  player.manaZone.push({ ...card, tapped: false });
                  const def = CardRegistry.getById(card.definitionId);
                  ctx.logger.log(`    コモロキシ: 墓地から${def?.name}をマナへ`);
                }
              }
            },
          },
        ],
      },
      // SST効果（ソリティアでは使用しないが定義だけ残す）
      {
        trigger: TriggerTiming.ON_SUPER_S_TRIGGER,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (_ctx) => {
              // ソリティアでは相手がいないためスキップ
            },
          },
        ],
      },
    ],
  },

  // ========================================================
  // 10. Dの牢閣メメント守神宮 (4枚)
  //     D2フィールド（BZ7枠を消費）
  //     S・トリガー
  //     全味方にブロッカー付与（ソリティアでは機能しないが型として定義）
  //     Dスイッチ: 自分のターン最初のドロー時に起動可能（ソリティアでは不使用）
  // ========================================================
  {
    id: 'memento_shrine',
    name: 'Dの牢閣メメント守神宮',
    type: CardType.D2_FIELD,
    civilizations: [Civilization.LIGHT],
    cost: 4,
    shieldTrigger: true,
    // D2フィールドはcreatureInstanceとしてBZに置く（集計時はP12000以外として扱う）
    // power は裂けているため省略（ソリティアでの軽減計算には寄与しない）
  },

  // ========================================================
  // 11. 夜のコッツナ (1枚)
  //     S・トリガー、攻撃不可
  //     キズナ: アンタップしているクリーチャー1体→マナ（使用可能マナ増えない）
  // ========================================================
  {
    id: 'yoru_no_kottsuna',
    name: '夜のコッツナ',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 4,
    power: 12000,
    races: [Race.GRANSECT],
    shieldTrigger: true,
    keywords: [
      { keyword: Keyword.CANNOT_ATTACK },
    ],
    effects: [
      {
        trigger: TriggerTiming.ON_PLAY,
        actions: [
          {
            type: 'CUSTOM',
            resolve: (ctx) => {
              const state = ctx.gameState as GameState;
              const player = state.players[ctx.sourcePlayerId];

              // アンタップしているクリーチャーを選択（夜のコッツナ自身以外）
              const candidates = player.battleZone
                .filter(c =>
                  !c.tapped &&
                  c.instanceId !== ctx.sourceCardInstanceId,
                )
                .map(c => ({ instanceId: c.instanceId, defId: c.definitionId }));

              if (candidates.length === 0) return;

              const chosen = ctx.chooseCards({
                zone: Zone.BATTLE_ZONE,
                controller: 'self',
                count: 1,
                message: 'キズナ: マナに送るアンタップクリーチャーを選択',
              });

              for (const instanceId of chosen) {
                const idx = player.battleZone.findIndex(c => c.instanceId === instanceId);
                if (idx >= 0) {
                  const creature = player.battleZone.splice(idx, 1)[0];
                  // タップ状態でマナ（使用可能マナ増えない）
                  player.manaZone.push({
                    definitionId: creature.definitionId,
                    instanceId: creature.instanceId,
                    tapped: true,
                  });
                  const def = CardRegistry.getById(creature.definitionId);
                  ctx.logger.log(`    夜のコッツナ キズナ: ${def?.name}をマナへ（タップ）`);
                }
              }
            },
          },
        ],
      },
    ],
  },

  // ========================================================
  // 12. イチゴッチ・タンク／レッツ・ゴイチゴ (2枚)
  //     ツインパクト
  //     クリーチャー側: コスト7, P12000, T・ブレイカー
  //     呪文側: コスト2, 山上1枚マナ
  // ========================================================
  {
    id: 'ichigocchi_tank',
    name: 'イチゴッチ・タンク／レッツ・ゴイチゴ',
    type: CardType.CREATURE,
    civilizations: [Civilization.NATURE],
    cost: 7,   // クリーチャー面コスト
    power: 12000,
    races: [Race.GRANSECT],
    keywords: [
      { keyword: Keyword.TRIPLE_BREAKER },
    ],
    // 呪文側定義
    twinpactSpell: {
      cost: 2,
      effects: [
        {
          trigger: TriggerTiming.ON_PLAY,
          actions: [
            {
              type: 'CUSTOM',
              resolve: (ctx) => {
                const state = ctx.gameState as GameState;
                const player = state.players[ctx.sourcePlayerId];
                const card = player.deck.shift();
                if (card) {
                  player.manaZone.push({ ...card, tapped: false });
                  const def = CardRegistry.getById(card.definitionId);
                  ctx.logger.log(`    レッツ・ゴイチゴ: ${def?.name}をマナへ`);
                }
              },
            },
          ],
        },
      ],
    },
  },
];
