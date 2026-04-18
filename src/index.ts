import * as fs from 'fs';
import * as path from 'path';
import { initializeCards, CardRegistry } from './cards';
import { parseDeckList, deckListToCardIds, checkMissingCards } from './simulation/deck-parser';
import { runSimulation, AIType } from './simulation/runner';
import { calculateStats, formatStats } from './simulation/stats';

function printUsage(): void {
  console.log(`
デュエルマスターズプレイス バトルシミュレーター (simudmp)

使い方:
  npx ts-node src/index.ts <deck1.txt> <deck2.txt> [オプション]

オプション:
  -n, --games <数>    対戦回数 (デフォルト: 100)
  -s, --seed <数>     乱数シード (デフォルト: 42)
  -v, --verbose       詳細ログ出力
  --mc1               プレイヤー1にモンテカルロAIを使用
  --mc2               プレイヤー2にモンテカルロAIを使用
  --check             未実装カードチェックのみ
  -h, --help          ヘルプ表示

デッキリストフォーマット:
  4x カード名
  4 カード名
  カード名 x4
  # コメント行
  `);
}

function main(): void {
  const args = process.argv.slice(2);

  if (args.includes('-h') || args.includes('--help') || args.length === 0) {
    printUsage();
    return;
  }

  // カード初期化
  initializeCards();

  // 引数パース
  let games = 100;
  let seed = 42;
  let verbose = false;
  let checkOnly = false;
  let ai1Type: AIType = 'heuristic';
  let ai2Type: AIType = 'heuristic';
  const deckFiles: string[] = [];

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '-n':
      case '--games':
        games = parseInt(args[++i], 10);
        break;
      case '-s':
      case '--seed':
        seed = parseInt(args[++i], 10);
        break;
      case '-v':
      case '--verbose':
        verbose = true;
        break;
      case '--mc1':
        ai1Type = 'montecarlo';
        break;
      case '--mc2':
        ai2Type = 'montecarlo';
        break;
      case '--check':
        checkOnly = true;
        break;
      default:
        if (!args[i].startsWith('-')) {
          deckFiles.push(args[i]);
        }
    }
  }

  if (deckFiles.length !== 2) {
    console.error('エラー: デッキリストファイルを2つ指定してください');
    printUsage();
    process.exit(1);
  }

  // デッキファイル読み込み
  const deck1Text = fs.readFileSync(deckFiles[0], 'utf-8');
  const deck2Text = fs.readFileSync(deckFiles[1], 'utf-8');
  const deck1Name = path.basename(deckFiles[0], path.extname(deckFiles[0]));
  const deck2Name = path.basename(deckFiles[1], path.extname(deckFiles[1]));

  // 未実装カードチェック
  const missing1 = checkMissingCards(deck1Text);
  const missing2 = checkMissingCards(deck2Text);

  if (missing1.length > 0 || missing2.length > 0) {
    console.error('\n未実装カードが見つかりました:');
    if (missing1.length > 0) {
      console.error(`\n${deck1Name}:`);
      for (const name of missing1) console.error(`  - ${name}`);
    }
    if (missing2.length > 0) {
      console.error(`\n${deck2Name}:`);
      for (const name of missing2) console.error(`  - ${name}`);
    }
    console.error('\nこれらのカードを実装してから再実行してください。');
    process.exit(1);
  }

  if (checkOnly) {
    console.log('全カードが実装済みです。');
    return;
  }

  // デッキパース
  let deck1Ids: string[];
  let deck2Ids: string[];
  try {
    const deck1 = parseDeckList(deck1Text, deck1Name);
    const deck2 = parseDeckList(deck2Text, deck2Name);
    deck1Ids = deckListToCardIds(deck1);
    deck2Ids = deckListToCardIds(deck2);
  } catch (e) {
    console.error(`デッキパースエラー: ${(e as Error).message}`);
    process.exit(1);
  }

  const ai1Label = ai1Type === 'montecarlo' ? '[MC]' : '[Heu]';
  const ai2Label = ai2Type === 'montecarlo' ? '[MC]' : '[Heu]';
  console.log(`\n${deck1Name}${ai1Label} vs ${deck2Name}${ai2Label}`);
  console.log(`${games}回対戦開始 (シード: ${seed})\n`);

  // シミュレーション実行
  const results = runSimulation(deck1Ids, deck2Ids, { games, baseSeed: seed, verbose, ai1Type, ai2Type });

  // 統計計算・表示
  const stats = calculateStats(results);
  console.log(formatStats(stats, deck1Name, deck2Name));
}

main();
