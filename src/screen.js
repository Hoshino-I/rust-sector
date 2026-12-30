export class Screen {
  constructor() {
    this.overlay = document.querySelector("#screen");
    this.startScreen = document.querySelector("#start-screen");
    this.pauseScreen = document.querySelector("#pause-screen");
    this.gameoverScreen = document.querySelector("#gameover-screen");
    this.hud = document.querySelector("#hud");
    this.crosshair = document.querySelector("#crosshair");
    this.startButton = document.querySelector("#start-button");
    this.resumeButton = document.querySelector("#resume-button");
    this.restartButton = document.querySelector("#restart-button");
    this.ammoPanel = document.querySelector("#ammo-panel");
    this.weaponName = document.querySelector("#weapon-name");
    this.ammoCount = document.querySelector("#ammo-count");
    this.ammoCapacity = document.querySelector("#ammo-capacity");
    this.reloadText = document.querySelector("#reload-text");
    this.reloadProgress = document.querySelector("#reload-progress");
    this.healthValue = document.querySelector("#health-value");
    this.healthFill = document.querySelector("#health-fill");
    this.waveValue = document.querySelector("#wave-value");
    this.waveStatus = document.querySelector("#wave-status");
    this.scoreValue = document.querySelector("#score-value");
    this.countdown = document.querySelector("#wave-countdown");
    this.countdownWave = document.querySelector("#countdown-wave");
    this.countdownValue = document.querySelector("#countdown-value");
    this.finalScore = document.querySelector("#final-score");
    this.highScore = document.querySelector("#high-score");
    this.damageVignette = document.querySelector("#damage-vignette");
    this.damageLevel = 0;
    this.onStart = null;
    this.onResume = null;
    this.onRestart = null;

    this.startButton.addEventListener("click", () => this.onStart?.());
    this.resumeButton.addEventListener("click", () => this.onResume?.());
    this.restartButton.addEventListener("click", () => this.onRestart?.());
  }

  updateWeapon(weapon) {
    if (this.lastWeaponName !== weapon.name) {
      this.weaponName.textContent = weapon.name;
      this.ammoPanel.classList.toggle("is-melee", weapon.isMelee);
      this.crosshair.classList.toggle("is-melee", weapon.isMelee);
      this.lastWeaponName = weapon.name;
      this.lastReloading = undefined;
    }
    if (this.lastAmmo !== weapon.ammo) {
      this.ammoCount.textContent = weapon.isMelee ? "—" : String(weapon.ammo).padStart(2, "0");
      this.ammoPanel.classList.toggle("is-empty", !weapon.isMelee && weapon.ammo === 0);
      this.lastAmmo = weapon.ammo;
    }
    if (this.lastCapacity !== weapon.capacity) {
      this.ammoCapacity.textContent = weapon.isMelee ? "ближний бой" : `/ ${weapon.capacity}`;
      this.lastCapacity = weapon.capacity;
    }
    if (this.lastReloading !== weapon.reloading) {
      this.ammoPanel.classList.toggle("is-reloading", weapon.reloading);
      this.reloadText.innerHTML = weapon.isMelee
        ? "<kbd>ЛКМ</kbd> удар"
        : (weapon.reloading ? "Перезарядка..." : "<kbd>R</kbd> перезарядка");
      this.lastReloading = weapon.reloading;
    }
    this.reloadProgress.style.transform = `scaleX(${weapon.reloadProgress})`;
    this.crosshair.style.setProperty("--spread-scale", (1 + weapon.spreadHeat * 3).toFixed(3));
    this.crosshair.classList.toggle("is-aiming", weapon.aimProgress > 0.65);
  }

  updateCombat(player, robots) {
    if (this.lastHealth !== player.health) {
      this.healthValue.textContent = player.health;
      this.healthFill.style.transform = `scaleX(${player.health / player.maxHealth})`;
      this.healthFill.classList.toggle("is-critical", player.health <= 30);
      this.lastHealth = player.health;
    }
    if (this.lastWave !== robots.wave) {
      this.waveValue.textContent = robots.wave;
      this.lastWave = robots.wave;
    }
    if (this.lastWaveStatus !== robots.statusText) {
      this.waveStatus.textContent = robots.statusText;
      this.lastWaveStatus = robots.statusText;
    }
    if (this.lastScore !== robots.score) {
      this.scoreValue.textContent = String(robots.score).padStart(6, "0");
      this.lastScore = robots.score;
    }
    const waitingForWave = robots.intermission > 0;
    this.countdown.hidden = !waitingForWave;
    if (waitingForWave) {
      const seconds = Math.ceil(robots.intermission);
      if (this.lastCountdown !== seconds || this.lastCountdownWave !== robots.wave) {
        this.countdownWave.textContent = robots.wave;
        this.countdownValue.textContent = seconds;
        this.lastCountdown = seconds;
        this.lastCountdownWave = robots.wave;
      }
    }
  }

  flashDamage() {
    this.damageLevel = 1;
  }

  resetDamage() {
    this.damageLevel = 0;
    this.damageVignette.style.opacity = "0";
  }

  update(deltaTime) {
    this.damageLevel = Math.max(0, this.damageLevel - deltaTime * 1.7);
    this.damageVignette.style.opacity = this.damageLevel.toFixed(3);
  }

  showStart() {
    this.overlay.hidden = false;
    this.startScreen.hidden = false;
    this.pauseScreen.hidden = true;
    this.gameoverScreen.hidden = true;
    this.hud.hidden = true;
    this.crosshair.hidden = true;
  }

  showPause() {
    this.overlay.hidden = false;
    this.startScreen.hidden = true;
    this.pauseScreen.hidden = false;
    this.gameoverScreen.hidden = true;
    this.hud.hidden = false;
    this.crosshair.hidden = true;
    this.resumeButton.focus();
  }

  showRunning() {
    this.overlay.hidden = true;
    this.startScreen.hidden = true;
    this.pauseScreen.hidden = true;
    this.gameoverScreen.hidden = true;
    this.hud.hidden = false;
    this.crosshair.hidden = false;
  }

  showGameOver(score, record) {
    this.finalScore.textContent = score;
    this.highScore.textContent = record;
    this.overlay.hidden = false;
    this.startScreen.hidden = true;
    this.pauseScreen.hidden = true;
    this.gameoverScreen.hidden = false;
    this.hud.hidden = true;
    this.crosshair.hidden = true;
    this.restartButton.focus();
  }
}
