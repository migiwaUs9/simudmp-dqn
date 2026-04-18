## プロジェクト: simudmp（デュエルマスターズプレイス バトルシミュレーター）

大会調整用に、2つのデッキリストを入力し、AIが自動で対戦して勝率分析を行うCLIツール。

### 技術スタック
- TypeScript (Node.js) / vitest / シード付きRNG (xoshiro128**)

### ディレクトリ構造
```
src/
├── index.ts           # CLIエントリポイント
├── types/             # enums, card, game-state, effects
├── engine/            # game, zones, mana, combat, win-condition, effect-resolver
├── cards/             # card-registry, sets/basic.ts, sets/staples.ts
├── ai/                # ai-player, heuristic-ai, random-ai, evaluation
├── simulation/        # runner, deck-parser, stats
└── utils/             # logger, random
data/
├── sample-decks/      # fire-darkness.txt, light-nature.txt（旧テスト用）
└── test-decks/        # 赤単ゴゴゴ.txt, 黒単デスザーク.txt + カード情報md
test/engine/           # game, zones, effects テスト (25テスト全通過)
```

### 実装状況 (2026-03-31時点)
- **Phase 1-5 完了**: 基盤、ゲームループ、エフェクトシステム、AI、シミュレーションランナー
- **Phase 6 進行中**: カードプール拡張
- テスト25件全通過、サンプルデッキでのシミュレーション動作確認済み
- 棋譜ログ改善済み（ゾーン情報、日本語カード名、インデント統一）

### 次のタスク
- test-decks/の赤単ゴゴゴ・黒単デスザークのカードを実装する
- 新メカニズムの実装が必要: G・G・G、マスターB・A・D、マスターG・G・G、無月の門、NEO進化、ツインパクト、パワーマイナス、墓地召喚、コスト軽減、パワーアタッカー等
