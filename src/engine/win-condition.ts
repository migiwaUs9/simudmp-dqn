import { GameState, WinReason } from '../types';

/** デッキアウトチェック */
export function checkDeckOut(state: GameState): void {
  for (let i = 0; i < 2; i++) {
    if (state.players[i as 0 | 1].deck.length === 0) {
      const opponent = (i === 0 ? 1 : 0) as 0 | 1;
      state.winner = opponent;
      state.winReason = WinReason.DECK_OUT;
    }
  }
}

/** ダイレクトアタック成功時に呼ぶ */
export function declareDirectAttackWin(state: GameState, attackerId: 0 | 1): void {
  state.winner = attackerId;
  state.winReason = WinReason.DIRECT_ATTACK;
}
