import {
  CardDefinition, CreatureInstance, GameState, ManaCard, Civilization, Keyword, CardType, Race,
} from '../types';
import { AIPlayer } from './ai-player';
import { AttackTarget } from '../engine/combat';
import { CardRegistry } from '../cards';
import { SeededRandom } from '../utils/random';
import { evaluateBoard } from './evaluation';
import { getEffectivePower, hasKeyword, getBreakCount, getBlockers } from '../engine/combat';

/**
 * ヒューリスティックAI: ルールベースの判断で合理的なプレイを行う
 */
export class HeuristicAI implements AIPlayer {
  private rng: SeededRandom;

  constructor(rng: SeededRandom) {
    this.rng = rng;
  }

  chooseManaCharge(
    hand: CardDefinition[],
    handInstances: { id: number; defId: string }[],
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (handInstances.length === 0) return null;

    const player = state.players[playerId];
    const manaCount = player.manaZone.length;

    // 序盤〜中盤は基本的にチャージ（マナ7以上は状況次第）
    if (manaCount >= 7 && handInstances.length <= 2) return null;

    // チャージ優先度を計算
    const scored = handInstances.map(inst => {
      const def = CardRegistry.getById(inst.defId)!;
      let priority = 0;

      // 高コストカードは序盤にチャージしやすい
      if (manaCount < 3 && def.cost > 5) priority += 3;
      // 既に文明が揃っているならその文明のカードをチャージ
      const existingCivs = new Set(
        player.manaZone.map(m => CardRegistry.getById(m.definitionId)?.civilizations ?? []).flat()
      );
      const isNewCiv = def.civilizations.some(c => !existingCivs.has(c));
      if (isNewCiv) priority += 5; // 新しい文明は優先度高

      // シールドトリガー付きは手札に残したい
      if (def.shieldTrigger) priority -= 2;

      // 枚数が多いカードは1枚チャージしても影響少ない
      const copies = handInstances.filter(h => h.defId === inst.defId).length;
      if (copies >= 2) priority += 1;

      // 今のマナでプレイ可能なカードはチャージしたくない
      if (def.cost <= manaCount + 1) priority -= 1;

      // ゴゴゴ/バッドブランドはキーカードなのでキープ
      if (def.name.includes('"罰怒"ブランド') || def.name.includes('"轟轟轟"ブランド')) {
        priority -= 10;
      }

      // デスザーク用：序盤は低コスト魔導具をキープし、デ・スザーク/ガ・リュザークをチャージ候補にする
      if (manaCount < 3) {
        // 魔導具は手札に残したい（無月の門の素材）
        if (def.races?.includes(Race.MAGIC_TOOL) && def.cost <= 3) {
          priority -= 8;
        }
        // デ・スザークやガ・リュザークは序盤ではチャージしてOK（手札から出すのではなく無月の門で出す）
        if (def.name.includes('デ・スザーク') || def.name.includes('ガ・リュザーク')) {
          priority += 6;
        }
        // スパイナーはキープ（SST）
        if (def.name.includes('スパイナー')) {
          priority -= 5;
        }
      }

      return { ...inst, priority };
    });

    scored.sort((a, b) => b.priority - a.priority);
    return scored[0]?.id ?? null;
  }

  chooseCardToPlay(
    playable: CardDefinition[],
    hand: { id: number; defId: string }[],
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (playable.length === 0) return null;

    const player = state.players[playerId];
    const opponentId = (playerId === 0 ? 1 : 0) as 0 | 1;
    const opponent = state.players[opponentId];

    // 優先度計算
    const scored = playable.map(card => {
      let priority = 0;

      // 除去呪文: 相手に大型クリーチャーがいれば高優先
      if (card.effects?.some(e => e.actions.some(a => a.type === 'DESTROY'))) {
        const biggestOpponent = Math.max(0, ...opponent.battleZone.map(c => {
          const d = CardRegistry.getById(c.definitionId);
          return d?.power ?? 0;
        }));
        if (biggestOpponent >= 5000) priority += 8;
        else if (opponent.battleZone.length > 0) priority += 4;
        else priority -= 5; // 対象なしなら低優先
      }

      // ドロー呪文: 手札が少ないとき高優先
      if (card.effects?.some(e => e.actions.some(a => a.type === 'DRAW'))) {
        if (player.hand.length <= 3) priority += 5;
        else priority += 2;
      }

      // マナ加速: 序盤で高優先
      if (card.effects?.some(e => e.actions.some(a => a.type === 'MANA_BOOST'))) {
        if (player.manaZone.length <= 4) priority += 6;
        else priority += 1;
      }

      // クリーチャー: パワーとコスト効率
      if (card.type === CardType.CREATURE || card.type === CardType.EVOLUTION_CREATURE) {
        priority += (card.power ?? 0) / 1000;
        if (card.keywords?.some(k => k.keyword === Keyword.SPEED_ATTACKER)) priority += 3;
        if (card.keywords?.some(k => k.keyword === Keyword.DOUBLE_BREAKER)) priority += 4;
        if (card.keywords?.some(k => k.keyword === Keyword.BLOCKER)) {
          // ブロッカー: 相手の攻撃的な盤面に対して高優先
          if (opponent.battleZone.length >= 2) priority += 4;
          else priority += 1;
        }
      }

      // キーカードのプレイ優先度をさらに引き上げ
      if (card.name.includes('"罰怒"ブランド') || card.name.includes('"轟轟轟"ブランド')) {
        priority += 20;
      }

      // デスザーク用：T1-T3の無月の門ルートを優先
      const isMagicTool = card.races?.includes(Race.MAGIC_TOOL);
      if (isMagicTool) {
        const manaAvail = player.manaZone.filter(m => !m.tapped).length;
        
        // T1（1マナ）: 1コスト魔導具を優先（ザンバリーなど）
        if (manaAvail === 1 && card.cost <= 1) {
          priority += 10;
        }
        // T2（2マナ）: 盤面に残る魔導具を優先（ドゥシーザ、ドゥグラス等）、ドゥポイズは自滅するので後回し
        if (manaAvail === 2 && card.cost <= 2) {
          if (card.name.includes('ドゥポイズ')) {
            priority -= 5; // 自滅するので序盤は避ける
          } else {
            priority += 12; // 盤面に残る魔導具を優先
          }
        }
        // T3（3マナ）: グリギャンを最優先（3枚ミルで墓地を肥やし、無月の門条件達成）
        if (manaAvail >= 3 && player.battleZone.length >= 2) {
          if (card.name.includes('グリギャン')) {
            priority += 20; // ミルでGYを肥やして門条件達成
          } else {
            priority += 8;
          }
        }
      }

      // コスト効率: マナぴったり使い切れるカードを優先
      const manaAvailable = player.manaZone.filter(m => !m.tapped).length;
      if (card.cost === manaAvailable) priority += 2;

      return { card, priority };
    });

    scored.sort((a, b) => b.priority - a.priority);

    const bestCard = scored[0];
    if (!bestCard) return null;

    // 対象のないカードはスキップ
    if (bestCard.priority < -3) return null;

    const instance = hand.find(h => h.defId === bestCard.card.id);
    return instance?.id ?? null;
  }

  chooseManaToTap(untapped: ManaCard[], cost: number, requiredCivs: Civilization[]): number[] {
    const selected: number[] = [];
    const remaining = [...untapped];

    // 必要文明を持つカードを優先的にタップ
    for (const civ of requiredCivs) {
      const idx = remaining.findIndex(m => {
        const def = CardRegistry.getById(m.definitionId);
        return def?.civilizations.includes(civ) ?? false;
      });
      if (idx >= 0 && !selected.includes(remaining[idx].instanceId)) {
        selected.push(remaining[idx].instanceId);
        remaining.splice(idx, 1);
      }
    }

    // 残りを補充（多色マナを温存するため、単色マナから使う）
    remaining.sort((a, b) => {
      const aCivs = CardRegistry.getById(a.definitionId)?.civilizations.length ?? 1;
      const bCivs = CardRegistry.getById(b.definitionId)?.civilizations.length ?? 1;
      return aCivs - bCivs; // 単色優先
    });

    while (selected.length < cost && remaining.length > 0) {
      selected.push(remaining.shift()!.instanceId);
    }

    return selected;
  }

  chooseAttack(
    attackers: CreatureInstance[],
    state: GameState,
    playerId: 0 | 1,
  ): { attackerInstanceId: number; target: AttackTarget } | null {
    if (attackers.length === 0) return null;

    const opponentId = (playerId === 0 ? 1 : 0) as 0 | 1;
    const opponent = state.players[opponentId];

    // リーサル判定: 合計ブレイク数 >= シールド + 1
    const untappedAttackers = attackers.filter(a => !a.tapped);
    const totalBreaks = untappedAttackers.reduce((sum, c) => sum + getBreakCount(c), 0);
    const blockers = getBlockers(opponent);

    if (opponent.shieldZone.length === 0 && untappedAttackers.length > 0) {
      // シールド0: ブロッカーがいなければダイレクトアタック
      if (blockers.length === 0) {
        return {
          attackerInstanceId: untappedAttackers[0].instanceId,
          target: { type: 'player' },
        };
      }
      // ブロッカーを倒せるアタッカーがいれば先にクリーチャー攻撃
      const tappedBlockers = blockers.filter(b => b.tapped);
      if (tappedBlockers.length > 0) {
        const strongAttacker = untappedAttackers.find(a =>
          getEffectivePower(a) >= getEffectivePower(tappedBlockers[0])
        );
        if (strongAttacker) {
          return {
            attackerInstanceId: strongAttacker.instanceId,
            target: { type: 'creature', instanceId: tappedBlockers[0].instanceId },
          };
        }
      }
    }

    // リーサルが見えない場合: 大きいクリーチャーから攻撃
    if (untappedAttackers.length === 0) return null;

    // ブロッカーを恐れずに攻撃（シールドが残っている場合）
    const bestAttacker = untappedAttackers.sort((a, b) =>
      getBreakCount(b) - getBreakCount(a) || getEffectivePower(b) - getEffectivePower(a)
    )[0];

    // プレイヤー攻撃できないクリーチャーはスキップ
    if (hasKeyword(bestAttacker, Keyword.CANNOT_ATTACK_PLAYERS)) {
      // タップされた相手クリーチャーがあれば攻撃
      const tappedEnemies = opponent.battleZone.filter(c => c.tapped);
      if (tappedEnemies.length > 0) {
        return {
          attackerInstanceId: bestAttacker.instanceId,
          target: { type: 'creature', instanceId: tappedEnemies[0].instanceId },
        };
      }
      return null;
    }

    return {
      attackerInstanceId: bestAttacker.instanceId,
      target: { type: 'player' },
    };
  }

  chooseBlock(
    blockers: CreatureInstance[],
    attacker: CreatureInstance,
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (blockers.length === 0) return null;

    const player = state.players[playerId];
    const attackerPower = getEffectivePower(attacker);

    // シールド0ならほぼ確実にブロック（ダイレクトアタック防止）
    if (player.shieldZone.length === 0) {
      // パワーで勝てるブロッカーを優先
      const winning = blockers.find(b => getEffectivePower(b) > attackerPower);
      if (winning) return winning.instanceId;
      // 負けても守る
      return blockers[0].instanceId;
    }

    // シールドあり: パワーで勝てるなら有利トレードでブロック
    const profitableBlocker = blockers.find(b => getEffectivePower(b) > attackerPower);
    if (profitableBlocker) return profitableBlocker.instanceId;

    // Wブレイカー以上の攻撃はブロックする価値あり
    if (getBreakCount(attacker) >= 2) {
      return blockers[0].instanceId;
    }

    // それ以外はスルー
    return null;
  }

  chooseShieldsToBreak(shieldCount: number, breakCount: number): number[] {
    // ランダムに選択
    const indices = Array.from({ length: shieldCount }, (_, i) => i);
    return this.rng.shuffle(indices).slice(0, Math.min(breakCount, shieldCount));
  }

  chooseTargets(
    candidates: { instanceId: number; defId: string }[],
    count: number,
    message?: string,
  ): number[] {
    if (candidates.length === 0) return [];

    // 破壊対象: パワーが高いものを優先
    const sorted = [...candidates].sort((a, b) => {
      const aDef = CardRegistry.getById(a.defId);
      const bDef = CardRegistry.getById(b.defId);
      return (bDef?.power ?? 0) - (aDef?.power ?? 0);
    });

    return sorted.slice(0, Math.min(count, sorted.length)).map(c => c.instanceId);
  }
}
