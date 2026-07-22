import { BiomeBase } from '../biomeBase.js';
import { WORLD_CONFIG } from '../../Logic/worldConfig.js';

export class TaigaBiome extends BiomeBase {
    constructor() {
        // Occupies higher mountainous overworld layers
        super('Taiga', WORLD_CONFIG.SEA_LEVEL + 100, WORLD_CONFIG.MAX_HEIGHT_UP + WORLD_CONFIG.MAX_DEPTH_DOWN);
    }

    determineResource(nodeY, challengeStage) {
        // Exploration Issue 2: Taiga exclusively holds Lapis
        // Exploration Issue 1: Higher stage requirement for rare tier
        if (challengeStage >= 2 && Math.random() < 0.03) {
            return 'Lapis';
        }
        return null;
    }
}