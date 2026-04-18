import { initializeCards } from './src/cards';
import { runGame } from './src/engine/game';
import { MonteCarloAI } from './src/ai/monte-carlo-ai';
import { HeuristicAI } from './src/ai/heuristic-ai';
import { SeededRandom } from './src/utils/random';
import { parseDeckList, deckListToCardIds } from './src/simulation/deck-parser';
import * as fs from 'fs';

initializeCards();
const gText = fs.readFileSync('data/test-decks/gogogo.txt', 'utf-8');
const dText = fs.readFileSync('data/test-decks/deszark.txt', 'utf-8');
const gIds = deckListToCardIds(parseDeckList(gText, 'gogogo'));
const dIds = deckListToCardIds(parseDeckList(dText, 'deszark'));

console.log('=== モンテカルロAI (deszark) vs ヒューリスティックAI (gogogo) 10戦 ===');

let gogogoWins = 0;
let deszarkWins = 0;
const totalGames = 10;

for (let i = 0; i < totalGames; i++) {
  const seed = 5000 + i;
  const firstPlayer = i < 5 ? 0 : 1; // 0=gogogo先攻, 1=deszark先攻

  // gogogo = HeuristicAI, deszark = MonteCarloAI
  const ai1 = new HeuristicAI(new SeededRandom(seed * 10 + 1));
  const ai2 = new MonteCarloAI(new SeededRandom(seed * 10 + 2), 10, 10); // 軽量設定

  const result = runGame(gIds, dIds, ai1, ai2, { seed, verbose: false, fixedFirstPlayer: firstPlayer as 0 | 1 });
  
  const winnerName = result.winner === 0 ? 'gogogo' : 'deszark';
  const fpName = firstPlayer === 0 ? 'gogogo' : 'deszark';
  console.log(`第${i + 1}試合 (先攻: ${fpName}): ${winnerName} の勝利 (${result.turns}ターン)`);
  
  if (result.winner === 0) gogogoWins++;
  else deszarkWins++;
}

console.log(`\n=== 結果 ===`);
console.log(`gogogo (Heuristic): ${gogogoWins}勝`);
console.log(`deszark (MonteCarlo): ${deszarkWins}勝`);
