# モンテカルロAIの実装計画

## 概要
ヒューリスティック（ルールベース）のAIから、**モンテカルロ法**に基づく勝率最大化AIへ移行する。
各判断ポイント（マナチャージ・カードプレイ・攻撃先）で、候補ごとに「その行動を取った後のゲームをランダムに最後まで回す（プレイアウト）」シミュレーションを複数回行い、**勝率が最も高い行動を選択**する。

## アーキテクチャ

```mermaid
flowchart TD
    A["判断ポイント\n(マナチャージ/プレイ/攻撃)"] --> B["候補行動をリストアップ"]
    B --> C["各候補について:\nGameStateをコピー → 行動を適用"]
    C --> D["プレイアウト x N回\nコピーを使ってランダムに最後まで実行"]
    D --> E["勝率を集計"]
    E --> F["勝率が最大の行動を選択"]
```

## Proposed Changes

### Engine（ゲーム状態のコピー機構）

#### [NEW] [deep-copy.ts](file:///c:/Users/taich/simudmp/src/engine/deep-copy.ts)
- `deepCopyGameState(state: GameState): GameState` を実装
- PlayerState, CardInstance, CreatureInstance, ManaCard の全フィールドを再帰的にコピー
- シリアライズ不可の関数参照は含まないため、`structuredClone` または手動コピーで対応

### AI（新AIクラス）

#### [NEW] [monte-carlo-ai.ts](file:///c:/Users/taich/simudmp/src/ai/monte-carlo-ai.ts)
`MonteCarloAI` クラスを新規作成。[AIPlayer](file:///c:/Users/taich/simudmp/src/ai/ai-player.ts#5-27) インターフェースを実装。

**設定パラメータ:**
- `playoutsPerAction`: 各候補行動あたりのプレイアウト回数（デフォルト: 20）
- `maxPlayoutTurns`: プレイアウトの最大ターン数（デフォルト: 15）

**各メソッドのロジック:**

| メソッド | ロジック |
|---|---|
| [chooseManaCharge](file:///c:/Users/taich/simudmp/src/ai/ai-player.ts#6-8) | 「各手札をチャージ」「チャージしない」の候補に対しプレイアウト→勝率最大を選択 |
| [chooseCardToPlay](file:///c:/Users/taich/simudmp/src/ai/ai-player.ts#9-11) | 「各プレイ可能カード」「何もプレイしない」の候補に対しプレイアウト→勝率最大を選択 |
| [chooseAttack](file:///c:/Users/taich/simudmp/src/ai/heuristic-ai.ts#219-283) | 「各攻撃先（プレイヤー/各クリーチャー）」「攻撃終了」の候補に対しプレイアウト→勝率最大を選択 |
| [chooseBlock](file:///c:/Users/taich/simudmp/src/ai/ai-player.ts#18-20) | 「各ブロッカーでブロック」「ブロックしない」の候補に対しプレイアウト→勝率最大を選択 |
| [chooseManaToTap](file:///c:/Users/taich/simudmp/src/ai/heuristic-ai.ts#189-218) | ヒューリスティックAIと同じ（マナ選択は勝率に影響しにくいため） |
| [chooseShieldsToBreak](file:///c:/Users/taich/simudmp/src/ai/ai-player.ts#21-23) | ランダム（非公開情報のため） |
| [chooseTargets](file:///c:/Users/taich/simudmp/src/ai/ai-player.ts#24-26) | 候補が少ないので全パターンプレイアウト or ヒューリスティック併用 |

**プレイアウト関数:**
- `runPlayout(state: GameState, playerId): boolean` 
- コピーされた状態を受け取り、既存の [HeuristicAI](file:///c:/Users/taich/simudmp/src/ai/heuristic-ai.ts#14-340) を使ってゲームを最後まで実行
- 指定プレイヤーが勝ったら `true` を返す

## パフォーマンス考慮

> [!IMPORTANT]
> プレイアウト回数 × 候補数 分のゲームを最後まで回す必要があるため、実行時間が大幅に増加する。
> デフォルト（20プレイアウト × 約5候補 = 100ゲーム/判断ポイント）で、50回対戦の実行に数分かかる可能性がある。

対策:
- プレイアウト内では `verbose: false` を徹底
- `maxPlayoutTurns` で長い試合を打ち切り（打ち切り時は盤面評価で勝敗推定）
- 候補数が多い場合はヒューリスティックで上位N個に絞ってからプレイアウト

## Verification Plan

### Automated Tests
- MonteCarloAI を使った1回のシミュレーションが正常に完走するか確認
- 50回シミュレーションで勝率がヒューリスティックAI比で改善するか確認

### Manual Verification
- 手札情報付きログを確認し、ヒューリスティックでは見逃していた最適手（盤面6点溜めてから殴る等）をMCが選べているか検証
