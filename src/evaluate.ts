import * as tf from '@tensorflow/tfjs';
import { SolitaireRLEnv, StepResult } from './simulation/rl-env';
import { parseDeckList, deckListToCardIds } from './simulation/deck-parser';
import { initializeCards } from './cards';
import { DQNAgent } from './ai/dqn-agent';
import { printSolitaireStats } from './simulation/solitaire-stats';
import { SolitaireResult } from './simulation/solitaire-runner';
import * as fs from 'fs';

initializeCards();

export async function evaluateMain(episodesOverride?: number, silent = false) {
  const deckText = fs.readFileSync('data/test-decks/gail-vesper.txt', 'utf-8');
  const deckIds = deckListToCardIds(parseDeckList(deckText));

  const env = new SolitaireRLEnv(deckIds);
  const stateSize = 51;
  const agent = new DQNAgent(stateSize);
  
  if (fs.existsSync('./models/dqn-gail-vesper/model.json')) {
    console.log('Loading saved model...');
    const { getCustomIO } = require('./ai/custom-io');
    agent.model = await tf.loadLayersModel(getCustomIO('./models/dqn-gail-vesper')) as tf.Sequential;
  } else {
    console.log('No saved model found, running with random/initial weights.');
  }

  // 評価時は探索(epsilon)をゼロにする
  agent.epsilon = 0;

  const episodes = episodesOverride || 1000;
  const results: SolitaireResult[] = [];

  if (!silent) console.log(`\n=== 緑単ゲイルヴェスパー DQN 評価テスト (${episodes}回) ===\n`);

  for (let e = 1; e <= episodes; e++) {
    let state = env.reset(e + 10000); // 訓練時と違うシード
    let done = false;
    let finalResult: StepResult | null = null;
    let turnHistory: number[] = [];
    let p12kCountHistory: number[] = [];

    while (!done) {
      const action = agent.act(state.stateVector, state.validActions);
      const result = env.step(action);
      
      finalResult = result;
      state = result.nextState!;
      done = result.done;
    }

    if (finalResult) {
      results.push({
        comboTurn: finalResult.emrakulCount > 0 ? finalResult.turn : 0,
        emrakulCount: finalResult.emrakulCount,
        totalTurns: finalResult.turn,
        hadExtraTurn: finalResult.emrakulCount >= 1, // 近似（今回は簡易的に）
        p12kHistory: [] // ここでは省略
      });
    }

    if (e % 100 === 0) {
      process.stdout.write(`\r  進捗: ${e}/${episodes} (${((e/episodes)*100).toFixed(0)}%)`);
    }
  }
  console.log();

  if (!silent) printSolitaireStats(results, '緑単ゲイルヴェスパー DQN (Epsilon=0.0) 分析');
  
  const achieved = results.filter(r => r.emrakulCount >= 1);
  const avgTurn = achieved.length > 0 ? achieved.reduce((s, r) => s + r.comboTurn, 0) / achieved.length : 999;
  return { avgTurn, successRate: achieved.length / episodes };
}

if (require.main === module) {
  evaluateMain(1000, false).catch(console.error);
}
