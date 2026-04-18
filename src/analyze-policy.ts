import * as tf from '@tensorflow/tfjs';
import * as fs from 'fs';
import { SolitaireRLEnv } from './simulation/rl-env';
import { parseDeckList, deckListToCardIds } from './simulation/deck-parser';
import { initializeCards, CardRegistry } from './cards';
import { DQNAgent } from './ai/dqn-agent';
import { getCardIndex } from './simulation/env-actions';

initializeCards();

async function main() {
  const deckText = fs.readFileSync('data/test-decks/gail-vesper.txt', 'utf-8');
  const deckIds = deckListToCardIds(parseDeckList(deckText));
  const env = new SolitaireRLEnv(deckIds);
  const stateSize = 51;
  const agent = new DQNAgent(stateSize);

  // 学習済みモデルの読み込み
  if (fs.existsSync('./models/dqn-gail-vesper/model.json')) {
    const { getCustomIO } = require('./ai/custom-io');
    agent.model = await tf.loadLayersModel(getCustomIO('./models/dqn-gail-vesper')) as tf.Sequential;
  } else {
    console.log('モデルが見つかりません。学習 (npm run train) を先に実行してください。');
    return;
  }
  agent.epsilon = 0; // 100%最適行動

  // カードIDから名前を取得する逆引き関数
  const getActionName = (actionId: number) => {
    if (actionId === 12) return 'ターン終了(PASS)';
    if (actionId === 13) return 'イチゴッチ・タンク(呪文面でプレイ)';
    // env-actionsのアクションIDからカード名を取得
    const idList = ['emrakul', 'gail_vesper', 'ziek_nachtfalter', 'dedekabra', 'deathmatch_beetle', 'jumbo_lapadice', 'bont_plantbo', 'corenkoko_tank', 'komorokishi', 'memento_shrine', 'yoru_no_kottsuna', 'ichigocchi_tank'];
    const cardId = idList[actionId];
    return CardRegistry.getById(cardId)?.name || `不明(${actionId})`;
  };

  let state = env.reset(1234); // 特定の固定シードで1試合だけ見る
  let done = false;
  let stepCount = 1;

  console.log('\n======================================================');
  console.log('🤖 DQNエージェント 思考プロセス（Q値）分析ログ');
  console.log('======================================================\n');

  while (!done) {
    // 現在の盤面状況（簡易表示）を取得するために生配列にアクセスするのは設計上難しいため、
    // ここではQ値（各行動の期待値）のランキングを表示します。
    
    const validActions = state.validActions;
    
    // モデルに状態を入力し、全アクションのQ値を取得
    const qValuesTensor = agent.model.predict(tf.tensor2d([state.stateVector], [1, stateSize])) as tf.Tensor;
    const qValues = qValuesTensor.dataSync(); // Float32Array

    // 有効なアクションのQ値をスコア化して並び替え
    const actionScores = validActions.map(a => ({
      action: a,
      name: getActionName(a),
      qValue: qValues[a]
    })).sort((a, b) => b.qValue - a.qValue);

    const bestAction = actionScores[0].action;
    
    const phaseName = state.phase === 'MANA_CHARGE' ? '🔷 マナチャージフェーズ' : '⚔️ メインフェーズ';
    console.log(`[Step ${stepCount}] ターン: ${env['turnCount']} | ${phaseName}`);
    console.log(`  🤔 AIの思考（期待値ランキング）:`);
    actionScores.forEach((score, i) => {
      const prefix = i === 0 ? '  👉' : '    ';
      // Q値を小数点1桁までに丸めて見やすくする
      console.log(`${prefix} ${score.qValue.toFixed(1)}点 : ${score.name}`);
    });
    console.log();

    const result = env.step(bestAction);
    state = result.nextState!;
    done = result.done;
    stepCount++;
  }

  console.log(`\n✅ ゲーム終了: エムラクール着地数 = ${env['emrakulCount']}`);
}

main().catch(console.error);
