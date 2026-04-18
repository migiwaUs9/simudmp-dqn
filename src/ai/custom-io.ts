import * as tf from '@tensorflow/tfjs';
import * as fs from 'fs';
import * as path from 'path';

/**
 * node.js環境で @tensorflow/tfjs-node を使わずにファイル保存するためのカスタムIOHandler
 */
export function getCustomIO(dirPath: string): tf.io.IOHandler {
  return {
    save: async (modelArtifacts: tf.io.ModelArtifacts) => {
      if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
      }

      const modelTopologyAndWeightManifest = {
        modelTopology: modelArtifacts.modelTopology,
        format: modelArtifacts.format,
        generatedBy: modelArtifacts.generatedBy,
        convertedBy: modelArtifacts.convertedBy,
        weightsManifest: [{
          paths: ['weights.bin'],
          weights: modelArtifacts.weightSpecs
        }]
      };

      const modelJsonPath = path.join(dirPath, 'model.json');
      const weightsBinPath = path.join(dirPath, 'weights.bin');

      fs.writeFileSync(modelJsonPath, JSON.stringify(modelTopologyAndWeightManifest));

      if (modelArtifacts.weightData) {
        let buf: Buffer;
        if (Array.isArray(modelArtifacts.weightData)) {
          buf = Buffer.concat(modelArtifacts.weightData.map(d => Buffer.from(d)));
        } else {
          buf = Buffer.from(modelArtifacts.weightData);
        }
        fs.writeFileSync(weightsBinPath, buf);
      }

      let dataBytes = 0;
      if (modelArtifacts.weightData) {
        if (Array.isArray(modelArtifacts.weightData)) {
           dataBytes = modelArtifacts.weightData.reduce((acc, d) => acc + d.byteLength, 0);
        } else {
           dataBytes = modelArtifacts.weightData.byteLength;
        }
      }

      return {
        modelArtifactsInfo: {
          dateSaved: new Date(),
          modelTopologyType: 'JSON',
          modelTopologyBytes: JSON.stringify(modelArtifacts.modelTopology).length,
          weightSpecsBytes: JSON.stringify(modelArtifacts.weightSpecs).length,
          weightDataBytes: dataBytes,
        }
      };
    },
    load: async (): Promise<tf.io.ModelArtifacts> => {
      const modelJsonPath = path.join(dirPath, 'model.json');
      const weightsBinPath = path.join(dirPath, 'weights.bin');

      const modelJsonStr = fs.readFileSync(modelJsonPath, 'utf8');
      const modelJson = JSON.parse(modelJsonStr);

      const weightsBuffer = fs.readFileSync(weightsBinPath);
      const weightData = new Uint8Array(weightsBuffer).buffer;

      return {
        modelTopology: modelJson.modelTopology,
        format: modelJson.format,
        generatedBy: modelJson.generatedBy,
        convertedBy: modelJson.convertedBy,
        weightSpecs: modelJson.weightsManifest[0].weights,
        weightData: weightData,
      };
    }
  };
}
