import { CardRegistry } from './card-registry';
import { basicCards } from './sets/basic';
import { stapleCards } from './sets/staples';
import { TestRedSet } from './sets/test-red';
import { TestBlackSet } from './sets/test-black';
import { GailVesperSet } from './sets/gail-vesper';

let initialized = false;

/** 全カードをレジストリに登録 */
export function initializeCards(): void {
  if (initialized) return;
  CardRegistry.registerAll(basicCards);
  CardRegistry.registerAll(stapleCards);
  CardRegistry.registerAll(TestRedSet);
  CardRegistry.registerAll(TestBlackSet);
  CardRegistry.registerAll(GailVesperSet);
  initialized = true;
}

export { CardRegistry } from './card-registry';
