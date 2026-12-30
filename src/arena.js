import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export class Arena {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.colliders = [];
    this.lamps = [];
    this.elapsed = 0;
    this.scene.add(this.root);

    this.materials = {
      concrete: new THREE.MeshLambertMaterial({ color: 0x4b504a }),
      concreteDark: new THREE.MeshLambertMaterial({ color: 0x292f2c }),
      wall: new THREE.MeshLambertMaterial({ color: 0x34423b }),
      metal: new THREE.MeshLambertMaterial({ color: 0x3d4642 }),
      metalDark: new THREE.MeshLambertMaterial({ color: 0x1e2725 }),
      rust: new THREE.MeshLambertMaterial({ color: 0x70452e }),
      rustLight: new THREE.MeshLambertMaterial({ color: 0x96623b }),
      crate: new THREE.MeshLambertMaterial({ color: 0x635841 }),
      crateEdge: new THREE.MeshLambertMaterial({ color: 0x342f26 }),
      yellow: new THREE.MeshLambertMaterial({ color: 0xa87b35 }),
      black: new THREE.MeshLambertMaterial({ color: 0x151a18 }),
      glass: new THREE.MeshLambertMaterial({
        color: 0x6d91a0,
        emissive: 0x294657,
        emissiveIntensity: 0.75,
      }),
      oil: new THREE.MeshLambertMaterial({
        color: 0x101714,
        transparent: true,
        opacity: 0.78,
      }),
    };

    this.buildLighting();
    this.buildShell();
    this.buildRoof();
    this.buildDamage();
    this.buildConveyor(-10, -3);
    this.buildPress(7, -5);
    this.buildTank(16, 5);
    this.buildTank(16, 10);
    this.buildCatwalk();
    this.buildPipes();
    this.buildCrates();
    this.buildMachineShop();
    this.buildStorageZones();
    this.buildGantryCrane();
    this.buildFloorDetails();
    this.buildDebris();
    this.buildDust();
    this.batchStaticMeshes();
  }

  addCollider(x, z, width, depth, minY = 0, maxY = Infinity) {
    this.colliders.push({
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      minY,
      maxY,
    });
  }

  overlapsFootprint(collider, x, z, radius) {
    return x + radius > collider.minX && x - radius < collider.maxX
      && z + radius > collider.minZ && z - radius < collider.maxZ;
  }

  getSupportHeight(x, z, feetY, radius) {
    let support = Math.abs(feetY) <= 0.2 ? 0 : null;
    for (const collider of this.colliders) {
      if (!Number.isFinite(collider.maxY) || !this.overlapsFootprint(collider, x, z, radius)) {
        continue;
      }
      if (Math.abs(collider.maxY - feetY) <= 0.2) {
        support = Math.max(support ?? -Infinity, collider.maxY);
      }
    }
    return support;
  }

  getLandingHeight(x, z, previousFeetY, nextFeetY, radius) {
    let landing = previousFeetY >= 0 && nextFeetY <= 0 ? 0 : null;
    for (const collider of this.colliders) {
      if (!Number.isFinite(collider.maxY) || !this.overlapsFootprint(collider, x, z, radius)) {
        continue;
      }
      if (collider.maxY <= previousFeetY + 0.05 && collider.maxY >= nextFeetY) {
        landing = Math.max(landing ?? -Infinity, collider.maxY);
      }
    }
    return landing;
  }

  getCeilingHeight(x, z, previousHeadY, nextHeadY, radius) {
    let ceiling = null;
    for (const collider of this.colliders) {
      if (!this.overlapsFootprint(collider, x, z, radius)) {
        continue;
      }
      if (collider.minY >= previousHeadY - 0.03 && collider.minY <= nextHeadY) {
        ceiling = Math.min(ceiling ?? Infinity, collider.minY);
      }
    }
    return ceiling;
  }

  addBox(width, height, depth, x, y, z, material, options = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = options.castShadow ?? true;
    mesh.receiveShadow = options.receiveShadow ?? true;
    this.root.add(mesh);

    if (options.collider) {
      this.addCollider(x, z, width, depth, y - height / 2, y + height / 2);
    }

    return mesh;
  }

  addCylinder(radiusTop, radiusBottom, height, x, y, z, material, segments = 16) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
      material,
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  addPipe(start, end, radius = 0.12, material = this.materials.rust) {
    const direction = new THREE.Vector3().subVectors(end, start);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, direction.length(), 10),
      material,
    );
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.root.add(mesh);
    return mesh;
  }

  buildLighting() {
    this.scene.background = new THREE.Color(0x091210);
    this.scene.fog = new THREE.FogExp2(0x0b1513, 0.011);

    const ambient = new THREE.HemisphereLight(0x9eb5bd, 0x48483f, 1.8);
    this.scene.add(ambient);

    const moonlight = new THREE.DirectionalLight(0xb7d2e5, 2.3);
    moonlight.position.set(-13, 22, 10);
    moonlight.castShadow = true;
    moonlight.shadow.mapSize.set(2048, 2048);
    moonlight.shadow.camera.left = -42;
    moonlight.shadow.camera.right = 42;
    moonlight.shadow.camera.top = 36;
    moonlight.shadow.camera.bottom = -36;
    moonlight.shadow.camera.near = 1;
    moonlight.shadow.camera.far = 85;
    moonlight.shadow.bias = -0.00035;
    moonlight.shadow.normalBias = 0.025;
    this.scene.add(moonlight);

    const reflectedMoonlight = new THREE.DirectionalLight(0xaebfc0, 0.85);
    reflectedMoonlight.position.set(12, 10, 24);
    this.scene.add(reflectedMoonlight);

    this.createLamp(-10, -3, true);
    this.createLamp(7, -5, true);
    this.createLamp(-13, 11);
    this.createLamp(14, 10);
    this.createLamp(-27, 8);
    this.createLamp(26, -10);
  }

  buildShell() {
    const m = this.materials;
    this.addBox(70, 0.4, 50, 0, -0.2, 0, m.concrete, { castShadow: false });
    this.addBox(46, 8, 0.6, -12.5, 4, -25, m.wall, { collider: true });
    this.addBox(18, 8, 0.6, 26, 4, -25, m.wall, { collider: true });
    this.addBox(6, 3.2, 0.6, 14, 6.4, -25, m.wall, { collider: true });
    this.addCollider(14, -25, 6, 0.6);
    this.addBox(70, 8, 0.6, 0, 4, 25, m.wall, { collider: true });
    this.addBox(0.6, 8, 50, -35, 4, 0, m.wall, { collider: true });
    this.addBox(0.6, 8, 50, 35, 4, 0, m.wall, { collider: true });

    this.addBox(45.4, 1.5, 0.12, -12.4, 0.75, -24.65, m.concreteDark);
    this.addBox(17.4, 1.5, 0.12, 26, 0.75, -24.65, m.concreteDark);
    this.addBox(69.4, 1.5, 0.12, 0, 0.75, 24.65, m.concreteDark);
    this.addBox(0.12, 1.5, 49.4, -34.65, 0.75, 0, m.concreteDark);
    this.addBox(0.12, 1.5, 49.4, 34.65, 0.75, 0, m.concreteDark);

    for (let x = -30; x <= 30; x += 6) {
      if (x !== 12) {
        this.addBox(0.28, 8, 0.45, x, 4, -24.55, m.metalDark);
      }
      this.addBox(0.28, 8, 0.45, x, 4, 24.55, m.metalDark);
    }

    for (let z = -21; z <= 21; z += 6) {
      this.addBox(0.45, 8, 0.28, -34.55, 4, z, m.metalDark);
      this.addBox(0.45, 8, 0.28, 34.55, 4, z, m.metalDark);
    }

    for (const x of [-28, -20, -12, -4, 4, 12, 20, 28]) {
      this.addBox(4.5, 1.65, 0.08, x, 5.25, -24.66, m.glass, { castShadow: false });
      this.addBox(0.1, 1.75, 0.12, x, 5.25, -24.57, m.metalDark);
      this.addBox(4.6, 0.1, 0.12, x, 5.25, -24.57, m.metalDark);
    }

    for (const z of [-20, -10, 0, 10, 20]) {
      this.addBox(69, 0.32, 0.38, 0, 7.45, z, m.metalDark);
    }
    this.addBox(0.28, 0.28, 50, -27, 7.7, 0, m.rust);
    this.addBox(0.28, 0.28, 50, 27, 7.7, 0, m.rust);

    this.createSign();
  }

  buildRoof() {
    const m = this.materials;
    for (let xIndex = 0; xIndex < 5; xIndex += 1) {
      for (let zIndex = 0; zIndex < 5; zIndex += 1) {
        if ((xIndex === 1 && zIndex === 1) || (xIndex === 3 && zIndex === 3)) {
          continue;
        }
        this.addBox(
          13.9,
          0.18,
          9.9,
          -28 + xIndex * 14,
          8.05,
          -20 + zIndex * 10,
          m.metalDark,
        );
      }
    }

    const brokenPanels = [
      [-19.8, 7.8, -12.8, 2.2, 0.1, 2.8, 0.18],
      [-8.2, 7.65, -7.2, 1.8, 0.1, 2.4, -0.24],
      [8.5, 7.75, 13.5, 2.5, 0.1, 1.4, 0.2],
      [19.6, 7.7, 7.1, 1.7, 0.1, 2.6, -0.18],
    ];
    for (const [x, y, z, width, height, depth, tilt] of brokenPanels) {
      const panel = this.addBox(width, height, depth, x, y, z, m.rust);
      panel.rotation.z = tilt;
    }
  }

  createLightShaft(start, end, radius, intensity) {
    const direction = new THREE.Vector3().subVectors(start, end);
    const length = direction.length();
    const material = new THREE.MeshBasicMaterial({
      color: 0xa8d3df,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(radius, length, 32, 1, true), material);
    shaft.position.copy(start).add(end).multiplyScalar(0.5);
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    shaft.raycast = () => {};
    shaft.userData.noBatch = true;
    this.root.add(shaft);
    if (intensity === 0) {
      return;
    }

    const light = new THREE.SpotLight(
      0xb9e2ed,
      intensity,
      length + 8,
      Math.atan(radius / length) * 1.15,
      0.65,
      1.2,
    );
    light.position.copy(start);
    light.target.position.copy(end);
    this.root.add(light, light.target);
  }

  buildDamage() {
    const m = this.materials;
    const exterior = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 9),
      new THREE.MeshBasicMaterial({ color: 0x263f4b }),
    );
    exterior.position.set(14, 4.2, -29);
    this.root.add(exterior);

    const edgePieces = [
      [11.1, 1.1, 0.55, 2.2, 0.75],
      [11.35, 3.25, 0.85, 1.65, 0.7],
      [12, 4.55, 1.2, 0.55, 0.75],
      [16.9, 0.85, 0.65, 1.7, 0.8],
      [16.65, 2.75, 0.9, 1.55, 0.75],
      [15.9, 4.5, 1.45, 0.65, 0.75],
    ];
    for (const [x, y, width, height, depth] of edgePieces) {
      this.addBox(width, height, depth, x, y, -24.9, m.concreteDark);
    }

    for (const [start, end] of [
      [[12.1, 0.3, -24.45], [12.6, 4.6, -24.4]],
      [[13.5, 0.2, -24.5], [13.1, 3.7, -24.35]],
      [[15.2, 0.3, -24.45], [15.7, 4.5, -24.4]],
      [[16.3, 0.2, -24.5], [16.1, 3.2, -24.35]],
    ]) {
      this.addPipe(new THREE.Vector3(...start), new THREE.Vector3(...end), 0.035, m.rustLight);
    }

    const cracks = [
      [9.9, 3.6, 1.8, 0.42],
      [10.35, 2.45, 1.15, -0.35],
      [18.15, 4.1, 1.65, -0.38],
      [17.75, 3.05, 1.1, 0.45],
    ];
    for (const [x, y, height, rotation] of cracks) {
      const crack = this.addBox(0.045, height, 0.025, x, y, -24.64, m.black, { castShadow: false });
      crack.rotation.z = rotation;
    }

    const rubble = [
      [11.2, -23.2, 1.3, 0.55, 0.9, 0.2],
      [12.4, -23.5, 0.8, 0.35, 1.2, -0.4],
      [13.4, -22.8, 1.1, 0.7, 0.75, 0.5],
      [14.6, -23.4, 1.5, 0.45, 0.8, -0.2],
      [15.8, -22.7, 0.9, 0.6, 1.1, 0.35],
      [17, -23.5, 1.25, 0.4, 0.65, -0.5],
      [12.1, -21.8, 0.6, 0.25, 0.8, 0.6],
      [15, -21.5, 0.75, 0.3, 0.55, -0.3],
    ];
    for (const [x, z, width, height, depth, rotation] of rubble) {
      const piece = this.addBox(width, height, depth, x, height / 2, z, m.concreteDark);
      piece.rotation.y = rotation;
      this.addCollider(x, z, width, depth, 0, height);
    }

    const sheet = this.addBox(2.2, 0.12, 1.4, 17.6, 0.8, -22.4, m.rust);
    sheet.rotation.set(0.2, -0.35, 0.65);

    this.createLightShaft(
      new THREE.Vector3(14, 4.4, -24.35),
      new THREE.Vector3(8.5, 0.1, -11.5),
      3.2,
      190,
    );
    this.createLightShaft(
      new THREE.Vector3(-14, 7.9, -10),
      new THREE.Vector3(-9.7, 0.1, -14.25),
      2.7,
      0,
    );
    this.createLightShaft(
      new THREE.Vector3(14, 7.9, 10),
      new THREE.Vector3(18, 0.1, 5.75),
      2.5,
      0,
    );
  }

  createSign() {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    context.fillStyle = "#1d2925";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = "#a4783f";
    context.lineWidth = 10;
    context.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    context.fillStyle = "#d2d5c8";
    context.font = "bold 82px monospace";
    context.textAlign = "center";
    context.fillText("СЕКТОР 07", canvas.width / 2, 120);
    context.fillStyle = "#a4783f";
    context.font = "30px monospace";
    context.fillText("ПРОИЗВОДСТВЕННЫЙ ЦЕХ", canvas.width / 2, 183);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.85 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.4), material);
    sign.position.set(0, 4.6, -24.63);
    this.root.add(sign);
  }

  createLamp(x, z, castShadow = false) {
    const m = this.materials;
    this.addPipe(new THREE.Vector3(x, 7.5, z), new THREE.Vector3(x, 6.25, z), 0.035, m.metalDark);
    this.addCylinder(0.16, 0.5, 0.32, x, 6.08, z, m.metalDark, 16);

    const bulbMaterial = new THREE.MeshStandardMaterial({
      color: 0xffd39a,
      emissive: 0xffa94f,
      emissiveIntensity: 4,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), bulbMaterial);
    bulb.position.set(x, 5.92, z);
    this.root.add(bulb);

    const light = new THREE.SpotLight(0xffd2a1, 400, 24, Math.PI / 2.8, 0.75, 2);
    light.position.set(x, 5.9, z);
    light.target.position.set(x, 0, z);
    light.castShadow = castShadow;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.near = 0.3;
    light.shadow.camera.far = 24;
    light.shadow.bias = -0.0003;
    light.shadow.normalBias = 0.02;
    this.root.add(light, light.target);
    this.lamps.push({ light, baseIntensity: 400, phase: x * 0.7 + z * 0.3 });
  }

  buildConveyor(x, z) {
    const m = this.materials;
    this.addBox(2.8, 0.35, 9.5, x, 1.15, z, m.metal);
    this.addCollider(x, z, 2.8, 9.5, 0, 1.62);
    this.addBox(2.45, 0.18, 9.1, x, 1.39, z, m.black);

    for (const legX of [x - 1.1, x + 1.1]) {
      for (const legZ of [z - 4, z, z + 4]) {
        this.addBox(0.18, 1.05, 0.18, legX, 0.52, legZ, m.rust);
      }
    }

    for (let rollerZ = z - 4.25; rollerZ <= z + 4.25; rollerZ += 0.55) {
      const roller = this.addCylinder(0.12, 0.12, 2.35, x, 1.5, rollerZ, m.metal, 10);
      roller.rotation.z = Math.PI / 2;
    }

    this.addBox(0.18, 0.55, 9.6, x - 1.42, 1.4, z, m.rustLight);
    this.addBox(0.18, 0.55, 9.6, x + 1.42, 1.4, z, m.rustLight);
    this.addBox(1.1, 0.85, 0.8, x + 2, 0.43, z - 3.4, m.metalDark, { collider: true });
  }

  buildPress(x, z) {
    const m = this.materials;
    this.addBox(6.2, 0.55, 4.2, x, 0.28, z, m.metalDark, { collider: true });
    this.addBox(5.3, 0.35, 3.3, x, 0.72, z, m.rust);
    this.addBox(0.7, 4.3, 1.1, x - 2.25, 2.65, z, m.metal);
    this.addBox(0.7, 4.3, 1.1, x + 2.25, 2.65, z, m.metal);
    this.addBox(5.5, 1.1, 2.2, x, 4.65, z, m.metalDark);
    this.addBox(2.7, 0.6, 2.1, x, 3.55, z, m.yellow);
    this.addCylinder(0.34, 0.34, 1.2, x, 4.05, z, m.rustLight, 16);
    this.addBox(3.8, 0.32, 2.6, x, 1.25, z, m.metal);
    this.addBox(0.9, 1.35, 0.55, x + 3.05, 2.3, z + 0.5, m.metalDark);

    const indicatorMaterial = new THREE.MeshStandardMaterial({
      color: 0x8ea36a,
      emissive: 0x4f682b,
      emissiveIntensity: 1.4,
    });
    const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), indicatorMaterial);
    indicator.position.set(x + 3.06, 2.55, z + 0.79);
    this.root.add(indicator);

    for (let stripe = -3; stripe <= 3; stripe += 0.6) {
      const material = Math.round(stripe / 0.6) % 2 === 0 ? m.yellow : m.black;
      this.addBox(0.32, 0.025, 4.8, x + stripe, 0.018, z, material, { castShadow: false });
    }
  }

  buildTank(x, z) {
    const m = this.materials;
    this.addCylinder(1.35, 1.35, 3.8, x, 2.25, z, m.rust, 24);
    this.addCylinder(1.15, 1.35, 0.55, x, 4.42, z, m.metal, 24);
    this.addCylinder(0.3, 0.3, 0.45, x, 4.88, z, m.metalDark, 12);

    for (const y of [0.65, 2.2, 3.8]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.37, 0.07, 8, 24), m.metalDark);
      ring.position.set(x, y, z);
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = true;
      this.root.add(ring);
    }

    for (const offsetX of [-0.8, 0.8]) {
      this.addBox(0.25, 0.65, 0.25, x + offsetX, 0.33, z, m.metalDark);
    }

    this.addPipe(
      new THREE.Vector3(x, 4.9, z),
      new THREE.Vector3(x, 5.6, z),
      0.18,
      m.metal,
    );
    this.addPipe(
      new THREE.Vector3(x, 5.6, z),
      new THREE.Vector3(34.8, 5.6, z),
      0.18,
      m.metal,
    );
    this.addCollider(x, z, 3.1, 3.1, 0, 4.7);
  }

  buildCatwalk() {
    const m = this.materials;
    this.addBox(25, 0.28, 2.5, 0, 3.25, -21.6, m.metalDark, { collider: true });

    for (const x of [-11.5, -4, 4, 11.5]) {
      this.addBox(0.32, 3.25, 0.32, x, 1.62, -21.6, m.rust, { collider: true });
      this.addBox(0.09, 1.25, 0.09, x, 3.95, -20.4, m.metal);
    }

    this.addBox(25, 0.09, 0.09, 0, 4.55, -20.4, m.metal);
    this.addBox(25, 0.07, 0.07, 0, 3.95, -20.4, m.metal);

    for (let x = -12; x <= 12; x += 0.65) {
      this.addBox(0.08, 0.05, 2.25, x, 3.42, -21.6, m.metal);
    }
  }

  buildPipes() {
    const m = this.materials;
    for (const y of [3.3, 4.05, 4.8]) {
      this.addPipe(
        new THREE.Vector3(-34.9, y, -23),
        new THREE.Vector3(-34.9, y, 21),
        0.16,
        y === 4.05 ? m.rustLight : m.metal,
      );
    }

    for (const z of [-18, -8, 2, 12, 20]) {
      this.addPipe(
        new THREE.Vector3(-34.9, 2.8, z),
        new THREE.Vector3(-34.9, 5.3, z),
        0.22,
        m.rust,
      );
    }

    this.addPipe(new THREE.Vector3(30, 0.4, -18), new THREE.Vector3(30, 5.8, -18), 0.32, m.rust);
    this.addPipe(new THREE.Vector3(30, 5.8, -18), new THREE.Vector3(34.8, 5.8, -18), 0.32, m.rust);
    this.addCollider(30, -18, 0.9, 0.9);
  }

  buildCrates() {
    const crates = [
      [-18, 12, 2.1], [-15.7, 12.3, 1.6], [-18, 9.7, 1.5],
      [-18, 12, 1.35, 2.1], [-4.5, 5.5, 1.8], [-2.6, 5.8, 1.25],
      [8.5, 13, 2], [10.8, 13.4, 1.5], [9.2, 13, 1.25, 2],
      [20.5, -6.5, 1.8], [21.3, -9, 1.4], [-3, -10.5, 1.7],
      [-5, -10.2, 1.25], [-19, -11, 1.8],
    ];

    for (const [x, z, size, baseY = 0] of crates) {
      this.createCrate(x, z, size, baseY);
    }

    this.createBarrel(-15.5, 8.8);
    this.createBarrel(-13.9, 8.5);
    this.createBarrel(12.2, -10.5);
    this.createBarrel(14, -10.1);
    this.createBarrel(22, 13.5);
  }

  createCrate(x, z, size, baseY = 0) {
    const m = this.materials;
    const height = size;
    this.addBox(size, height, size, x, baseY + height / 2, z, m.crate);

    const strip = 0.11;
    for (const side of [-1, 1]) {
      this.addBox(size + 0.04, strip, 0.07, x, baseY + 0.2, z + side * (size / 2 + 0.025), m.crateEdge);
      this.addBox(size + 0.04, strip, 0.07, x, baseY + size - 0.2, z + side * (size / 2 + 0.025), m.crateEdge);
      this.addBox(strip, size, 0.07, x + side * (size / 2 - 0.15), baseY + size / 2, z + size / 2 + 0.03, m.crateEdge);
    }

    this.addCollider(x, z, size + 0.12, size + 0.12, baseY, baseY + height);
  }

  createBarrel(x, z) {
    const m = this.materials;
    this.addCylinder(0.48, 0.48, 1.25, x, 0.625, z, m.rustLight, 16);

    for (const y of [0.16, 0.62, 1.1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.035, 6, 16), m.metalDark);
      ring.position.set(x, y, z);
      ring.rotation.x = Math.PI / 2;
      this.root.add(ring);
    }

    this.addCollider(x, z, 1, 1, 0, 1.25);
  }

  buildMachineShop() {
    for (const [x, z] of [
      [-28, -13], [-28, -4], [-27, 5],
      [26, -13], [27, -3], [25, 8],
    ]) {
      this.buildMachine(x, z);
    }
    this.buildConveyor(25, 17);
  }

  buildMachine(x, z) {
    const m = this.materials;
    this.addBox(4.4, 0.45, 2.6, x, 0.225, z, m.metalDark);
    this.addBox(3.8, 1.35, 2.1, x, 1.1, z, m.metal);
    this.addBox(1.4, 0.8, 1.8, x - 0.8, 2.05, z, m.metalDark);
    this.addBox(0.65, 0.8, 0.15, x + 1.35, 1.65, z + 1.1, m.yellow);
    this.addBox(0.4, 0.32, 0.035, x + 1.35, 1.75, z + 1.19, m.glass, { castShadow: false });
    this.addBox(2.6, 0.12, 0.45, x + 0.3, 1.4, z + 1.15, m.rustLight);

    const spindle = this.addCylinder(0.3, 0.3, 1.6, x + 0.55, 1.75, z, m.rustLight, 16);
    spindle.rotation.z = Math.PI / 2;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 20), m.metalDark);
    wheel.position.set(x + 1.4, 1.2, z + 1.28);
    wheel.castShadow = true;
    this.root.add(wheel);

    for (const offset of [-0.13, 0, 0.13]) {
      const indicator = this.addCylinder(0.035, 0.035, 0.025, x + 1.35 + offset, 1.43, z + 1.2, m.glass, 8);
      indicator.rotation.x = Math.PI / 2;
    }
    this.addCollider(x, z, 4.5, 2.7, 0, 2.45);
  }

  buildStorageZones() {
    this.buildStorageRack(-29, 18);
    this.buildStorageRack(30, 17);
    this.buildStorageRack(29, -22);

    for (const [x, z, size, baseY = 0] of [
      [-25, 18, 1.4], [-24.8, 20, 1.1], [-25, 18, 1, 1.4],
      [27, 21, 1.5], [29, 21, 1.2], [-30, -20, 1.8],
      [-27.8, -20.5, 1.25], [28, -19.5, 1.3], [31, 12.5, 1.5],
      [-31, 11.5, 1.6], [-29.5, 12, 1.15],
    ]) {
      this.createCrate(x, z, size, baseY);
    }

    for (const [x, z] of [[-23, 17], [24, 22], [32, -15], [-31, -17]]) {
      this.createBarrel(x, z);
    }
  }

  buildStorageRack(x, z) {
    const m = this.materials;
    for (const offsetX of [-2.35, 2.35]) {
      for (const offsetZ of [-0.75, 0.75]) {
        this.addBox(0.14, 3.5, 0.14, x + offsetX, 1.75, z + offsetZ, m.rustLight);
      }
    }
    for (const y of [0.35, 1.45, 2.55, 3.45]) {
      this.addBox(5, 0.12, 1.8, x, y, z, m.metalDark);
    }
    for (const [offsetX, y, width] of [
      [-1.3, 0.85, 1.5], [0.7, 0.85, 1.8], [-1.1, 1.95, 1.7],
      [1.1, 1.95, 1.4], [-1.4, 3, 1.3], [0.6, 3, 1.9],
    ]) {
      this.addBox(width, 0.85, 1.25, x + offsetX, y, z, m.crate);
      this.addBox(width + 0.03, 0.09, 1.29, x + offsetX, y + 0.25, z, m.crateEdge);
    }
    this.addCollider(x, z, 5.1, 1.9, 0, 3.55);
  }

  buildGantryCrane() {
    const m = this.materials;
    for (const x of [-23, 23]) {
      this.addBox(0.85, 6.4, 0.85, x, 3.2, 1, m.rust, { collider: true });
      this.addBox(1.5, 0.35, 1.5, x, 0.175, 1, m.metalDark);
    }
    this.addBox(48, 0.65, 1.1, 0, 6.5, 1, m.rust);
    this.addBox(48, 0.16, 0.18, 0, 6.95, 0.65, m.metal);
    this.addBox(48, 0.16, 0.18, 0, 6.95, 1.35, m.metal);
    this.addBox(5.5, 0.55, 2.1, 4, 6.05, 1, m.yellow);
    this.addPipe(new THREE.Vector3(4, 5.8, 1), new THREE.Vector3(4, 3.8, 1), 0.055, m.metalDark);

    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.075, 8, 18, Math.PI * 1.55), m.metalDark);
    hook.position.set(4, 3.55, 1);
    hook.rotation.y = Math.PI / 2;
    hook.castShadow = true;
    this.root.add(hook);
  }

  buildFloorDetails() {
    const m = this.materials;
    for (const x of [-28, -21, 21, 28]) {
      this.addBox(0.13, 0.018, 45, x, 0.012, 0, m.yellow, { castShadow: false });
    }

    for (const z of [-22, -13, 14.8, 22]) {
      this.addBox(64, 0.018, 0.13, 0, 0.012, z, m.yellow, { castShadow: false });
    }

    for (const [x, z, scaleX, scaleZ] of [
      [-6, 10, 2.4, 1.2], [3, -1, 1.7, 2.6], [13, 3, 2.3, 1.1], [-17, -6, 1.8, 1.4],
      [-29, 16, 2.2, 1.3], [27, -18, 1.9, 2.4], [25, 16, 2.6, 1.1],
    ]) {
      const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 24), m.oil);
      puddle.position.set(x, 0.025, z);
      puddle.rotation.x = -Math.PI / 2;
      puddle.scale.set(scaleX, scaleZ, 1);
      puddle.receiveShadow = true;
      this.root.add(puddle);
    }

    for (let x = -30; x <= 30; x += 6) {
      this.addBox(0.025, 0.012, 49, x, 0.009, 0, m.concreteDark, { castShadow: false });
    }

    for (let z = -24; z <= 24; z += 6) {
      this.addBox(69, 0.012, 0.025, 0, 0.009, z, m.concreteDark, { castShadow: false });
    }
  }

  buildDebris() {
    const debris = [
      [-22, -15, 0.8, 0.25, 0.45, 0.4], [-20.8, -20.4, 0.5, 0.35, 0.7, -0.3],
      [22, 16, 1.1, 0.2, 0.35, 0.7], [21.2, 15.4, 0.6, 0.45, 0.45, 0.2],
      [-22, 4, 0.9, 0.18, 0.6, -0.6], [3, -17, 0.7, 0.3, 0.5, 0.5],
      [3.8, -16.6, 0.45, 0.5, 0.4, -0.2], [18, -15, 1, 0.16, 0.55, 0.9],
    ];

    for (const [x, z, width, height, depth, rotation] of debris) {
      const piece = this.addBox(width, height, depth, x, height / 2, z, this.materials.concreteDark);
      piece.rotation.y = rotation;
    }
  }

  buildDust() {
    const positions = new Float32Array(240 * 3);
    for (let index = 0; index < 240; index += 1) {
      const offset = index * 3;
      positions[offset] = Math.sin(index * 91.73) * 33;
      positions[offset + 1] = 0.5 + ((index * 37) % 100) / 100 * 6.5;
      positions[offset + 2] = Math.cos(index * 47.21) * 23;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xc5bda7,
      size: 0.035,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.dust = new THREE.Points(geometry, material);
    this.root.add(this.dust);
  }

  batchStaticMeshes() {
    this.root.updateMatrixWorld(true);
    const batches = new Map();
    const worldPosition = new THREE.Vector3();

    this.root.traverse((mesh) => {
      if (!mesh.isMesh || mesh.userData.noBatch || Array.isArray(mesh.material)) {
        return;
      }
      mesh.getWorldPosition(worldPosition);
      const zoneX = Math.floor(worldPosition.x / 36);
      const zoneZ = Math.floor(worldPosition.z / 36);
      const key = `${mesh.material.uuid}:${zoneX}:${zoneZ}:${mesh.castShadow}:${mesh.receiveShadow}`;
      if (!batches.has(key)) {
        batches.set(key, []);
      }
      batches.get(key).push(mesh);
    });

    for (const meshes of batches.values()) {
      if (meshes.length < 2) {
        continue;
      }
      const geometries = meshes.map((mesh) => mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
      const geometry = mergeGeometries(geometries, false);
      for (const item of geometries) {
        item.dispose();
      }
      if (!geometry) {
        continue;
      }

      const merged = new THREE.Mesh(geometry, meshes[0].material);
      merged.castShadow = meshes[0].castShadow;
      merged.receiveShadow = meshes[0].receiveShadow;
      merged.matrixAutoUpdate = false;
      this.root.add(merged);
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
    }
  }

  getSpawnPoint() {
    return new THREE.Vector3(0, 1.7, 15);
  }

  update(deltaTime) {
    this.elapsed += deltaTime;
    this.dust.rotation.y += deltaTime * 0.003;

    for (const lamp of this.lamps) {
      const variation = Math.sin(this.elapsed * 7 + lamp.phase) * 0.018
        + Math.sin(this.elapsed * 19 + lamp.phase * 2) * 0.009;
      lamp.light.intensity = lamp.baseIntensity * (0.985 + variation);
    }
  }
}
