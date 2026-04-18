import { initializeCards } from './cards';
import { parseDeckList } from './simulation/deck-parser';
import { runSolitaireN } from './simulation/solitaire-runner';
import { printSolitaireStats } from './simulation/solitaire-stats';
import * as fs from 'fs';
import * as path from 'path';

// カード初期化
initializeCards();

// ─── CLI引数パース ─────────────────────────────
const args = process.argv.slice(2);
const deckFile = args.find(a => !a.startsWith('-')) ?? 'data/test-decks/gail-vesper.txt';
const gamesArg = args.find(a => a.startsWith('-n=') || a.startsWith('--games='));
const seedArg = args.find(a => a.startsWith('-s=') || a.startsWith('--seed='));
const verboseFlag = args.includes('-v') || args.includes('--verbose');

const games = gamesArg ? parseInt(gamesArg.split('=')[1]) : 1000;
const baseSeed = seedArg ? parseInt(seedArg.split('=')[1]) : 42;
// ────────────────────────────────────────────────

// デッキ読み込み
const deckPath = path.resolve(deckFile);
if (!fs.existsSync(deckPath)) {
  console.error(`デッキファイルが見つかりません: ${deckPath}`);
  process.exit(1);
}
const deckText = fs.readFileSync(deckPath, 'utf-8');
const deckList = parseDeckList(deckText);
const deckIds = expandDeckIds(deckList);

console.log(`\n  デッキ: ${deckFile}  (${deckIds.length}枚)`);
console.log(`  試行数: ${games}回  シード: ${baseSeed}  詳細ログ: ${verboseFlag}`);

// シミュレーション実行
console.log('\n  シミュレーション中...');
const results = runSolitaireN(deckIds, {
  games,
  baseSeed,
  verbose: verboseFlag,
  maxTurns: 15,
});

// 統計出力
printSolitaireStats(results, '緑単ゲイルヴェスパー エムラクールコンボ分析');

/** DeckListからカードIDのフラット配列を生成 */
function expandDeckIds(deck: { cards: Map<string, number>; name: string }): string[] {
  const ids: string[] = [];
  for (const [id, count] of deck.cards.entries()) {
    for (let i = 0; i < count; i++) {
      ids.push(id);
    }
  }
  return ids;
}
