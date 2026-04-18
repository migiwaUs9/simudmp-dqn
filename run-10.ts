import { initializeCards } from './src/cards';
import { runGame } from './src/engine/game';
import { HeuristicAI } from './src/ai/heuristic-ai';
import { SeededRandom } from './src/utils/random';
import { calculateStats, formatStats } from './src/simulation/stats';
import * as fs from 'fs';
import { parseDeckList, deckListToCardIds } from './src/simulation/deck-parser';

initializeCards();
const gText = fs.readFileSync('data/test-decks/gogogo.txt', 'utf-8');
const dText = fs.readFileSync('data/test-decks/deszark.txt', 'utf-8');
const gIds = deckListToCardIds(parseDeckList(gText, 'gogogo'));
const dIds = deckListToCardIds(parseDeckList(dText, 'deszark'));

const results = [];
let seed = 1000;

console.log("=== 先後25回ずつのシミュレーション開始 ===");

for (let i = 0; i < 50; i++) {
  const isP1First = i < 25; // 最初25回はgogogo先攻(0)、残り25回はdeszark先攻(1)
  const rng1 = new SeededRandom(seed * 10 + 1);
  const rng2 = new SeededRandom(seed * 10 + 2);
  const ai1 = new HeuristicAI(rng1); // gogogo
  const ai2 = new HeuristicAI(rng2); // deszark

  const result = runGame(gIds, dIds, ai1, ai2, {
    seed: seed,
    verbose: false,
    fixedFirstPlayer: isP1First ? 0 : 1
  });
  
  results.push(result);
  
  const winnerName = result.winner === 0 ? "gogogo" : "deszark";
  console.log(`第${i+1}試合 (先攻: ${isP1First ? 'gogogo' : 'deszark'}): ${winnerName} の勝利 (${result.turns}ターン)`);
  seed++;
}

console.log("\n=== 総合結果 ===");
const stats = calculateStats(results);
// formatStats displays stats considering random first player from logs, 
// so we also just print raw counts.
const gogogoWins = results.filter(r => r.winner === 0).length;
const deszarkWins = results.filter(r => r.winner === 1).length;

console.log(`gogogo の勝利: ${gogogoWins}回`);
console.log(`deszark の勝利: ${deszarkWins}回`);
console.log(`平均ターン数: ${stats.averageTurns.toFixed(1)}`);
