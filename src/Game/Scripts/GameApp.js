import * as THREE from 'three';
import { OrbitControls } from '../../Packages/OrbitControls.js';
import { Application } from '../../Engine/Core/Application.js';
import { TerrainManager } from '../../Engine/Terrain/TerrainManager.js';
import { Player } from './Player.js';
export class GameApp extends Application {
    constructor() {
        super();
        
        // 1. Setup Three.js Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x8fc8ff);

        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 15, 20); 

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        document.body.appendChild(this.renderer.domElement);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;

        // 2. Add Lighting
        const ambient = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambient);

        const sun = new THREE.DirectionalLight(0xffffff, 1.0);
        sun.position.set(30, 50, 20);
        sun.castShadow = true;
        this.scene.add(sun);

        // 3. Initialize Engine Systems
        this.terrain = new TerrainManager(this.scene);
        
        // 4. Initialize Gameplay Systems
        this.player = new Player(this.scene, "Hero");

        // Input Registry Map
        this.keys = {};
        window.addEventListener('keydown', (e) => this.keys[e.key.toLowerCase()] = true);
        window.addEventListener('keyup', (e) => this.keys[e.key.toLowerCase()] = false);
        window.addEventListener('resize', () => this.onResize());
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    // Runs every engine update tick
    update(dt) {
        this.controls.update();
        
        // Update player positioning based on keys pressed
        this.player.update(dt, this.keys);
    }

    // Runs every engine frame draw
    render() {
        this.renderer.render(this.scene, this.camera);
    }
}

// Boot up Questify on your local laptop browser!
const game = new GameApp();
game.start();