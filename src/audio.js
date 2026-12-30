export class GameAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.noiseBuffer = null;
  }

  unlock() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      return false;
    }
    if (!this.context) {
      this.context = new AudioContextClass();
      this.master = this.context.createDynamicsCompressor();
      this.master.threshold.value = -12;
      this.master.knee.value = 12;
      this.master.ratio.value = 8;
      this.master.attack.value = 0.003;
      this.master.release.value = 0.15;
      this.master.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer();
    }
    if (this.context.state === "suspended") {
      this.context.resume().catch(() => {});
    }
    return true;
  }

  suspend() {
    if (this.context?.state === "running") {
      this.context.suspend().catch(() => {});
    }
  }

  createNoiseBuffer() {
    const length = this.context.sampleRate * 2;
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    let previous = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      previous = (previous + white * 0.02) / 1.02;
      samples[index] = white * 0.75 + previous * 3.5;
    }
    return buffer;
  }

  updateListener(camera) {
    if (!this.context || this.context.state !== "running") {
      return;
    }
    camera.updateMatrixWorld();
    const matrix = camera.matrixWorld.elements;
    const listener = this.context.listener;
    if (listener.positionX) {
      listener.positionX.value = camera.position.x;
      listener.positionY.value = camera.position.y;
      listener.positionZ.value = camera.position.z;
      listener.forwardX.value = -matrix[8];
      listener.forwardY.value = -matrix[9];
      listener.forwardZ.value = -matrix[10];
      listener.upX.value = matrix[4];
      listener.upY.value = matrix[5];
      listener.upZ.value = matrix[6];
    } else {
      listener.setPosition(camera.position.x, camera.position.y, camera.position.z);
      listener.setOrientation(-matrix[8], -matrix[9], -matrix[10], matrix[4], matrix[5], matrix[6]);
    }
  }

  createBus(volume, position) {
    const input = this.context.createGain();
    input.gain.value = volume;
    let panner = null;
    if (position) {
      panner = this.context.createPanner();
      panner.panningModel = "HRTF";
      panner.distanceModel = "inverse";
      panner.refDistance = 2;
      panner.maxDistance = 45;
      panner.rolloffFactor = 1.25;
      if (panner.positionX) {
        panner.positionX.value = position.x;
        panner.positionY.value = position.y;
        panner.positionZ.value = position.z;
      } else {
        panner.setPosition(position.x, position.y, position.z);
      }
      input.connect(panner);
      panner.connect(this.master);
    } else {
      input.connect(this.master);
    }
    return { input, panner, pending: 0 };
  }

  register(source, bus, nodes) {
    bus.pending += 1;
    source.onended = () => {
      source.disconnect();
      for (const node of nodes) {
        node.disconnect();
      }
      bus.pending -= 1;
      if (bus.pending === 0) {
        bus.input.disconnect();
        bus.panner?.disconnect();
      }
    };
  }

  noise(bus, start, duration, volume, frequency, type = "bandpass", rate = 1) {
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.playbackRate.value = rate;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = type === "bandpass" ? 0.8 : 0.4;
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(volume, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(bus.input);
    this.register(source, bus, [filter, envelope]);
    source.start(start);
    source.stop(start + duration);
  }

  tone(bus, start, duration, volume, fromFrequency, toFrequency, type = "sine") {
    const oscillator = this.context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(fromFrequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(toFrequency, start + duration);
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(volume, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(bus.input);
    this.register(oscillator, bus, [envelope]);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }

  play(name, position = null) {
    if (!this.context || this.context.state !== "running") {
      return;
    }
    const now = this.context.currentTime;
    let bus;
    switch (name) {
      case "rifle":
        bus = this.createBus(0.48, position);
        this.noise(bus, now, 0.13, 0.75, 3200, "lowpass", 1.2);
        this.noise(bus, now, 0.035, 0.4, 4500, "highpass");
        this.tone(bus, now, 0.11, 0.5, 150, 48, "triangle");
        break;
      case "pistol":
        bus = this.createBus(0.42, position);
        this.noise(bus, now, 0.1, 0.75, 1600, "bandpass", 0.9);
        this.noise(bus, now, 0.04, 0.35, 5000, "highpass");
        this.tone(bus, now, 0.13, 0.45, 210, 70, "square");
        break;
      case "wall":
        bus = this.createBus(0.22, position);
        this.noise(bus, now, 0.07, 0.7, 2400, "highpass");
        this.tone(bus, now, 0.06, 0.12, 1100, 430);
        break;
      case "robotHit":
        bus = this.createBus(0.3, position);
        this.noise(bus, now, 0.05, 0.3, 3500, "highpass");
        this.tone(bus, now, 0.16, 0.14, 620, 510, "triangle");
        this.tone(bus, now, 0.12, 0.07, 970, 760, "sine");
        break;
      case "robotDown":
        bus = this.createBus(0.42, position);
        this.noise(bus, now, 0.35, 0.7, 900, "lowpass", 0.75);
        this.tone(bus, now, 0.45, 0.5, 180, 35, "sawtooth");
        break;
      case "playerHit":
        bus = this.createBus(0.45, position);
        this.noise(bus, now, 0.14, 0.35, 600, "lowpass");
        this.tone(bus, now, 0.25, 0.8, 95, 40);
        break;
      case "step":
        bus = this.createBus(0.16, position);
        this.noise(bus, now, 0.07, 0.7, 420, "bandpass", 0.8);
        this.tone(bus, now, 0.07, 0.25, 90, 50);
        break;
      case "crouchStep":
        bus = this.createBus(0.07, position);
        this.noise(bus, now, 0.08, 0.6, 330, "bandpass", 0.65);
        break;
      case "runStep":
        bus = this.createBus(0.22, position);
        this.noise(bus, now, 0.08, 0.8, 480, "bandpass", 1.1);
        this.tone(bus, now, 0.08, 0.3, 100, 45);
        break;
      case "robotStep":
        bus = this.createBus(0.22, position);
        this.noise(bus, now, 0.045, 0.4, 1200, "highpass");
        this.tone(bus, now, 0.06, 0.2, 180, 90, "square");
        break;
      case "reloadStart":
        bus = this.createBus(0.22, position);
        this.tone(bus, now, 0.04, 0.2, 380, 240, "square");
        this.tone(bus, now + 0.1, 0.05, 0.16, 520, 330, "square");
        break;
      case "reloadEnd":
        bus = this.createBus(0.25, position);
        this.tone(bus, now, 0.045, 0.2, 330, 520, "square");
        this.tone(bus, now + 0.065, 0.04, 0.14, 640, 410, "square");
        break;
      case "knife":
        bus = this.createBus(0.18, position);
        this.noise(bus, now, 0.12, 0.5, 1100, "bandpass", 1.4);
        break;
      case "enemyShot":
        bus = this.createBus(0.28, position);
        this.noise(bus, now, 0.08, 0.5, 2000, "bandpass");
        this.tone(bus, now, 0.15, 0.35, 250, 80, "sawtooth");
        break;
      case "charge":
        bus = this.createBus(0.16, position);
        this.tone(bus, now, 0.48, 0.1, 220, 880, "sine");
        this.tone(bus, now, 0.5, 0.06, 440, 1320, "triangle");
        break;
      case "wave":
        bus = this.createBus(0.22, position);
        this.tone(bus, now, 0.09, 0.18, 520, 520, "sine");
        this.tone(bus, now + 0.14, 0.12, 0.18, 780, 780, "sine");
        break;
      case "countdown":
        bus = this.createBus(0.12, position);
        this.tone(bus, now, 0.06, 0.12, 680, 540, "sine");
        break;
    }
  }
}
