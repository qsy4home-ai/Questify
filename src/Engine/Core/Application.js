// src/Engine/Core/Application.js

export class Application {
    constructor() {
        this.isRunning = false;
        console.log("[Engine Core]: Initialized.");
    }

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        console.log("[Engine Core]: Starting Main Loop...");
        
        // This kicks off the frame loop built into your web browser
        requestAnimationFrame((timestamp) => this.loop(timestamp));
    }

    loop(timestamp) {
        if (!this.isRunning) return;

        // Calculate a basic fixed delta time (around 60 FPS)
        const dt = 0.016; 

        // Run updates and rendering logic
        this.update(dt);
        this.render();

        // Keep the loop going
        requestAnimationFrame((nextTimestamp) => this.loop(nextTimestamp));
    }

    update(dt) {
        // Handled by GameApp.js
    }

    render() {
        // Handled by GameApp.js
    }
}