import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

class Robot {
  constructor(manager, x, z) {
    this.manager = manager;
    this.health = 3;
    this.alive = true;
    this.radius = 0.44;
    this.speed = 2.15;
    this.root = new THREE.Group();
    this.root.position.set(x, 0, z);
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);
    this.path = [];
    this.pathIndex = 0;
    this.mergedGeometries = [];
    this.pathTimer = Math.random() * 0.4;
    this.sightTimer = Math.random() * 0.12;
    this.visiblePlayer = false;
    this.cooldown = 0.5 + Math.random() * 0.7;
    this.chargeRemaining = 0;
    this.hitFlash = 0;
    this.deathElapsed = 0;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.stepDistance = Math.random() * 1.1;
    this.moving = false;

    this.materials = {
      body: new THREE.MeshStandardMaterial({ color: 0x53645e, roughness: 0.58, metalness: 0.65 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x202b29, roughness: 0.68, metalness: 0.7 }),
      accent: new THREE.MeshStandardMaterial({ color: 0x9a6537, roughness: 0.62, metalness: 0.55 }),
      eye: new THREE.MeshStandardMaterial({
        color: 0xffc27a,
        emissive: 0xff7b32,
        emissiveIntensity: 1.6,
        roughness: 0.3,
      }),
    };

    this.buildModel();
    this.manager.root.add(this.root);
  }

  get isActive() {
    return this.alive;
  }

  buildModel() {
    const g = this.manager.geometries;
    const m = this.materials;
    const parts = [
      [g.box, m.dark, [-0.23, 0.48, 0], [0.24, 0.78, 0.3]],
      [g.box, m.dark, [0.23, 0.48, 0], [0.24, 0.78, 0.3]],
      [g.box, m.dark, [-0.23, 0.1, 0.1], [0.34, 0.16, 0.52]],
      [g.box, m.dark, [0.23, 0.1, 0.1], [0.34, 0.16, 0.52]],
      [g.box, m.body, [0, 1.22, 0], [0.9, 0.82, 0.54]],
      [g.box, m.accent, [0, 1.26, 0.29], [0.58, 0.38, 0.08]],
      [g.box, m.dark, [0, 1.9, 0], [0.62, 0.44, 0.5]],
      [g.box, m.body, [-0.57, 1.25, 0], [0.2, 0.72, 0.24]],
      [g.box, m.body, [0.57, 1.25, 0], [0.2, 0.72, 0.24]],
      [g.box, m.dark, [0.55, 1.08, 0.45], [0.2, 0.2, 0.82]],
      [g.cylinder, m.accent, [0.55, 1.08, 0.88], [0.13, 0.3, 0.13], [Math.PI / 2, 0, 0]],
      [g.cylinder, m.accent, [0, 2.23, 0], [0.05, 0.3, 0.05]],
    ];

    for (const [geometry, material, position, scale, rotation = [0, 0, 0]] of parts) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      mesh.rotation.set(...rotation);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.userData.robot = this;
      this.pivot.add(mesh);
    }

    this.eye = new THREE.Mesh(g.box, m.eye);
    this.eye.position.set(0, 1.94, 0.265);
    this.eye.scale.set(0.38, 0.1, 0.045);
    this.eye.userData.robot = this;
    this.pivot.add(this.eye);
    this.batchChassis();

    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0.55, 1.08, 1.05);
    this.pivot.add(this.muzzle);

    const shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.shadow = new THREE.Mesh(g.shadow, shadowMaterial);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.025;
    this.shadow.raycast = () => {};
    this.root.add(this.shadow);
  }

  batchChassis() {
    const batches = new Map();
    for (const mesh of [...this.pivot.children]) {
      if (!mesh.isMesh) {
        continue;
      }
      if (!batches.has(mesh.material.uuid)) {
        batches.set(mesh.material.uuid, []);
      }
      batches.get(mesh.material.uuid).push(mesh);
    }

    for (const meshes of batches.values()) {
      if (meshes.length < 2) {
        continue;
      }
      const geometries = meshes.map((mesh) => {
        mesh.updateMatrix();
        return mesh.geometry.clone().applyMatrix4(mesh.matrix);
      });
      const geometry = mergeGeometries(geometries, false);
      for (const item of geometries) {
        item.dispose();
      }
      if (!geometry) {
        continue;
      }
      const merged = new THREE.Mesh(geometry, meshes[0].material);
      this.mergedGeometries.push(geometry);
      merged.receiveShadow = true;
      merged.userData.robot = this;
      this.pivot.add(merged);
      for (const mesh of meshes) {
        mesh.removeFromParent();
      }
    }
  }

  hit(damage = 1) {
    if (!this.alive) {
      return false;
    }
    this.health = Math.max(0, this.health - damage);
    this.hitFlash = 0.14;
    this.chargeRemaining = 0;
    if (this.health === 0) {
      this.alive = false;
      this.manager.score += 100;
    }
    return true;
  }

  update(deltaTime) {
    if (!this.alive) {
      this.deathElapsed += deltaTime;
      const progress = Math.min(1, this.deathElapsed / 0.45);
      this.pivot.rotation.x = -Math.PI / 2 * progress;
      this.shadow.material.opacity = 0.32 * (1 - this.deathElapsed / 1.1);
      return;
    }

    this.hitFlash = Math.max(0, this.hitFlash - deltaTime);
    const flashing = this.hitFlash > 0;
    for (const material of [this.materials.body, this.materials.dark, this.materials.accent]) {
      material.emissive.setHex(flashing ? 0xffc28a : 0x000000);
      material.emissiveIntensity = flashing ? 2.5 : 0;
    }

    this.cooldown = Math.max(0, this.cooldown - deltaTime);
    this.sightTimer -= deltaTime;
    if (this.sightTimer <= 0) {
      this.visiblePlayer = this.manager.canSeePlayer(this);
      this.sightTimer = 0.1 + Math.random() * 0.06;
    }

    const playerPosition = this.manager.player.camera.position;
    const deltaX = playerPosition.x - this.root.position.x;
    const deltaZ = playerPosition.z - this.root.position.z;
    const distance = Math.hypot(deltaX, deltaZ);
    this.moving = false;

    if (!this.visiblePlayer || distance > 7) {
      this.followPlayer(deltaTime);
    }
    if (!this.moving) {
      this.root.rotation.y = Math.atan2(deltaX, deltaZ);
    }

    if (this.visiblePlayer && distance <= 30) {
      if (this.chargeRemaining > 0) {
        this.chargeRemaining = Math.max(0, this.chargeRemaining - deltaTime);
        if (this.chargeRemaining === 0) {
          if (this.manager.canSeePlayer(this)) {
            this.manager.robotShoot(this);
          }
          this.cooldown = 1.25 + Math.random() * 0.55;
        }
      } else if (this.cooldown <= 0) {
        this.chargeRemaining = 0.5;
        this.manager.onSound?.("charge", this.root.position);
      }
    } else {
      this.chargeRemaining = 0;
    }

    const charging = this.chargeRemaining > 0;
    this.materials.eye.emissiveIntensity = charging ? 5 + Math.sin(this.chargeRemaining * 45) : 1.6;
    const eyeScale = charging ? 1.35 : 1;
    this.eye.scale.x = 0.38 * eyeScale;
    this.eye.scale.y = 0.1 * eyeScale;

    if (this.moving) {
      this.walkPhase += deltaTime * 10;
      this.pivot.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.055;
      this.pivot.rotation.z = Math.sin(this.walkPhase) * 0.025;
    } else {
      this.pivot.position.y = THREE.MathUtils.damp(this.pivot.position.y, 0, 12, deltaTime);
      this.pivot.rotation.z = THREE.MathUtils.damp(this.pivot.rotation.z, 0, 12, deltaTime);
    }
  }

  followPlayer(deltaTime) {
    this.pathTimer -= deltaTime;
    const position = this.root.position;
    const playerPosition = this.manager.player.camera.position;
    if (this.pathTimer <= 0) {
      if (this.manager.hasWalkableLine(position, playerPosition, this.radius)) {
        this.path = [{ x: playerPosition.x, z: playerPosition.z }];
      } else {
        this.path = this.manager.findPath(position, playerPosition);
      }
      this.pathIndex = 0;
      this.pathTimer = 0.75 + Math.random() * 0.35;
    }

    let waypoint = this.path[this.pathIndex];
    while (waypoint && Math.hypot(waypoint.x - position.x, waypoint.z - position.z) < 0.45) {
      this.pathIndex += 1;
      waypoint = this.path[this.pathIndex];
    }
    if (!waypoint) {
      return;
    }

    let directionX = waypoint.x - position.x;
    let directionZ = waypoint.z - position.z;
    const length = Math.hypot(directionX, directionZ) || 1;
    directionX /= length;
    directionZ /= length;

    for (const other of this.manager.items) {
      if (other === this || !other.alive) {
        continue;
      }
      const awayX = position.x - other.root.position.x;
      const awayZ = position.z - other.root.position.z;
      const distance = Math.hypot(awayX, awayZ);
      if (distance > 0.001 && distance < 1.15) {
        const strength = (1.15 - distance) / 1.15;
        directionX += awayX / distance * strength;
        directionZ += awayZ / distance * strength;
      }
    }

    const directionLength = Math.hypot(directionX, directionZ) || 1;
    directionX /= directionLength;
    directionZ /= directionLength;
    const step = this.speed * deltaTime;
    const previousX = position.x;
    const previousZ = position.z;
    let moved = false;
    if (this.manager.canOccupyRobot(position.x + directionX * step, position.z, this)) {
      position.x += directionX * step;
      moved = true;
    }
    if (this.manager.canOccupyRobot(position.x, position.z + directionZ * step, this)) {
      position.z += directionZ * step;
      moved = true;
    }
    if (!moved) {
      this.pathTimer = 0;
      return;
    }

    this.moving = true;
    this.stepDistance += Math.hypot(position.x - previousX, position.z - previousZ);
    if (this.stepDistance >= 1.1) {
      this.stepDistance %= 1.1;
      this.manager.onSound?.("robotStep", this.root.position);
    }
    this.root.rotation.y = Math.atan2(directionX, directionZ);
  }

  dispose() {
    this.root.removeFromParent();
    for (const geometry of this.mergedGeometries) {
      geometry.dispose();
    }
    for (const material of Object.values(this.materials)) {
      material.dispose();
    }
    this.shadow.material.dispose();
  }
}

export class Robots {
  constructor(scene, arena, player) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.arena = arena;
    this.player = player;
    this.items = [];
    this.tracers = [];
    this.score = 0;
    this.wave = 1;
    this.spawnRemaining = 0;
    this.intermission = 0;
    this.spawnCooldown = 0;
    this.onPlayerHit = null;
    this.onSound = null;
    this.raycaster = new THREE.Raycaster();
    this.spawnPoints = [
      [-31, -21], [-20, -22], [0, -22], [27, -21], [31, -8],
      [31, 11], [29, 22], [12, 22], [-12, 22], [-29, 21],
      [-31, 8], [-31, -7], [-18, 2], [20, 3], [8, -17],
    ];
    this.geometries = {
      box: new THREE.BoxGeometry(1, 1, 1),
      cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
      shadow: new THREE.CircleGeometry(0.68, 20),
    };
    this.tracerMaterial = new THREE.LineBasicMaterial({
      color: 0xff9b51,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.buildNavigation();
  }

  get aliveCount() {
    let count = 0;
    for (const robot of this.items) {
      if (robot.alive) {
        count += 1;
      }
    }
    return count;
  }

  get statusText() {
    if (this.intermission > 0) {
      return `Начало через ${Math.ceil(this.intermission)}`;
    }
    return `Роботов: ${this.aliveCount + this.spawnRemaining}`;
  }

  reset() {
    for (const robot of this.items) {
      robot.dispose();
    }
    this.items = [];
    for (const tracer of this.tracers) {
      tracer.line.removeFromParent();
      tracer.line.geometry.dispose();
      tracer.line.material.dispose();
    }
    this.tracers = [];
    this.score = 0;
    this.wave = 1;
    this.startCountdown();
  }

  startCountdown() {
    this.spawnRemaining = 0;
    this.spawnCooldown = 0;
    this.intermission = 5;
    this.countdownSecond = 5;
    this.onSound?.("countdown");
  }

  beginWave() {
    this.spawnRemaining = 3 + (this.wave - 1) * 2;
    this.spawnCooldown = 0;
    this.onSound?.("wave");
  }

  update(deltaTime) {
    if (this.intermission > 0) {
      this.intermission = Math.max(0, this.intermission - deltaTime);
      const second = Math.ceil(this.intermission);
      if (second > 0 && second !== this.countdownSecond) {
        this.countdownSecond = second;
        this.onSound?.("countdown");
      }
      if (this.intermission < 0.000001) {
        this.intermission = 0;
        this.beginWave();
      }
    }

    this.spawnCooldown = Math.max(0, this.spawnCooldown - deltaTime);
    if (this.spawnRemaining > 0 && this.aliveCount < 12 && this.spawnCooldown === 0) {
      if (this.spawnRobot()) {
        this.spawnRemaining -= 1;
        this.spawnCooldown = 0.22;
      } else {
        this.spawnCooldown = 0.5;
      }
    }

    for (let index = this.items.length - 1; index >= 0; index -= 1) {
      const robot = this.items[index];
      robot.update(deltaTime);
      if (!robot.alive && robot.deathElapsed >= 1.1) {
        robot.dispose();
        this.items.splice(index, 1);
      }
    }

    for (let index = this.tracers.length - 1; index >= 0; index -= 1) {
      const tracer = this.tracers[index];
      tracer.remaining = Math.max(0, tracer.remaining - deltaTime);
      tracer.line.material.opacity = 0.9 * tracer.remaining / 0.1;
      if (tracer.remaining === 0) {
        tracer.line.removeFromParent();
        tracer.line.geometry.dispose();
        tracer.line.material.dispose();
        this.tracers.splice(index, 1);
      }
    }

    if (this.spawnRemaining === 0 && this.aliveCount === 0 && this.intermission === 0) {
      this.wave += 1;
      this.startCountdown();
    }
  }

  spawnRobot() {
    const playerPosition = this.player.camera.position;
    const candidates = this.spawnPoints.filter(([x, z]) => {
      return Math.hypot(x - playerPosition.x, z - playerPosition.z) >= 11
        && this.canStandAt(x, z, 0.5)
        && this.items.every((robot) => Math.hypot(x - robot.root.position.x, z - robot.root.position.z) > 1.5);
    });
    if (candidates.length === 0) {
      return false;
    }
    const [x, z] = candidates[Math.floor(Math.random() * candidates.length)];
    const robot = new Robot(this, x, z);
    this.items.push(robot);
    return true;
  }

  canStandAt(x, z, radius) {
    if (x - radius < -34.5 || x + radius > 34.5 || z - radius < -24.5 || z + radius > 24.5) {
      return false;
    }
    for (const collider of this.arena.colliders) {
      if (collider.minY >= 1.8 || collider.maxY <= 0.15) {
        continue;
      }
      if (this.arena.overlapsFootprint(collider, x, z, radius)) {
        return false;
      }
    }
    return true;
  }

  canOccupyRobot(x, z, current) {
    if (!this.canStandAt(x, z, current.radius)) {
      return false;
    }
    for (const other of this.items) {
      if (other === current || !other.alive) {
        continue;
      }
      if (Math.hypot(x - other.root.position.x, z - other.root.position.z) < 0.82) {
        return false;
      }
    }
    return true;
  }

  buildNavigation() {
    this.nav = { minX: -34, minZ: -24, step: 1.5, columns: 46, rows: 33 };
    this.nav.walkable = new Array(this.nav.columns * this.nav.rows);
    for (let row = 0; row < this.nav.rows; row += 1) {
      for (let column = 0; column < this.nav.columns; column += 1) {
        const point = this.cellPosition(column, row);
        this.nav.walkable[this.cellIndex(column, row)] = this.canStandAt(point.x, point.z, 0.48);
      }
    }
  }

  cellIndex(column, row) {
    return row * this.nav.columns + column;
  }

  cellPosition(column, row) {
    return {
      x: this.nav.minX + column * this.nav.step,
      z: this.nav.minZ + row * this.nav.step,
    };
  }

  nearestCell(position) {
    const column = Math.round((position.x - this.nav.minX) / this.nav.step);
    const row = Math.round((position.z - this.nav.minZ) / this.nav.step);
    let best = -1;
    let bestDistance = Infinity;
    for (let radius = 0; radius <= 5; radius += 1) {
      for (let offsetZ = -radius; offsetZ <= radius; offsetZ += 1) {
        for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
          const nextColumn = column + offsetX;
          const nextRow = row + offsetZ;
          if (nextColumn < 0 || nextColumn >= this.nav.columns || nextRow < 0 || nextRow >= this.nav.rows) {
            continue;
          }
          const index = this.cellIndex(nextColumn, nextRow);
          if (!this.nav.walkable[index]) {
            continue;
          }
          const point = this.cellPosition(nextColumn, nextRow);
          const distance = (point.x - position.x) ** 2 + (point.z - position.z) ** 2;
          if (distance < bestDistance) {
            best = index;
            bestDistance = distance;
          }
        }
      }
      if (best !== -1) {
        return best;
      }
    }
    return -1;
  }

  findPath(from, to) {
    const start = this.nearestCell(from);
    const goal = this.nearestCell(to);
    if (start === -1 || goal === -1) {
      return [];
    }
    if (start === goal) {
      const point = this.cellPosition(goal % this.nav.columns, Math.floor(goal / this.nav.columns));
      return [point];
    }

    const open = [{ index: start, score: 0 }];
    const costs = new Map([[start, 0]]);
    const parents = new Map();
    const closed = new Set();
    const directions = [
      [-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1],
      [-1, -1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [1, 1, Math.SQRT2],
    ];
    const goalColumn = goal % this.nav.columns;
    const goalRow = Math.floor(goal / this.nav.columns);
    let iterations = 0;

    while (open.length > 0 && iterations < 2500) {
      iterations += 1;
      let bestOpen = 0;
      for (let index = 1; index < open.length; index += 1) {
        if (open[index].score < open[bestOpen].score) {
          bestOpen = index;
        }
      }
      const current = open.splice(bestOpen, 1)[0].index;
      if (current === goal) {
        const path = [];
        let index = goal;
        while (index !== start) {
          path.push(this.cellPosition(index % this.nav.columns, Math.floor(index / this.nav.columns)));
          index = parents.get(index);
        }
        return path.reverse();
      }
      if (closed.has(current)) {
        continue;
      }
      closed.add(current);
      const column = current % this.nav.columns;
      const row = Math.floor(current / this.nav.columns);

      for (const [offsetX, offsetZ, cost] of directions) {
        const nextColumn = column + offsetX;
        const nextRow = row + offsetZ;
        if (nextColumn < 0 || nextColumn >= this.nav.columns || nextRow < 0 || nextRow >= this.nav.rows) {
          continue;
        }
        const next = this.cellIndex(nextColumn, nextRow);
        if (!this.nav.walkable[next] || closed.has(next)) {
          continue;
        }
        if (offsetX !== 0 && offsetZ !== 0) {
          if (!this.nav.walkable[this.cellIndex(column + offsetX, row)]
            || !this.nav.walkable[this.cellIndex(column, row + offsetZ)]) {
            continue;
          }
        }
        const nextCost = costs.get(current) + cost;
        if (nextCost >= (costs.get(next) ?? Infinity)) {
          continue;
        }
        costs.set(next, nextCost);
        parents.set(next, current);
        const heuristic = Math.hypot(goalColumn - nextColumn, goalRow - nextRow);
        open.push({ index: next, score: nextCost + heuristic });
      }
    }
    return [];
  }

  hasWalkableLine(from, to, radius) {
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.max(1, Math.ceil(distance / 0.4));
    for (let index = 1; index <= steps; index += 1) {
      const progress = index / steps;
      const x = from.x + (to.x - from.x) * progress;
      const z = from.z + (to.z - from.z) * progress;
      if (!this.canStandAt(x, z, radius)) {
        return false;
      }
    }
    return true;
  }

  canSeePlayer(robot) {
    if (this.player.health <= 0) {
      return false;
    }
    const origin = new THREE.Vector3(robot.root.position.x, 1.75, robot.root.position.z);
    const target = this.player.camera.position;
    const direction = new THREE.Vector3().subVectors(target, origin);
    const distance = direction.length();
    if (distance < 0.001) {
      return true;
    }
    this.raycaster.set(origin, direction.normalize());
    this.raycaster.far = distance;
    const hit = this.raycaster.intersectObject(this.arena.root, true)[0];
    return !hit || hit.distance >= distance - 0.15;
  }

  robotShoot(robot) {
    if (this.player.health <= 0) {
      return;
    }
    robot.root.updateMatrixWorld(true);
    const start = robot.muzzle.getWorldPosition(new THREE.Vector3());
    const end = this.player.camera.position.clone();
    const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    const line = new THREE.Line(geometry, this.tracerMaterial.clone());
    this.root.add(line);
    this.tracers.push({ line, remaining: 0.1 });
    this.onSound?.("enemyShot", robot.root.position);
    this.player.takeDamage(10);
    this.onSound?.("playerHit");
    this.onPlayerHit?.();
  }
}
