import { BiomeBase } from '../biomeBase.js';
import { WORLD_CONFIG } from '../../Logic/worldConfig.js';

export class PlainsBiome extends BiomeBase {
    constructor() {
        // Occupies the lower overworld surface layers
        super('Plains', WORLD_CONFIG.SEA_LEVEL, WORLD_CONFIG.SEA_LEVEL + 200);
    }

    determineResource(nodeY, challengeStage) {
        // Exploration Issue 2: Plains exclusively hold Flint
        // Exploration Issue 1: Basic challenge stage rewards
        if (challengeStage === 1 && Math.random() < 0.05) {
            return 'Flint'; 
        }
        return null;
    }
}