import { SolitaireRLEnv } from './simulation/rl-env';
import { parseDeckList, deckListToCardIds } from './simulation/deck-parser';
import { initializeCards } from './cards';
import { DQNAgent } from './ai/dqn-agent';
import * as fs from 'fs';
import { RLConfig } from './config';

initializeCards();

export async function trainMain(episodesOverride?: number) {
  const deckText = fs.readFileSync('data/test-decks/gail-vesper.txt', 'utf-8');
  const deckIds = deckListToCardIds(parseDeckList(deckText));

  const env = new SolitaireRLEnv(deckIds);
  const stateSize = 51; // env-state.ts
  const agent = new DQNAgent(stateSize);

  const episodes = episodesOverride || RLConfig.train.episodes;
  let totalDnnLoss = 0;
  let trainSteps = 0;

  console.log(`\n=== 緑単ゲイルヴェスパー DQN 訓練開始 ===\n`);

  for (let e = 1; e <= episodes; e++) {
    let state = env.reset(e);
    let episodeReward = 0;
    let done = false;
    let steps = 0;
    let finalTurn = 0;
    let finalEmrakul = 0;

    while (!done) {
      const action = agent.act(state.stateVector, state.validActions);
      const result = env.step(action);

      agent.memory.add({
        state: state.stateVector,
        action,
        reward: result.reward,
        nextState: result.nextState?.stateVector ?? null,
        done: result.done,
        validActions: result.nextState?.validActions ?? []
      });

      episodeReward += result.reward;
      finalTurn = result.turn;
      finalEmrakul = result.emrakulCount;

      state = result.nextState!;
      done = result.done;
      steps++;

      // 毎ステップ学習
      const loss = await agent.train();
      if (loss > 0) {
        totalDnnLoss += loss;
        trainSteps++;
      }
    }

    if (e % 10 === 0) {
      const avgLoss = trainSteps > 0 ? (totalDnnLoss / trainSteps).toFixed(4) : '0';
      console.log(`Episode: ${String(e).padStart(4)} | Reward: ${String(episodeReward).padStart(5)} | Steps: ${String(steps).padStart(3)} | Turn: ${finalTurn} | Emrakul: ${finalEmrakul} | Epsilon: ${agent.epsilon.toFixed(4)} | Loss: ${avgLoss}`);
      totalDnnLoss = 0;
      trainSteps = 0;
    }
  }

  // モデル保存
  if (!fs.existsSync('models')) fs.mkdirSync('models');
  await agent.save('./models/dqn-gail-vesper');
  console.log('\n=== 学習完了＆モデル保存完了 ===\n');
}

if (require.main === module) {
  trainMain().catch(err => {
    console.error('Fatal Error:', err);
  });
}
