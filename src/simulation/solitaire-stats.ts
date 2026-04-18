import { SolitaireResult } from './solitaire-runner';

/** ソリティア統計の計算と出力 */
export function printSolitaireStats(results: SolitaireResult[], deckName: string): void {
  const n = results.length;
  const achieved = results.filter(r => r.emrakulCount >= 1);
  const double = results.filter(r => r.emrakulCount >= 2);
  const failed = results.filter(r => r.emrakulCount === 0);

  const avgTurn = achieved.length > 0
    ? achieved.reduce((s, r) => s + r.comboTurn, 0) / achieved.length
    : 0;
  const avgEmrakul = results.reduce((s, r) => s + r.emrakulCount, 0) / n;
  const extraTurnRate = results.filter(r => r.hadExtraTurn).length / n;

  // ターン別分布（コンボ成立したゲームのみ）
  const turnDist: Record<number, number> = {};
  for (const r of achieved) {
    turnDist[r.comboTurn] = (turnDist[r.comboTurn] ?? 0) + 1;
  }

  const minTurn = achieved.length > 0 ? Math.min(...achieved.map(r => r.comboTurn)) : 0;
  const maxTurn = achieved.length > 0 ? Math.max(...achieved.map(r => r.comboTurn)) : 0;
  const turns = Object.keys(turnDist).map(Number).sort((a, b) => a - b);

  // 中央値
  const sortedTurns = achieved.map(r => r.comboTurn).sort((a, b) => a - b);
  const medianTurn = sortedTurns.length > 0
    ? sortedTurns[Math.floor(sortedTurns.length / 2)]
    : 0;

  const BAR_MAX = 30;
  const maxCount = Math.max(...Object.values(turnDist), 1);

  let cumulative = 0;

  console.log('\n════════════════════════════════════════════════════');
  console.log(`  ${deckName}`);
  console.log('════════════════════════════════════════════════════');
  console.log(`\n  試行回数: ${n.toLocaleString()}回`);
  console.log(`\n  エムラクール1体以上着地率: ${((achieved.length / n) * 100).toFixed(1)}%`);
  console.log(`  エムラクール2体着地率:     ${((double.length / n) * 100).toFixed(1)}%  ← コンボ最大値`);
  console.log(`  コンボ失敗率（15T打切）:  ${((failed.length / n) * 100).toFixed(1)}%`);
  console.log(`  追加ターン獲得率:          ${(extraTurnRate * 100).toFixed(1)}%`);
  console.log(`  平均エムラクール着地数:    ${avgEmrakul.toFixed(2)}体`);
  console.log('\n  ── コンボ成立ターン分布（1体以上着地） ──\n');
  console.log('  ターン |  %   | 累積% | グラフ');
  console.log('  ──────────────────────────────────────');

  for (const t of turns) {
    const count = turnDist[t] ?? 0;
    cumulative += count;
    const pct = (count / n) * 100;
    const cumPct = (cumulative / n) * 100;
    const barLen = Math.round((count / maxCount) * BAR_MAX);
    const bar = '█'.repeat(barLen);
    console.log(
      `  ${String(t).padStart(5)}T | ${pct.toFixed(1).padStart(4)}% | ${cumPct.toFixed(1).padStart(5)}% | ${bar}`,
    );
  }

  if (achieved.length > 0) {
    console.log('\n  ── サマリー ──\n');
    console.log(`  平均コンボターン: ${avgTurn.toFixed(2)}ターン（着地成功ゲームのみ）`);
    console.log(`  中央値:           ${medianTurn}ターン`);
    console.log(`  最速:             ${minTurn}ターン`);
    console.log(`  最遅:             ${maxTurn}ターン`);
  }

  console.log('\n════════════════════════════════════════════════════\n');
}
