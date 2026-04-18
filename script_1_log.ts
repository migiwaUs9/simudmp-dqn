import { initializeCards } from './src/cards';
import { runGame } from './src/engine/game';
import { HeuristicAI } from './src/ai/heuristic-ai';
import { SeededRandom } from './src/utils/random';
import { parseDeckList, deckListToCardIds } from './src/simulation/deck-parser';
import * as fs from 'fs';

initializeCards();
const gText = fs.readFileSync('data/test-decks/gogogo.txt', 'utf-8');
const dText = fs.readFileSync('data/test-decks/deszark.txt', 'utf-8');
const gIds = deckListToCardIds(parseDeckList(gText, 'gogogo'));
const dIds = deckListToCardIds(parseDeckList(dText, 'deszark'));

// deszark勝利のT3門発動を探す：第12試合(seed=1011) deszark勝利6T
const seed = 1011; 
const rng1 = new SeededRandom(seed * 10 + 1);
const rng2 = new SeededRandom(seed * 10 + 2);
const ai1 = new HeuristicAI(rng1); 
const ai2 = new HeuristicAI(rng2); 

runGame(gIds, dIds, ai1, ai2, {
  seed: seed,
  verbose: true,
  fixedFirstPlayer: 0
});
