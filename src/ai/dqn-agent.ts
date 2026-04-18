import * as tf from '@tensorflow/tfjs';
import { ReplayBuffer, Transition } from './replay-buffer';
import { ACTION_SPACE_SIZE } from '../simulation/env-actions';
import { RLConfig } from '../config';
import * as fs from 'fs';

export class DQNAgent {
  private stateSize: number;
  private actionSize: number;
  
  public epsilon: number = RLConfig.agent.epsilonInitial;
  public epsilonMin: number = RLConfig.agent.epsilonMin;
  public epsilonDecay: number = RLConfig.agent.epsilonDecay;
  
  public gamma: number = RLConfig.agent.gamma;
  public learningRate: number = RLConfig.agent.learningRate;
  public batchSize: number = RLConfig.agent.batchSize;

  public model: tf.Sequential;
  public targetModel: tf.Sequential;
  public memory: ReplayBuffer;
  
  private updateTargetSteps = RLConfig.agent.updateTargetSteps;
  private stepCount = 0;

  constructor(stateSize: number) {
    this.stateSize = stateSize;
    this.actionSize = ACTION_SPACE_SIZE;
    this.memory = new ReplayBuffer(RLConfig.agent.memorySize);
    
    this.model = this.buildModel();
    this.targetModel = this.buildModel();
    
    // Targetネットワークの重みを同期
    this.updateTargetNetwork();
  }

  private buildModel(): tf.Sequential {
    const model = tf.sequential();
    
    model.add(tf.layers.dense({
      inputShape: [this.stateSize],
      units: 128,
      activation: 'relu'
    }));
    
    model.add(tf.layers.dense({
      units: 64,
      activation: 'relu'
    }));
    
    model.add(tf.layers.dense({
      units: this.actionSize,
      activation: 'linear'
    }));
    
    model.compile({
      optimizer: tf.train.adam(this.learningRate),
      loss: 'meanSquaredError'
    });
    
    return model;
  }

  public updateTargetNetwork(): void {
    const weights = this.model.getWeights();
    const clonedWeights = weights.map(w => w.clone());
    this.targetModel.setWeights(clonedWeights);
  }

  /**
   * 状態を与えて行動を選択（ε-greedy ＋ 有効な行動のみ許可）
   */
  public act(state: number[], validActions: number[]): number {
    if (Math.random() <= this.epsilon) {
      // 探索: 有効なアクションからランダムに選択
      return validActions[Math.floor(Math.random() * validActions.length)];
    }
    
    // 活用: 推論
    return tf.tidy(() => {
      const stateTensor = tf.tensor2d([state], [1, this.stateSize]);
      const qValues = this.model.predict(stateTensor) as tf.Tensor;
      const qArray = qValues.dataSync(); // Float32Array
      
      // 有効なアクションの中で最大Q値を持つものを探す
      let bestAction = validActions[0];
      let bestQ = -Infinity;
      
      for (const action of validActions) {
        if (qArray[action] > bestQ) {
          bestQ = qArray[action];
          bestAction = action;
        }
      }
      return bestAction;
    });
  }

  /**
   * 単一ステップの学習
   */
  public async train(): Promise<number> {
    if (this.memory.size() < this.batchSize) return 0;

    const batch = this.memory.sample(this.batchSize);

    const states = batch.map(t => t.state);
    const actions = batch.map(t => t.action);
    const rewards = batch.map(t => t.reward);
    const nextStates = batch.map(t => t.nextState ?? new Array(this.stateSize).fill(0));
    const dones = batch.map(t => t.done);
    const validActionsBatch = batch.map(t => t.validActions);

    let lossVal = 0;
    
    await tf.tidy(() => {
      const stateTensor = tf.tensor2d(states, [this.batchSize, this.stateSize]);
      const nextStateTensor = tf.tensor2d(nextStates, [this.batchSize, this.stateSize]);
      const rewardTensor = tf.tensor1d(rewards);
      const actionTensor = tf.tensor1d(actions, 'int32');
      
      // Target Q値の計算
      const targetQ = this.targetModel.predict(nextStateTensor) as tf.Tensor;
      // validActions に対応するマスキングは高度なため、ここでは単純に最大値を取る（近似）
      const maxTargetQ = targetQ.max(1); 
      
      // Target = R + gamma * max(Q(s', a'))
      const targetValues = rewardTensor.add(
        maxTargetQ.mul(tf.scalar(this.gamma)).mul(tf.tensor1d(dones.map(d => d ? 0 : 1)))
      );
      
      // 現在の Q値
      const currentQ = this.model.predict(stateTensor) as tf.Tensor;
      
      // 選択したアクションのQ値だけを更新したいので、ワンホットマトリクスを作る
      const actionMask = tf.oneHot(actionTensor, this.actionSize);
      
      // 新しいQ値のターゲットを作る（選択したアクション以外はそのまま）
      const updatedQ = currentQ.mul(tf.scalar(1).sub(actionMask)).add(actionMask.mul(targetValues.expandDims(1)));

      // TFJSのTrainループに渡すための処理だが、fitDatasetなどを使う方がクリーン
      // ここではメモリリークしやすいため、非同期でfitを呼び出すようにする
      tf.keep(stateTensor);
      tf.keep(updatedQ);
    });

    // fitはtidyの外で呼ぶ必要がある（Promiseを返すため）
    const stateTensor = tf.tensor2d(states, [this.batchSize, this.stateSize]);
    const currentQ = this.model.predict(stateTensor) as tf.Tensor;
    const nextStateTensor = tf.tensor2d(nextStates, [this.batchSize, this.stateSize]);
    
    const targetQRaw = this.targetModel.predict(nextStateTensor) as tf.Tensor;
    const targetQArray = targetQRaw.arraySync() as number[][];
    const currentQArray = currentQ.arraySync() as number[][];
    
    const updatedQArray = currentQArray.map((row, i) => {
      const bestTargetQ = dones[i] ? 0 : Math.max(...validActionsBatch[i].map(a => targetQArray[i][a]));
      const target = rewards[i] + this.gamma * bestTargetQ;
      row[actions[i]] = target;
      return row;
    });

    const updatedQTensor = tf.tensor2d(updatedQArray, [this.batchSize, this.actionSize]);
    
    const history = await this.model.fit(stateTensor, updatedQTensor, {
      epochs: 1,
      verbose: 0,
    });
    
    lossVal = history.history.loss[0] as number;

    stateTensor.dispose();
    currentQ.dispose();
    nextStateTensor.dispose();
    targetQRaw.dispose();
    updatedQTensor.dispose();

    if (this.epsilon > this.epsilonMin) {
      this.epsilon *= this.epsilonDecay;
    }
    
    this.stepCount++;
    if (this.stepCount % this.updateTargetSteps === 0) {
      this.updateTargetNetwork();
    }

    return lossVal;
  }
  
  public async save(filePath: string): Promise<void> {
    const { getCustomIO } = require('./custom-io');
    await this.model.save(getCustomIO(filePath));
  }
}
