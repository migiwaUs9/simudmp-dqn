import { SolitaireRLEnv } from './simulation/rl-env';
import { parseDeckList, deckListToCardIds } from './simulation/deck-parser';
import { initializeCards } from './cards';
import * as fs from 'fs';

initializeCards();

const deckText = fs.readFileSync('data/test-decks/gail-vesper.txt', 'utf-8');
const deckIds = deckListToCardIds(parseDeckList(deckText));

const env = new SolitaireRLEnv(deckIds);
let state = env.reset(42);

let steps = 0;
while (true) {
  // ランダムな有効アクションを選択
  const valid = state.validActions;
  const action = valid[Math.floor(Math.random() * valid.length)];
  
  const result = env.step(action);
  steps++;
  
  if (result.done) {
    console.log(`\n終了！ ターン=${result.turn}, エムラクール=${result.emrakulCount}, 報酬=${result.reward}, 合計ステップ=${steps}`);
    break;
  } else {
    state = result.nextState!;
  }
}
