/**
 * AIの学習や報酬に関わるハイパーパラメータを一元管理する設定ファイル
 */
export const RLConfig = {
  // === 学習ループの設定 ===
  train: {
    episodes: 10000, // デフォルト1000
  },

  // === DQNエージェント・ニューラルネットワークの設定 ===
  agent: {
    epsilonInitial: 1.0,     // 最初のデタラメ行動の確率（100%）
    epsilonMin: 0.05,        // 最低限確保するデタラメ行動の確率（5%）
    epsilonDecay: 0.9999,    // デタラメ行動を減らすスピード（元0.9995。1に近いほどゆっくり減る）
    gamma: 0.99,             // 割引率（将来の報酬をどれくらい重視するか）
    learningRate: 0.001,     // 学習率
    batchSize: 64,           // 1回の学習に使う過去の経験の数
    memorySize: 50000,       // 過去の経験を記憶しておく最大数
    updateTargetSteps: 100,  // 何ステップごとにターゲットネットワークを更新するか
  },

  // === 報酬関数（アメとムチ）の設定 ===
  rewards: {
    emrakulSummonFirst: 100,    // 1体目のエムラクール召喚ボーナス
    emrakulSummonSecond: 50,    // 2体目以降のエムラクール召喚ボーナス（1体目の半分）
    gailVesperSummon: 0,     // 中間報酬（不要。AIを怠けさせる原因になるため0）
    p12kInBz: 0,             // 同上
    manaCharge: 0,           // 同上
    turnPenalty: 10,         // 毎ターン10点引かれる（早くコンボを決めないと損をする）
    failurePenalty: 500,     // 15ターン経過でエムラクール0だった時の特大ペナルティ
    maxTurns: 15,            // ゲームの最大ターン数
  }
};
