import { GameState, PlayerState } from '../types';
import { CardRegistry } from '../cards';

/** カードIDから日本語名を取得 */
export function cardName(defId: string): string {
  const def = CardRegistry.getById(defId);
  return def ? def.name : defId;
}

/** シンプルなゲームログ */
export class GameLogger {
  private logs: string[] = [];
  private enabled: boolean;

  constructor(enabled: boolean = false) {
    this.enabled = enabled;
  }

  log(message: string): void {
    if (this.enabled) {
      this.logs.push(message);
      console.log(message);
    }
  }

  /** ターンヘッダー + ゾーン情報を出力 */
  turnHeader(turn: number, playerId: 0 | 1, state: GameState): void {
    const p = state.players[playerId];
    const opp = state.players[playerId === 0 ? 1 : 0];

    this.log('');
    this.log(`══════ ターン${turn} プレイヤー${playerId + 1} ══════`);
    this.log(`  P${playerId + 1}: シールド${p.shieldZone.length} | マナ${p.manaZone.length} | 手札${p.hand.length} | 盤面${p.battleZone.length} | 山札${p.deck.length}`);

    // 手札一覧
    if (p.hand.length > 0) {
      const handCards = p.hand.map(c => {
        const def = CardRegistry.getById(c.definitionId);
        return def?.name ?? c.definitionId;
      });
      this.log(`       手札: [${handCards.join(', ')}]`);
    }

    // 盤面のクリーチャー一覧
    if (p.battleZone.length > 0) {
      const creatures = p.battleZone.map(c => {
        const def = CardRegistry.getById(c.definitionId);
        const name = def?.name ?? c.definitionId;
        const power = (def?.power ?? 0) + c.addedPower;
        const status = c.tapped ? '(T)' : '';
        return `${name}${power}${status}`;
      });
      this.log(`       盤面: ${creatures.join(', ')}`);
    }

    this.log(`  P${(playerId === 0 ? 2 : 1)}: シールド${opp.shieldZone.length} | マナ${opp.manaZone.length} | 手札${opp.hand.length} | 盤面${opp.battleZone.length} | 山札${opp.deck.length}`);
    if (opp.hand.length > 0) {
      const handCards = opp.hand.map(c => {
        const def = CardRegistry.getById(c.definitionId);
        return def?.name ?? c.definitionId;
      });
      this.log(`       手札: [${handCards.join(', ')}]`);
    }
    if (opp.battleZone.length > 0) {
      const creatures = opp.battleZone.map(c => {
        const def = CardRegistry.getById(c.definitionId);
        const name = def?.name ?? c.definitionId;
        const power = (def?.power ?? 0) + c.addedPower;
        const status = c.tapped ? '(T)' : '';
        return `${name}${power}${status}`;
      });
      this.log(`       盤面: ${creatures.join(', ')}`);
    }
    this.log('');
  }

  getLogs(): string[] {
    return [...this.logs];
  }

  clear(): void {
    this.logs = [];
  }
}
