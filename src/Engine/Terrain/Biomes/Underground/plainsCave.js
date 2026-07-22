import { BiomeBase } from './biomeBase.js';
import { WORLD_CONFIG } from '../Logic/worldConfig.js';

export class CaveBiome extends BiomeBase {
    constructor() {
        // Deep underground, strictly below sea level
        super('Cave', 0, WORLD_CONFIG.SEA_LEVEL - 1);
    }

    determineResource(nodeY, challengeStage) {
        // High risk underground area
        if (challengeStage === 3 && Math.random() < 0.02) {
            return 'DeepCoreOre'; // End game resource example
        }
        return null;
    }
}