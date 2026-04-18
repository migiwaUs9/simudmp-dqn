import { GameResult, WinReason } from '../types';

/** シミュレーション統計 */
export interface SimulationStats {
  totalGames: number;
  deck1Wins: number;
  deck2Wins: number;
  deck1WinRate: number;
  deck2WinRate: number;
  confidenceInterval95: { lower: number; upper: number };
  averageTurns: number;
  firstPlayerWinRate: number;
  secondPlayerWinRate: number;
  winReasonBreakdown: Record<string, number>;
}

/** ゲーム結果配列から統計を計算 */
export function calculateStats(results: GameResult[]): SimulationStats {
  const total = results.length;
  if (total === 0) throw new Error('結果がありません');

  const deck1Wins = results.filter(r => r.winner === 0).length;
  const deck2Wins = results.filter(r => r.winner === 1).length;

  const deck1WinRate = deck1Wins / total;

  // 95%信頼区間 (Wilson score interval)
  const z = 1.96;
  const p = deck1WinRate;
  const n = total;
  const denominator = 1 + z * z / n;
  const center = (p + z * z / (2 * n)) / denominator;
  const margin = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / denominator;

  // 先攻/後攻別勝率
  const firstPlayerGames = results.filter(r => r.firstPlayerId === 0);
  const firstPlayerWins = firstPlayerGames.filter(r => r.winner === r.firstPlayerId).length;
  const firstPlayerTotal = results.length; // 全ゲームで先攻が勝った割合
  const firstWins = results.filter(r => r.winner === r.firstPlayerId).length;

  // 平均ターン数
  const averageTurns = results.reduce((sum, r) => sum + r.turns, 0) / total;

  // 勝因内訳
  const winReasonBreakdown: Record<string, number> = {};
  for (const r of results) {
    const reason = r.winReason;
    winReasonBreakdown[reason] = (winReasonBreakdown[reason] ?? 0) + 1;
  }

  return {
    totalGames: total,
    deck1Wins,
    deck2Wins,
    deck1WinRate,
    deck2WinRate: deck2Wins / total,
    confidenceInterval95: {
      lower: Math.max(0, center - margin),
      upper: Math.min(1, center + margin),
    },
    averageTurns,
    firstPlayerWinRate: firstWins / total,
    secondPlayerWinRate: 1 - firstWins / total,
    winReasonBreakdown,
  };
}

/** 統計をフォーマットして文字列で返す */
export function formatStats(stats: SimulationStats, deck1Name: string, deck2Name: string): string {
  const lines: string[] = [];

  lines.push('');
  lines.push('='.repeat(50));
  lines.push('  シミュレーション結果');
  lines.push('='.repeat(50));
  lines.push('');
  lines.push(`対戦回数: ${stats.totalGames}回`);
  lines.push('');
  lines.push(`${deck1Name}: ${stats.deck1Wins}勝 (${(stats.deck1WinRate * 100).toFixed(1)}%)`);
  lines.push(`${deck2Name}: ${stats.deck2Wins}勝 (${(stats.deck2WinRate * 100).toFixed(1)}%)`);
  lines.push('');
  lines.push(`95%信頼区間 (${deck1Name}): ${(stats.confidenceInterval95.lower * 100).toFixed(1)}% 〜 ${(stats.confidenceInterval95.upper * 100).toFixed(1)}%`);
  lines.push('');
  lines.push(`平均ターン数: ${stats.averageTurns.toFixed(1)}ターン`);
  lines.push(`先攻勝率: ${(stats.firstPlayerWinRate * 100).toFixed(1)}%`);
  lines.push(`後攻勝率: ${(stats.secondPlayerWinRate * 100).toFixed(1)}%`);
  lines.push('');
  lines.push('勝因内訳:');
  for (const [reason, count] of Object.entries(stats.winReasonBreakdown)) {
    const label = reason === WinReason.DIRECT_ATTACK ? 'ダイレクトアタック' : 'ライブラリアウト';
    lines.push(`  ${label}: ${count}回 (${(count / stats.totalGames * 100).toFixed(1)}%)`);
  }
  lines.push('');
  lines.push('='.repeat(50));

  return lines.join('\n');
}
