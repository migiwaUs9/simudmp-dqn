import {
  CardDefinition, CreatureInstance, GameState, ManaCard, Civilization, Keyword, CardType, Race,
} from '../types';
import { AIPlayer } from './ai-player';
import { AttackTarget } from '../engine/combat';
import { CardRegistry } from '../cards';
import { SeededRandom } from '../utils/random';
import { getEffectivePower, hasKeyword, getBreakCount } from '../engine/combat';

/**
 * GailVesperAI: 緑単ゲイルヴェスパーを最速コンボで回すためのヒューリスティックAI
 * Phase 1のベースライン。エムラクール着地を最優先とする。
 */
export class GailVesperAI implements AIPlayer {
  private rng: SeededRandom;

  constructor(rng: SeededRandom) {
    this.rng = rng;
  }

  /**
   * マナチャージの選択
   * 優先度: ジーク > メメント守神宮(光) > デデカブラ余剰 > 高コスト非キーカード
   */
  chooseManaCharge(
    hand: CardDefinition[],
    handInstances: { id: number; defId: string }[],
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (handInstances.length === 0) return null;

    const player = state.players[playerId];
    const manaCount = player.manaZone.length;

    // マナが10以上あればチャージ不要（コンボターン）
    if (manaCount >= 10 && handInstances.length <= 1) return null;

    const scored = handInstances.map(inst => {
      const def = CardRegistry.getById(inst.defId)!;
      let priority = 0;

      // ジーク・ナハトファルター: ターン開始時にマナから回収できるのでチャージOK
      if (def.id === 'ziek_nachtfalter') priority += 15;

      // メメント守神宮: 光文明でマナ的に噛み合わないのでチャージ優先
      if (def.id === 'memento_shrine') priority += 12;

      // デデカブラ: 複数枚あれば余剰分をチャージ
      if (def.id === 'dedekabra') {
        const inHand = handInstances.filter(h => h.defId === 'dedekabra').length;
        const inBZ = player.battleZone.filter(c => c.definitionId === 'dedekabra').length;
        if (inHand + inBZ > 2) priority += 10;
        else priority += 2;
      }

      // エムラクール: 絶対キープ
      if (def.id === 'emrakul') priority -= 20;

      // ゲイル・ヴェスパー: 1枚キープ、余剰はチャージ可
      if (def.id === 'gail_vesper') {
        const gailInHand = handInstances.filter(h => h.defId === 'gail_vesper').length;
        if (gailInHand > 1) priority += 5;
        else priority -= 15;
      }

      // ジャンボ・ラパダイス: 序盤プレイ用にキープ
      if (def.id === 'jumbo_lapadice') priority -= 8;

      // ボント・プラントボ: プレイ用にキープ
      if (def.id === 'bont_plantbo') priority -= 5;

      // コレンココ・タンク: 1枚はキープ
      if (def.id === 'corenkoko_tank') {
        const inHand = handInstances.filter(h => h.defId === 'corenkoko_tank').length;
        if (inHand > 1) priority += 3;
        else priority -= 5;
      }

      // イチゴッチ・タンク（ツインパクト）: 呪文面（コスト2）でプレイできるのでキープ
      if (def.id === 'ichigocchi_tank') priority -= 3;

      // 高コストカードは序盤にチャージしやすい
      if (manaCount < 4 && def.cost >= 7) priority += 4;

      // 既存文明を増やす: 自然マナをなるべく確保
      const existingCivs = new Set(
        player.manaZone.flatMap(m => CardRegistry.getById(m.definitionId)?.civilizations ?? []),
      );
      const hasNature = def.civilizations.includes(Civilization.NATURE);
      if (!existingCivs.has(Civilization.NATURE) && hasNature) priority += 6;

      // 複数枚持ちはチャージしても影響少ない
      const copies = handInstances.filter(h => h.defId === inst.defId).length;
      if (copies >= 2) priority += 2;

      return { ...inst, priority };
    });

    scored.sort((a, b) => b.priority - a.priority);
    return scored[0]?.id ?? null;
  }

  /**
   * プレイするカードの選択（クリーチャー面）
   * 優先度: BZのP12000数を増やしてゲイル着地→エムラクール着地
   */
  chooseCardToPlay(
    playable: CardDefinition[],
    hand: { id: number; defId: string }[],
    state: GameState,
    playerId: 0 | 1,
  ): number | null {
    if (playable.length === 0) return null;

    const player = state.players[playerId];
    const bzCount = player.battleZone.length;
    const p12kInBZ = player.battleZone.filter(c => {
      const d = CardRegistry.getById(c.definitionId);
      return (d?.power ?? 0) >= 12000;
    }).length;
    const gailInBZ = player.battleZone.some(c => c.definitionId === 'gail_vesper');
    const emrakulInBZ = player.battleZone.filter(c => c.definitionId === 'emrakul').length;

    const scored = playable.map(card => {
      let priority = 0;

      // 盤面が5枠以上なら、エムラクール以外は出さない（エムラクール用に2枠残す）
      if (bzCount >= 5 && card.id !== 'emrakul' && card.type !== CardType.SPELL) {
        priority -= 200;
      }
      if (bzCount >= 7 && (card.type === CardType.CREATURE || card.type === CardType.D2_FIELD)) {
        priority -= 100;
      }

      // === エムラクール: 最優先 ===
      if (card.id === 'emrakul') {
        // 追加ターン中は2体目のエムラクールを最優先
        priority += 80 + (state.isExtraTurn ? 20 : 0);
      }

      // === ゲイル・ヴェスパー: ゲイルがいなければ高優先 ===
      if (card.id === 'gail_vesper') {
        if (!gailInBZ) priority += 60;
        else priority += 10; // 2体目も有用
      }

      // === ジーク・ナハトファルター: P12000+誘発サポート ===
      if (card.id === 'ziek_nachtfalter') priority += 30;

      // === P12000要員（デデカブラ, デスマッチ, コレンココ等）===
      if ((card.power ?? 0) >= 12000 && card.id !== 'emrakul') {
        // P12000が増えるほどゲイルのシンパシーが効く
        priority += 15 + p12kInBZ * 2;
      }

      // === コレンココ・タンク: 手札補充・マナ補充効果込み ===
      if (card.id === 'corenkoko_tank') priority += 20;

      // === コモロキシ: 墓地マナ回収 ===
      if (card.id === 'komorokishi') {
        priority += 12 + (player.graveyard.length > 0 ? 5 : -5);
      }

      // === 夜のコッツナ: P12000 + キズナでBZ整理可能 ===
      if (card.id === 'yoru_no_kottsuna') priority += 10;

      // === イチゴッチ・タンク（クリーチャー面）: P12000 ===
      if (card.id === 'ichigocchi_tank') priority += 12;

      // === メメント守神宮: D2フィールド, ソリティアでは防御効果薄い ===
      if (card.id === 'memento_shrine') {
        // BZ枠を消費するので余裕がある時だけ
        priority += bzCount < 5 ? 5 : -5;
      }

      // === マナブースト呪文（ボント・プラントボ）===
      if (card.id === 'bont_plantbo') {
        // 序盤優先
        if (player.manaZone.length < 6) priority += 18;
        else priority += 5;
      }

      // === ジャンボ・ラパダイス: 手札補充 ===
      if (card.id === 'jumbo_lapadice') {
        if (player.hand.length <= 4) priority += 15;
        else priority += 8;
      }

      return { card, priority };
    });

    scored.sort((a, b) => b.priority - a.priority);

    const best = scored[0];
    if (!best || best.priority < -50) return null;

    const inst = hand.find(h => h.defId === best.card.id);
    return inst?.id ?? null;
  }

  /**
   * ツインパクト呪文面でプレイするか選択
   * イチゴッチ・タンクの場合: コスト2でマナブーストが可能
   */
  chooseToPlayTwinpactAsSpell(
    card: CardDefinition,
    state: GameState,
    playerId: 0 | 1,
  ): boolean {
    const player = state.players[playerId];
    // クリーチャー面（コスト7）で出せない場合は呪文面（コスト2）で出す
    const bzCount = player.battleZone.length;
    if (bzCount >= 7) return true; // BZ満杯なら呪文面一択
    const manaCount = player.manaZone.filter(m => !m.tapped).length;
    if (manaCount < 7) return true; // マナが足りなければ呪文面
    return false; // クリーチャー面優先
  }

  chooseManaToTap(untapped: ManaCard[], cost: number, requiredCivs: Civilization[]): number[] {
    const selected: number[] = [];
    const remaining = [...untapped];

    // 必要文明を優先タップ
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

    // 不足分を単色優先で補充
    remaining.sort((a, b) => {
      const aCivs = CardRegistry.getById(a.definitionId)?.civilizations.length ?? 1;
      const bCivs = CardRegistry.getById(b.definitionId)?.civilizations.length ?? 1;
      return aCivs - bCivs;
    });

    while (selected.length < cost && remaining.length > 0) {
      selected.push(remaining.shift()!.instanceId);
    }

    return selected;
  }

  // ソリティアでは攻撃フェーズなし（ダミー実装）
  chooseAttack(
    _attackers: CreatureInstance[],
    _state: GameState,
    _playerId: 0 | 1,
  ): { attackerInstanceId: number; target: AttackTarget } | null {
    return null;
  }

  chooseBlock(
    _blockers: CreatureInstance[],
    _attacker: CreatureInstance,
    _state: GameState,
    _playerId: 0 | 1,
  ): number | null {
    return null;
  }

  chooseShieldsToBreak(shieldCount: number, breakCount: number): number[] {
    const indices = Array.from({ length: shieldCount }, (_, i) => i);
    return this.rng.shuffle(indices).slice(0, Math.min(breakCount, shieldCount));
  }

  /**
   * ターゲット選択: 墓地からマナへ送るカード等
   * 基本: P12000以上のクリーチャーを優先
   */
  chooseTargets(
    candidates: { instanceId: number; defId: string }[],
    count: number,
    message?: string,
  ): number[] {
    if (candidates.length === 0) return [];

    // マナゾーンから手札に戻す場合: エムラクールを最優先
    if (message?.includes('マナゾーンから手札')) {
      const emrakul = candidates.find(c => c.defId === 'emrakul');
      if (emrakul) return [emrakul.instanceId];
      // 次点: ゲイル
      const gail = candidates.find(c => c.defId === 'gail_vesper');
      if (gail) return [gail.instanceId];
      // 次点: 大型クリーチャー
      const sorted = [...candidates].sort((a, b) => {
        const aDef = CardRegistry.getById(a.defId);
        const bDef = CardRegistry.getById(b.defId);
        return (bDef?.cost ?? 0) - (aDef?.cost ?? 0);
      });
      return sorted.slice(0, count).map(c => c.instanceId);
    }

    // 墓地からマナへ: コストが高いカードをマナへ（エムラクール以外）
    if (message?.includes('墓地からマナ')) {
      const nonEmrakul = candidates.filter(c => c.defId !== 'emrakul');
      const sorted = [...nonEmrakul].sort((a, b) => {
        const aDef = CardRegistry.getById(a.defId);
        const bDef = CardRegistry.getById(b.defId);
        return (bDef?.cost ?? 0) - (aDef?.cost ?? 0);
      });
      return sorted.slice(0, count).map(c => c.instanceId);
    }

    // キズナ（コッツナ）: 余剰P12000をマナに
    if (message?.includes('キズナ')) {
      // コモロキシ, デデカブラ等の余剰P12000を優先
      const sorted = [...candidates].sort((a, b) => {
        const aPriority = ['dedekabra', 'deathmatch_beetle', 'komorokishi'].includes(a.defId) ? 1 : 0;
        const bPriority = ['dedekabra', 'deathmatch_beetle', 'komorokishi'].includes(b.defId) ? 1 : 0;
        return bPriority - aPriority;
      });
      return sorted.slice(0, count).map(c => c.instanceId);
    }

    // デフォルト: コスト降順
    const sorted = [...candidates].sort((a, b) => {
      const aDef = CardRegistry.getById(a.defId);
      const bDef = CardRegistry.getById(b.defId);
      return (bDef?.cost ?? 0) - (aDef?.cost ?? 0);
    });
    return sorted.slice(0, count).map(c => c.instanceId);
  }
}
