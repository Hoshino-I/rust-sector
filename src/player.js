import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";

export class Player {
  constructor(camera, domElement, arena) {
    this.camera = camera;
    this.arena = arena;
    this.controls = new PointerLockControls(camera, domElement);
    this.standingEyeHeight = 1.7;
    this.crouchEyeHeight = 1.05;
    this.eyeHeight = this.standingEyeHeight;
    this.maxHealth = 100;
    this.health = this.maxHealth;
    this.radius = 0.42;
    this.walkSpeed = 4.2;
    this.sprintSpeed = 6.8;
    this.crouchSpeed = 2.2;
    this.crouching = false;
    this.sprinting = false;
    this.stepDistance = 0;
    this.onSound = null;
    this.jumpSpeed = 7.6;
    this.gravity = 16;
    this.verticalVelocity = 0;
    this.grounded = true;
    this.jumpRequested = false;
    this.keys = new Set();
    this.forward = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.bobPhase = 0;
    this.bobOffset = 0;
    this.feetY = 0;

    document.addEventListener("keydown", (event) => {
      this.keys.add(event.code);
      if (this.controls.isLocked && this.isMovementKey(event.code)) {
        event.preventDefault();
      }
      if (event.code === "Space" && this.controls.isLocked && !event.repeat) {
        this.jumpRequested = true;
      }
    });
    document.addEventListener("keyup", (event) => this.keys.delete(event.code));
    window.addEventListener("blur", () => this.clearInput());
    this.controls.addEventListener("unlock", () => this.clearInput());
    this.reset();
  }

  isMovementKey(code) {
    return ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight", "Space"].includes(code);
  }

  get isLocked() {
    return this.controls.isLocked;
  }

  clearInput() {
    this.keys.clear();
    this.jumpRequested = false;
  }

  reset() {
    this.camera.position.copy(this.arena.getSpawnPoint());
    this.camera.rotation.set(0, 0, 0);
    this.bobPhase = 0;
    this.bobOffset = 0;
    this.health = this.maxHealth;
    this.eyeHeight = this.standingEyeHeight;
    this.crouching = false;
    this.sprinting = false;
    this.stepDistance = 0;
    this.feetY = Math.max(0, this.camera.position.y - this.eyeHeight);
    this.verticalVelocity = 0;
    this.grounded = true;
    this.clearInput();
  }

  takeDamage(amount) {
    if (this.health <= 0) {
      return false;
    }
    this.health = Math.max(0, this.health - amount);
    return true;
  }

  canOccupy(x, z, eyeHeight = this.eyeHeight) {
    const headY = this.feetY + eyeHeight;
    for (const collider of this.arena.colliders) {
      if (!this.arena.overlapsFootprint(collider, x, z, this.radius)) {
        continue;
      }
      if (this.feetY < collider.maxY - 0.03 && headY > collider.minY + 0.03) {
        return false;
      }
    }
    return true;
  }

  moveHorizontal(deltaX, deltaZ) {
    const nextX = this.camera.position.x + deltaX;
    if (this.canOccupy(nextX, this.camera.position.z)) {
      this.camera.position.x = nextX;
    }

    const nextZ = this.camera.position.z + deltaZ;
    if (this.canOccupy(this.camera.position.x, nextZ)) {
      this.camera.position.z = nextZ;
    }
  }

  update(deltaTime) {
    if (!this.controls.isLocked) {
      return;
    }

    const forwardInput = Number(this.keys.has("KeyW")) - Number(this.keys.has("KeyS"));
    const rightInput = Number(this.keys.has("KeyD")) - Number(this.keys.has("KeyA"));
    const inputLength = Math.hypot(forwardInput, rightInput);
    let crouchRequested = this.keys.has("ControlLeft") || this.keys.has("ControlRight");
    if (!crouchRequested && !this.canOccupy(this.camera.position.x, this.camera.position.z, this.standingEyeHeight)) {
      crouchRequested = true;
    }
    const targetEyeHeight = crouchRequested ? this.crouchEyeHeight : this.standingEyeHeight;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEyeHeight, 14, deltaTime);
    this.crouching = crouchRequested || this.eyeHeight < this.standingEyeHeight - 0.08;
    const sprinting = !this.crouching && (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"));
    this.sprinting = sprinting;

    if (this.jumpRequested && this.grounded) {
      this.verticalVelocity = this.jumpSpeed;
      this.grounded = false;
    }
    this.jumpRequested = false;

    if (this.grounded) {
      const support = this.arena.getSupportHeight(
        this.camera.position.x,
        this.camera.position.z,
        this.feetY,
        this.radius,
      );
      if (support === null) {
        this.grounded = false;
      } else {
        this.feetY = support;
      }
    }

    if (!this.grounded) {
      const previousFeetY = this.feetY;
      this.verticalVelocity -= this.gravity * deltaTime;
      let nextFeetY = previousFeetY + this.verticalVelocity * deltaTime;

      if (this.verticalVelocity <= 0) {
        const landing = this.arena.getLandingHeight(
          this.camera.position.x,
          this.camera.position.z,
          previousFeetY,
          nextFeetY,
          this.radius,
        );
        if (landing !== null) {
          nextFeetY = landing;
          this.verticalVelocity = 0;
          this.grounded = true;
        }
      } else {
        const ceiling = this.arena.getCeilingHeight(
          this.camera.position.x,
          this.camera.position.z,
          previousFeetY + this.eyeHeight,
          nextFeetY + this.eyeHeight,
          this.radius,
        );
        if (ceiling !== null) {
          nextFeetY = ceiling - this.eyeHeight;
          this.verticalVelocity = 0;
        }
      }
      this.feetY = nextFeetY;
    }

    if (inputLength > 0) {
      this.camera.getWorldDirection(this.forward);
      this.forward.y = 0;
      this.forward.normalize();
      this.right.crossVectors(this.forward, this.camera.up).normalize();

      const speed = this.crouching ? this.crouchSpeed : (sprinting ? this.sprintSpeed : this.walkSpeed);
      const distance = speed * deltaTime / inputLength;
      const deltaX = (this.forward.x * forwardInput + this.right.x * rightInput) * distance;
      const deltaZ = (this.forward.z * forwardInput + this.right.z * rightInput) * distance;
      const previousX = this.camera.position.x;
      const previousZ = this.camera.position.z;
      this.moveHorizontal(deltaX, deltaZ);
      this.stepDistance += Math.hypot(this.camera.position.x - previousX, this.camera.position.z - previousZ);
      const stepLength = this.crouching ? 1.25 : (sprinting ? 1.65 : 1.45);
      if (this.grounded && this.stepDistance >= stepLength) {
        this.stepDistance %= stepLength;
        this.onSound?.(this.crouching ? "crouchStep" : (sprinting ? "runStep" : "step"));
      }
      this.bobPhase += deltaTime * (this.crouching ? 7 : (sprinting ? 13 : 9));
    }

    const bobTarget = this.grounded && inputLength > 0
      ? Math.sin(this.bobPhase) * (this.crouching ? 0.014 : 0.025)
      : 0;
    this.bobOffset = THREE.MathUtils.damp(this.bobOffset, bobTarget, 14, deltaTime);
    this.camera.position.y = this.feetY + this.eyeHeight + this.bobOffset;
  }
}
