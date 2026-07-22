// Game/Scripts/GameManager.js
import { Player } from './Player.js';
import { TerrainManager } from '../../Engine/Terrain/TerrainManager.js';

export class GameManager {
    constructor() {
        // Initialize our basic terrain grid
        this.terrain = new TerrainManager();
        
        // Spawn the player right on top of the ground blocks
        this.player = new Player("Hero");
        this.player.x = 100;
        this.player.y = 400; // Positioned right above the dirt blocks

        this.keys = {};
        window.addEventListener('keydown', (e) => this.keys[e.key.toLowerCase()] = true);
        window.addEventListener('keyup', (e) => this.keys[e.key.toLowerCase()] = false);
    }

    update(dt) {
        this.player.update(dt, this.keys);
    }

    render(ctx) {
        // 1. Draw the terrain background first
        this.terrain.draw(ctx);

        // 2. Draw the player character on top of the terrain
        this.player.draw(ctx);
    }
}