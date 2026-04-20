import * as fs from 'fs';
import { RLConfig } from './config';
import { trainMain } from './train';
import { evaluateMain } from './evaluate';

// 最適化設定
const OPTIMIZE_ITERATIONS = 5;      // 探索する組み合わせの数
const TRAIN_EPISODES = 50;          // 1回の評価に使う学習エピソード数 (時間がかかるため少なめ)
const EVAL_EPISODES = 20;           // 評価用エピソード数
const TARGET_TURN_MIN = 6;
const TARGET_TURN_MAX = 7;

// 探索するパラメータの範囲
const paramSpace = {
  turnPenalty: [5, 10, 20, 50],
  failurePenalty: [100, 300, 500, 1000],
  epsilonDecay: [0.95, 0.99, 0.999, 0.9999],
  learningRate: [0.01, 0.005, 0.001, 0.0001]
};

// ランダムな要素を取得
function getRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

async function optimize() {
  console.log('=== 緑単ゲイルヴェスパー 自動パラメータ最適化開始 ===');
  console.log(`目標: エムラクール召喚 ${TARGET_TURN_MIN}〜${TARGET_TURN_MAX}ターン`);
  
  let bestParams = null;
  let bestScore = -Infinity; // 目標により近い方がスコアが高い
  const results = [];

  for (let i = 1; i <= OPTIMIZE_ITERATIONS; i++) {
    const params = {
      turnPenalty: getRandom(paramSpace.turnPenalty),
      failurePenalty: getRandom(paramSpace.failurePenalty),
      epsilonDecay: getRandom(paramSpace.epsilonDecay),
      learningRate: getRandom(paramSpace.learningRate),
    };

    console.log(`\n[Iteration ${i}/${OPTIMIZE_ITERATIONS}] パラメータセット:`, params);

    // Configを上書き
    RLConfig.rewards.turnPenalty = params.turnPenalty;
    RLConfig.rewards.failurePenalty = params.failurePenalty;
    RLConfig.agent.epsilonDecay = params.epsilonDecay;
    RLConfig.agent.learningRate = params.learningRate;

    console.log(`訓練を開始します (${TRAIN_EPISODES} エピソード)...`);
    await trainMain(TRAIN_EPISODES);

    console.log(`\n評価を開始します (${EVAL_EPISODES} 回)...`);
    const evalResult = await evaluateMain(EVAL_EPISODES, true);

    console.log(`評価結果 -> 平均ターン: ${evalResult.avgTurn.toFixed(2)}, 成功率: ${(evalResult.successRate * 100).toFixed(1)}%`);

    // スコア計算：6〜7ターンに近く、かつ成功率が高いものを高評価
    // 成功率が0の場合は最低スコア
    let score = -Infinity;
    if (evalResult.successRate > 0) {
      const targetMid = (TARGET_TURN_MIN + TARGET_TURN_MAX) / 2;
      const turnDiff = Math.abs(evalResult.avgTurn - targetMid);
      // 成功率をベースラインとし、ターン数の差で減点する
      score = (evalResult.successRate * 100) - (turnDiff * 10);
    }

    results.push({ params, evalResult, score });

    if (score > bestScore) {
      bestScore = score;
      bestParams = params;
      console.log('  *** ベストスコア更新！ ***');
    }
  }

  console.log('\n=== 自動最適化完了 ===');
  console.log('ベストパラメータ:', bestParams);
  console.log('ベストスコア:', bestScore);
  
  // 最後に最高だったパラメータの情報をJSONとして出力する
  fs.writeFileSync('optimized-params.json', JSON.stringify({ bestParams, bestScore, results }, null, 2), 'utf-8');
  console.log('結果を optimized-params.json に保存しました。');
}

optimize().catch(err => console.error(err));
