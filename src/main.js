import * as THREE from "three";
import { Arena } from "./arena.js";
import { Player } from "./player.js";
import { Screen } from "./screen.js";
import { Robots } from "./robots.js";
import { Weapon } from "./weapon.js";
import { GameAudio } from "./audio.js";

const container = document.querySelector("#game");
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
container.appendChild(renderer.domElement);
scene.add(camera);

const arena = new Arena(scene);
const player = new Player(camera, renderer.domElement, arena);
const robots = new Robots(scene, arena, player);
const weapon = new Weapon(camera, scene, arena, robots);
const screen = new Screen();
const audio = new GameAudio();
const clock = new THREE.Clock();
const highScoreKey = "rustSectorHighScore";
let highScore = Math.max(0, Number.parseInt(localStorage.getItem(highScoreKey), 10) || 0);
let resolutionTime = 0;
let resolutionFrames = 0;
let hasStarted = false;
let gameOver = false;

function startNewGame() {
  audio.unlock();
  hasStarted = true;
  gameOver = false;
  player.reset();
  weapon.reset();
  robots.reset();
  screen.resetDamage();
  player.controls.lock();
}

function finishGame() {
  if (gameOver) {
    return;
  }
  gameOver = true;
  player.clearInput();
  weapon.setTrigger(false);
  weapon.setAiming(false);
  highScore = Math.max(highScore, robots.score);
  localStorage.setItem(highScoreKey, String(highScore));
  if (player.isLocked) {
    document.exitPointerLock();
  }
  screen.showGameOver(robots.score, highScore);
}

screen.onStart = startNewGame;
screen.onRestart = startNewGame;
screen.onResume = () => {
  audio.unlock();
  player.controls.lock();
};

player.onSound = (name, position) => audio.play(name, position);
robots.onSound = (name, position) => audio.play(name, position);
weapon.onSound = (name, position) => audio.play(name, position);

robots.onPlayerHit = () => {
  screen.flashDamage();
  if (player.health <= 0) {
    finishGame();
  }
};

player.controls.addEventListener("lock", () => {
  audio.unlock();
  player.clearInput();
  weapon.setTrigger(false);
  weapon.setAiming(false);
  screen.showRunning();
  clock.getDelta();
});

player.controls.addEventListener("unlock", () => {
  weapon.setTrigger(false);
  weapon.setAiming(false);
  if (!gameOver) {
    audio.suspend();
  }
  if (hasStarted && !gameOver) {
    screen.showPause();
  }
});

renderer.domElement.addEventListener("mousedown", (event) => {
  if (!player.isLocked || gameOver) {
    return;
  }
  if (event.button === 0) {
    weapon.setTrigger(true);
  } else if (event.button === 2) {
    weapon.setAiming(true);
  }
});

renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());

document.addEventListener("mouseup", (event) => {
  if (event.button === 0) {
    weapon.setTrigger(false);
  } else if (event.button === 2) {
    weapon.setAiming(false);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.code === "KeyR" && !event.repeat && player.isLocked && !gameOver) {
    weapon.startReload();
  }
});

let lastWeaponSwitch = 0;
window.addEventListener("wheel", (event) => {
  if (player.isLocked && !gameOver && event.deltaY !== 0) {
    event.preventDefault();
    const now = performance.now();
    if (now - lastWeaponSwitch >= 180) {
      weapon.switchWeapon(event.deltaY > 0 ? 1 : -1);
      lastWeaponSwitch = now;
    }
  }
}, { passive: false });

window.addEventListener("blur", () => {
  weapon.setTrigger(false);
  weapon.setAiming(false);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.addEventListener("visibilitychange", () => {
  player.clearInput();
  weapon.setTrigger(false);
  weapon.setAiming(false);
  clock.getDelta();
  if (document.hidden) {
    audio.suspend();
    if (player.isLocked) {
      document.exitPointerLock();
    }
  }
});

screen.showStart();
screen.updateWeapon(weapon);
screen.updateCombat(player, robots);

renderer.setAnimationLoop(() => {
  const rawDeltaTime = clock.getDelta();
  const deltaTime = Math.min(rawDeltaTime, 0.1);
  resolutionTime += rawDeltaTime;
  resolutionFrames += 1;
  if (resolutionTime >= 2) {
    const fps = resolutionFrames / resolutionTime;
    const pixelRatio = renderer.getPixelRatio();
    const maxPixelRatio = Math.min(window.devicePixelRatio, 1.5);
    if (fps < 45 && pixelRatio > 0.75) {
      renderer.setPixelRatio(Math.max(0.75, pixelRatio - 0.1));
    } else if (fps > 58 && pixelRatio < maxPixelRatio) {
      renderer.setPixelRatio(Math.min(maxPixelRatio, pixelRatio + 0.05));
    }
    resolutionTime = 0;
    resolutionFrames = 0;
  }
  if (player.isLocked && !gameOver) {
    player.update(deltaTime);
    robots.update(deltaTime);
    if (!gameOver) {
      weapon.update(deltaTime);
    }
  }
  arena.update(deltaTime);
  screen.updateWeapon(weapon);
  screen.updateCombat(player, robots);
  screen.update(deltaTime);
  audio.updateListener(camera);
  renderer.render(scene, camera);
});
