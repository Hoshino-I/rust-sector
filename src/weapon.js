import * as THREE from "three";

export class Weapon {
  constructor(camera, scene, arena, robots) {
    this.camera = camera;
    this.arena = arena;
    this.robots = robots;
    this.onSound = null;
    this.slots = [
      {
        name: "Нож",
        melee: true,
        automatic: false,
        fireInterval: 0.5,
        range: 2.2,
        capacity: 0,
        ammo: null,
        reloadDuration: 0,
        maxSpread: 0,
        heatPerShot: 0,
        basePosition: new THREE.Vector3(0.32, -0.3, -0.45),
        scale: 0.85,
      },
      {
        name: "Пистолет P-12",
        melee: false,
        automatic: false,
        fireInterval: 0.25,
        range: 80,
        capacity: 12,
        ammo: 12,
        reloadDuration: 1.2,
        maxSpread: 0.02,
        heatPerShot: 0.14,
        pitchBase: 0.004,
        pitchHeat: 0.003,
        yawBase: 0.001,
        yawHeat: 0.0015,
        basePosition: new THREE.Vector3(0.28, -0.25, -0.5),
        scale: 0.84,
      },
      {
        name: "Автомат А-30",
        melee: false,
        automatic: true,
        fireInterval: 0.125,
        range: 80,
        capacity: 30,
        ammo: 30,
        reloadDuration: 1.5,
        maxSpread: 0.04,
        heatPerShot: 0.085,
        pitchBase: 0.006,
        pitchHeat: 0.006,
        yawBase: 0.0015,
        yawHeat: 0.003,
        basePosition: new THREE.Vector3(0.29, -0.24, -0.52),
        aimPosition: new THREE.Vector3(0, -0.117, -0.48),
        scale: 0.78,
      },
    ];
    this.currentIndex = 2;
    this.reloadRemaining = 0;
    this.reloading = false;
    this.cooldown = 0;
    this.triggerHeld = false;
    this.recoil = 0;
    this.spreadHeat = 0;
    this.burstDirection = 1;
    this.cameraRecoilPitch = 0;
    this.cameraRecoilYaw = 0;
    this.aiming = false;
    this.aimProgress = 0;
    this.baseFov = camera.fov;
    this.aimedFov = 50;
    this.spreadRight = new THREE.Vector3();
    this.spreadUp = new THREE.Vector3();
    this.flashTime = 0;
    this.decals = [];
    this.tracers = [];
    this.raycaster = new THREE.Raycaster();
    this.center = new THREE.Vector2(0, 0);
    this.effectsRoot = new THREE.Group();
    scene.add(this.effectsRoot);

    this.viewModel = new THREE.Group();
    this.basePosition = new THREE.Vector3();
    camera.add(this.viewModel);
    this.weaponModels = [];
    this.muzzles = [];
    this.muzzleFlashes = [];
    this.muzzleLights = [];

    const viewLight = new THREE.PointLight(0xc4ddd2, 2.2, 3, 2);
    viewLight.position.set(-0.25, 0.35, 0.15);
    camera.add(viewLight);

    this.buildViewModels();
    this.applySlot();
    this.decalGeometry = new THREE.CircleGeometry(0.065, 14);
    this.tracerGeometry = new THREE.CylinderGeometry(0.004, 0.009, 1, 6);
  }

  get reloadProgress() {
    if (!this.reloading) {
      return 0;
    }
    return THREE.MathUtils.clamp(1 - this.reloadRemaining / this.reloadDuration, 0, 1);
  }

  buildViewModels() {
    const materials = {
      body: new THREE.MeshStandardMaterial({
        color: 0x53615a,
        roughness: 0.38,
        metalness: 0.82,
        emissive: 0x24362e,
        emissiveIntensity: 0.7,
      }),
      dark: new THREE.MeshStandardMaterial({
        color: 0x29332f,
        roughness: 0.5,
        metalness: 0.72,
        emissive: 0x101c17,
        emissiveIntensity: 0.6,
      }),
      accent: new THREE.MeshStandardMaterial({
        color: 0xb8833d,
        roughness: 0.42,
        metalness: 0.65,
        emissive: 0x5c3212,
        emissiveIntensity: 0.45,
      }),
      cell: new THREE.MeshStandardMaterial({
        color: 0x8fc6b0,
        emissive: 0x4baf87,
        emissiveIntensity: 1.8,
        roughness: 0.3,
      }),
      blade: new THREE.MeshStandardMaterial({
        color: 0xaebdb8,
        roughness: 0.24,
        metalness: 0.94,
        emissive: 0x26332f,
        emissiveIntensity: 0.5,
      }),
    };

    const knife = new THREE.Group();
    this.addPart(knife, new THREE.BoxGeometry(0.09, 0.12, 0.3), materials.dark, [0, -0.08, 0.06]);
    this.addPart(knife, new THREE.BoxGeometry(0.2, 0.05, 0.08), materials.accent, [0, 0, -0.12]);
    this.addPart(knife, new THREE.BoxGeometry(0.075, 0.035, 0.5), materials.blade, [0, 0.03, -0.4]);
    this.addPart(
      knife,
      new THREE.ConeGeometry(0.055, 0.18, 4),
      materials.blade,
      [0, 0.03, -0.74],
      [-Math.PI / 2, 0, 0],
    );
    this.weaponModels.push(knife);

    const pistol = new THREE.Group();
    this.addPart(pistol, new THREE.BoxGeometry(0.16, 0.15, 0.34), materials.body, [0, 0, -0.1]);
    this.addPart(pistol, new THREE.BoxGeometry(0.12, 0.055, 0.3), materials.dark, [0, 0.1, -0.12]);
    this.addPart(pistol, new THREE.BoxGeometry(0.11, 0.25, 0.13), materials.dark, [0, -0.17, 0.025], [-0.15, 0, 0]);
    this.addPart(pistol, new THREE.BoxGeometry(0.17, 0.035, 0.16), materials.accent, [0, -0.025, -0.11]);
    this.addPart(pistol, new THREE.BoxGeometry(0.025, 0.055, 0.1), materials.cell, [0.09, 0.01, -0.08]);
    this.addPart(
      pistol,
      new THREE.CylinderGeometry(0.038, 0.043, 0.3, 12),
      materials.dark,
      [0, 0.02, -0.38],
      [Math.PI / 2, 0, 0],
    );
    this.weaponModels.push(pistol);

    const rifle = new THREE.Group();
    this.addPart(rifle, new THREE.BoxGeometry(0.18, 0.17, 0.48), materials.body, [0, 0, -0.12]);
    this.addPart(rifle, new THREE.BoxGeometry(0.12, 0.07, 0.34), materials.dark, [0, 0.11, -0.17]);
    this.addPart(rifle, new THREE.BoxGeometry(0.195, 0.045, 0.24), materials.accent, [0, -0.025, -0.19]);
    this.addPart(rifle, new THREE.BoxGeometry(0.11, 0.27, 0.14), materials.dark, [0, -0.19, 0.015], [-0.18, 0, 0]);
    this.addPart(rifle, new THREE.BoxGeometry(0.035, 0.075, 0.19), materials.cell, [0.102, 0.005, -0.12]);
    this.addPart(rifle, new THREE.TorusGeometry(0.065, 0.012, 8, 16), materials.dark, [0, 0.15, -0.26]);
    this.addPart(rifle, new THREE.BoxGeometry(0.018, 0.09, 0.025), materials.dark, [0, 0.09, -0.65]);
    this.addPart(
      rifle,
      new THREE.CylinderGeometry(0.047, 0.055, 0.48, 12),
      materials.dark,
      [0, 0.02, -0.5],
      [Math.PI / 2, 0, 0],
    );
    this.addPart(rifle, new THREE.TorusGeometry(0.058, 0.014, 8, 16), materials.accent, [0, 0.02, -0.735]);
    this.weaponModels.push(rifle);

    for (const model of this.weaponModels) {
      this.viewModel.add(model);
    }
    this.addMuzzle(1, pistol, [0, 0.02, -0.55]);
    this.addMuzzle(2, rifle, [0, 0.02, -0.76]);
  }

  addPart(group, geometry, material, position, rotation = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  addMuzzle(index, parent, position) {
    const muzzle = new THREE.Object3D();
    muzzle.position.set(...position);
    parent.add(muzzle);

    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffc46b,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    flash.scale.set(1, 1, 1.8);
    flash.visible = false;
    muzzle.add(flash);

    const light = new THREE.PointLight(0xffa64e, 0, 3.5, 2);
    light.visible = false;
    muzzle.add(light);
    this.muzzles[index] = muzzle;
    this.muzzleFlashes[index] = flash;
    this.muzzleLights[index] = light;
  }

  applySlot() {
    const slot = this.slots[this.currentIndex];
    this.name = slot.name;
    this.isMelee = slot.melee;
    this.automatic = slot.automatic;
    this.fireInterval = slot.fireInterval;
    this.range = slot.range;
    this.capacity = slot.capacity;
    this.ammo = slot.ammo;
    this.reloadDuration = slot.reloadDuration;
    this.maxSpread = slot.maxSpread;
    this.basePosition.copy(slot.basePosition);
    this.viewModel.position.copy(this.basePosition);
    this.viewModel.scale.setScalar(slot.scale);
    this.viewModel.rotation.set(0, 0, 0);

    this.weaponModels.forEach((model, index) => {
      model.visible = index === this.currentIndex;
    });
    this.muzzleFlashes.forEach((flash) => {
      if (flash) flash.visible = false;
    });
    this.muzzleLights.forEach((light) => {
      if (light) light.visible = false;
    });
    this.muzzle = this.muzzles[this.currentIndex] ?? null;
    this.muzzleFlash = this.muzzleFlashes[this.currentIndex] ?? null;
    this.muzzleLight = this.muzzleLights[this.currentIndex] ?? null;
  }

  setAiming(aiming) {
    this.aiming = aiming && this.currentIndex === 2;
  }

  switchWeapon(direction) {
    this.slots[this.currentIndex].ammo = this.ammo;
    this.setTrigger(false);
    this.setAiming(false);
    this.reloading = false;
    this.reloadRemaining = 0;
    this.spreadHeat = 0;
    this.cooldown = 0.12;
    this.recoil = 0;
    this.flashTime = 0;
    this.currentIndex = (this.currentIndex + direction + this.slots.length) % this.slots.length;
    this.applySlot();
  }

  setTrigger(held) {
    const started = held && !this.triggerHeld;
    this.triggerHeld = held;
    if (started) {
      this.burstDirection = Math.random() < 0.5 ? -1 : 1;
      this.fire();
    }
  }

  startReload() {
    if (this.isMelee || this.reloading || this.ammo === this.capacity) {
      return false;
    }

    this.reloading = true;
    this.reloadRemaining = this.reloadDuration;
    this.setAiming(false);
    this.onSound?.("reloadStart");
    return true;
  }

  update(deltaTime) {
    this.cooldown = Math.max(0, this.cooldown - deltaTime);
    this.aimProgress = THREE.MathUtils.damp(this.aimProgress, this.aiming ? 1 : 0, 14, deltaTime);
    const fov = THREE.MathUtils.lerp(this.baseFov, this.aimedFov, this.aimProgress);
    if (Math.abs(this.camera.fov - fov) > 0.001) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    if (this.reloading) {
      this.reloadRemaining = Math.max(0, this.reloadRemaining - deltaTime);
      if (this.reloadRemaining === 0) {
        this.reloading = false;
        this.ammo = this.capacity;
        this.onSound?.("reloadEnd");
      }
    }

    const spreadRecovery = this.reloading ? 1.4 : (this.triggerHeld ? 0 : 0.85);
    this.spreadHeat = Math.max(0, this.spreadHeat - spreadRecovery * deltaTime);
    this.recoverCamera(deltaTime);

    if (this.triggerHeld && this.automatic) {
      this.fire();
    }

    this.recoil = THREE.MathUtils.damp(this.recoil, 0, 18, deltaTime);
    const reloadArc = this.reloading ? Math.sin(this.reloadProgress * Math.PI) : 0;
    const aimPosition = this.slots[this.currentIndex].aimPosition ?? this.basePosition;
    this.viewModel.position.x = THREE.MathUtils.lerp(this.basePosition.x, aimPosition.x, this.aimProgress);
    this.viewModel.position.y = THREE.MathUtils.lerp(this.basePosition.y, aimPosition.y, this.aimProgress);
    this.viewModel.position.z = THREE.MathUtils.lerp(this.basePosition.z, aimPosition.z, this.aimProgress);
    this.viewModel.rotation.set(0, 0, 0);

    if (this.isMelee) {
      this.viewModel.position.x -= this.recoil * 0.12;
      this.viewModel.position.z += this.recoil * 0.04;
      this.viewModel.rotation.x = -this.recoil * 0.35;
      this.viewModel.rotation.y = -this.recoil * 0.55;
      this.viewModel.rotation.z = -this.recoil * 0.3;
    } else {
      this.viewModel.position.y -= reloadArc * 0.17;
      this.viewModel.position.z += this.recoil * 0.075;
      this.viewModel.rotation.x = this.recoil * 0.075 + reloadArc * 0.12;
      this.viewModel.rotation.z = -reloadArc * 0.32;
    }

    if (this.flashTime > 0 && this.muzzleFlash) {
      this.flashTime = Math.max(0, this.flashTime - deltaTime);
      const strength = this.flashTime / 0.055;
      this.muzzleFlash.material.opacity = strength;
      this.muzzleLight.intensity = 32 * strength;
      this.muzzleFlash.visible = this.flashTime > 0;
      this.muzzleLight.visible = this.flashTime > 0;
    }

    this.updateTracers(deltaTime);
  }

  recoverCamera(deltaTime) {
    if (this.triggerHeld && !this.reloading) {
      return;
    }

    const pitch = Math.min(this.cameraRecoilPitch, deltaTime * 0.22);
    if (pitch > 0) {
      this.camera.rotateX(-pitch);
      this.cameraRecoilPitch -= pitch;
    }

    const yaw = Math.sign(this.cameraRecoilYaw)
      * Math.min(Math.abs(this.cameraRecoilYaw), deltaTime * 0.16);
    if (yaw !== 0) {
      this.camera.rotateY(-yaw);
      this.cameraRecoilYaw -= yaw;
    }
  }

  applyCameraRecoil() {
    const slot = this.slots[this.currentIndex];
    const recoilScale = 1 - this.aimProgress * 0.35;
    const pitch = (slot.pitchBase + this.spreadHeat * slot.pitchHeat) * recoilScale;
    const yaw = this.burstDirection * (slot.yawBase + this.spreadHeat * slot.yawHeat)
      * (0.8 + Math.random() * 0.4) * recoilScale;
    this.camera.rotateX(pitch);
    this.camera.rotateY(yaw);
    this.cameraRecoilPitch += pitch;
    this.cameraRecoilYaw += yaw;
    this.spreadHeat = Math.min(1, this.spreadHeat + slot.heatPerShot);
  }

  fire() {
    if (this.cooldown > 0 || this.reloading) {
      return false;
    }
    if (!this.isMelee && this.ammo === 0) {
      this.startReload();
      return false;
    }

    this.cooldown = this.fireInterval;
    this.recoil = 1;
    this.onSound?.(this.isMelee ? "knife" : (this.currentIndex === 1 ? "pistol" : "rifle"));
    if (!this.isMelee) {
      this.ammo -= 1;
      this.flashTime = 0.055;
      this.muzzleFlash.visible = true;
      this.muzzleFlash.material.opacity = 0.95;
      this.muzzleLight.visible = true;
      this.muzzleLight.intensity = 32;
    }

    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.center, this.camera);
    this.raycaster.far = this.range;

    const spread = this.isMelee ? 0 : this.spreadHeat * this.maxSpread * (1 - this.aimProgress * 0.65);
    if (spread > 0) {
      const radius = Math.sqrt(Math.random()) * spread;
      const angle = Math.random() * Math.PI * 2;
      this.spreadRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      this.spreadUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.raycaster.ray.direction
        .addScaledVector(this.spreadRight, Math.cos(angle) * radius)
        .addScaledVector(this.spreadUp, Math.sin(angle) * radius)
        .normalize();
    }

    const intersections = this.raycaster.intersectObjects(
      [this.arena.root, this.robots.root],
      true,
    );
    const hit = intersections.find(({ object }) => {
      if (!object.isMesh) {
        return false;
      }
      const robot = object.userData.robot;
      return !robot || robot.isActive;
    });

    const endPoint = hit
      ? hit.point.clone()
      : this.raycaster.ray.at(this.range, new THREE.Vector3());
    if (!this.isMelee) {
      const startPoint = this.muzzle.getWorldPosition(new THREE.Vector3());
      this.createTracer(startPoint, endPoint);
    }

    if (hit) {
      const robot = hit.object.userData.robot;
      if (robot) {
        robot.hit();
        this.onSound?.(robot.alive ? "robotHit" : "robotDown", robot.root.position);
      } else {
        this.createDecal(hit);
        this.onSound?.("wall", hit.point);
      }
    }

    if (!this.isMelee) {
      this.applyCameraRecoil();
      if (this.ammo === 0) {
        this.startReload();
      }
    }

    return true;
  }

  reset() {
    for (const slot of this.slots) {
      slot.ammo = slot.melee ? null : slot.capacity;
    }
    for (const decal of this.decals) {
      decal.removeFromParent();
      decal.material.dispose();
    }
    for (const tracer of this.tracers) {
      tracer.mesh.removeFromParent();
      tracer.mesh.material.dispose();
    }
    this.decals = [];
    this.tracers = [];
    this.currentIndex = 2;
    this.reloading = false;
    this.reloadRemaining = 0;
    this.cooldown = 0;
    this.triggerHeld = false;
    this.recoil = 0;
    this.spreadHeat = 0;
    this.burstDirection = 1;
    this.cameraRecoilPitch = 0;
    this.cameraRecoilYaw = 0;
    this.aiming = false;
    this.aimProgress = 0;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.flashTime = 0;
    this.applySlot();
  }

  createTracer(start, end) {
    const direction = new THREE.Vector3().subVectors(end, start);
    const length = direction.length();
    if (length === 0) {
      return;
    }

    const material = new THREE.MeshBasicMaterial({
      color: 0xffc56e,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(this.tracerGeometry, material);
    beam.position.copy(start).add(end).multiplyScalar(0.5);
    beam.scale.y = length;
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    this.effectsRoot.add(beam);
    this.tracers.push({ mesh: beam, remaining: 0.065, duration: 0.065 });
  }

  updateTracers(deltaTime) {
    for (let index = this.tracers.length - 1; index >= 0; index -= 1) {
      const tracer = this.tracers[index];
      tracer.remaining = Math.max(0, tracer.remaining - deltaTime);
      tracer.mesh.material.opacity = 0.9 * tracer.remaining / tracer.duration;
      if (tracer.remaining === 0) {
        this.effectsRoot.remove(tracer.mesh);
        tracer.mesh.material.dispose();
        this.tracers.splice(index, 1);
      }
    }
  }

  createDecal(hit) {
    if (!hit.face) {
      return;
    }

    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    const material = new THREE.MeshBasicMaterial({
      color: 0x17120e,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const decal = new THREE.Mesh(this.decalGeometry, material);
    decal.position.copy(hit.point).addScaledVector(normal, 0.008);
    decal.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    decal.rotateZ(Math.random() * Math.PI * 2);
    decal.scale.setScalar(0.85 + Math.random() * 0.35);
    decal.renderOrder = 2;
    this.effectsRoot.add(decal);
    this.decals.push(decal);

    if (this.decals.length > 50) {
      const oldest = this.decals.shift();
      this.effectsRoot.remove(oldest);
      oldest.material.dispose();
    }
  }
}
