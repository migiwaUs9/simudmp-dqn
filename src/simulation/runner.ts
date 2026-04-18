import { GameResult } from '../types';
import { runGame } from '../engine/game';
import { AIPlayer } from '../ai/ai-player';
import { HeuristicAI } from '../ai/heuristic-ai';
import { MonteCarloAI } from '../ai/monte-carlo-ai';
import { SeededRandom } from '../utils/random';

export type AIType = 'heuristic' | 'montecarlo';

/** シミュレーション設定 */
export interface SimulationConfig {
  /** 対戦回数 */
  games: number;
  /** 基本シード */
  baseSeed: number;
  /** 詳細ログ */
  verbose: boolean;
  /** プレイヤー1のAIタイプ */
  ai1Type?: AIType;
  /** プレイヤー2のAIタイプ */
  ai2Type?: AIType;
}

function createAI(type: AIType, rng: SeededRandom): AIPlayer {
  switch (type) {
    case 'montecarlo':
      return new MonteCarloAI(rng);
    case 'heuristic':
    default:
      return new HeuristicAI(rng);
  }
}

/**
 * N回のゲームを実行してGameResult配列を返す
 */
export function runSimulation(
  deck1Ids: string[],
  deck2Ids: string[],
  config: SimulationConfig,
): GameResult[] {
  const results: GameResult[] = [];
  const ai1Type = config.ai1Type ?? 'heuristic';
  const ai2Type = config.ai2Type ?? 'heuristic';

  for (let i = 0; i < config.games; i++) {
    // 各ゲームに異なるシードを与える
    const gameSeed = config.baseSeed + i;
    const ai1Rng = new SeededRandom(gameSeed * 1000 + 1);
    const ai2Rng = new SeededRandom(gameSeed * 1000 + 2);

    const ai1 = createAI(ai1Type, ai1Rng);
    const ai2 = createAI(ai2Type, ai2Rng);

    const result = runGame(deck1Ids, deck2Ids, ai1, ai2, {
      seed: gameSeed,
      verbose: config.verbose && i === 0, // 最初の1ゲームだけ詳細ログ
    });

    results.push(result);

    // 進捗表示
    if ((i + 1) % 10 === 0 || i === config.games - 1) {
      const progress = ((i + 1) / config.games * 100).toFixed(0);
      process.stdout.write(`\r  進捗: ${i + 1}/${config.games} (${progress}%)`);
    }
  }

  process.stdout.write('\n');
  return results;
}
