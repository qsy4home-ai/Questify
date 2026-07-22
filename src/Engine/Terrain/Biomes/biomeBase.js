export class BiomeBase {
    constructor(name, minHeight, maxHeight) {
        this.name = name;
        this.minHeight = minHeight; // Lowest valid Y node layer
        this.maxHeight = maxHeight; // Highest valid Y node layer
    }

    // Logic to determine if a resource spawns at this specific node
    // challengeStage: 1 = early game, 2 = mid game, 3 = late game
    determineResource(nodeY, challengeStage) {
        return null; 
    }
}