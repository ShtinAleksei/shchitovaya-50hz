import type { GameState } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private humOsc1: OscillatorNode | null = null;
  private humOsc2: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private ozoneGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private samples = new Map<string, AudioBuffer>();
  private muted = false;
  private masterVolume = 0.8;
  private humVolume = 0.75;
  private initialized = false;
  private crackleTimer = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.masterVolume * 0.9;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Create reusable 2-second white noise buffer
    const sampleRate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, sampleRate * 2, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;

    // 50 Hz transformer hum (fundamental + 2nd harmonic through lowpass)
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 190;

    const humGain = ctx.createGain();
    humGain.gain.value = 0.0001;
    humFilter.connect(humGain);
    humGain.connect(master);
    this.humGain = humGain;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 50;
    const osc1Gain = ctx.createGain();
    osc1Gain.gain.value = 0.45;
    osc1.connect(osc1Gain);
    osc1Gain.connect(humFilter);
    osc1.start();
    this.humOsc1 = osc1;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 100;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.35;
    osc2.connect(osc2Gain);
    osc2Gain.connect(humFilter);
    osc2.start();
    this.humOsc2 = osc2;

    // Continuous ozone/static bed for high anomaly & silence collapse
    const ozoneSrc = ctx.createBufferSource();
    ozoneSrc.buffer = buffer;
    ozoneSrc.loop = true;

    const ozoneFilter = ctx.createBiquadFilter();
    ozoneFilter.type = 'bandpass';
    ozoneFilter.frequency.value = 4600;
    ozoneFilter.Q.value = 3.2;

    const ozoneGain = ctx.createGain();
    ozoneGain.gain.value = 0.0001;
    ozoneSrc.connect(ozoneFilter);
    ozoneFilter.connect(ozoneGain);
    ozoneGain.connect(master);
    ozoneSrc.start();
    this.ozoneGain = ozoneGain;

    this.initialized = true;
    void this.preloadOptionalSamples();
  }

  private async preloadOptionalSamples(): Promise<void> {
    if (!this.ctx) return;
    const names = [
      'switch',
      'fuse_pull',
      'fuse_insert',
      'jumper',
      'fuse_blow',
      'discharge',
      'dynamo',
      'strike',
      'knock'
    ];
    for (const name of names) {
      try {
        const res = await fetch(`./sfx/${name}.ogg`);
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('text/html')) continue;
        const arr = await res.arrayBuffer();
        const decoded = await this.ctx.decodeAudioData(arr);
        this.samples.set(name, decoded);
      } catch {
        // Optional sample missing -> silently use procedural synth fallback
      }
    }
  }

  private playSampleIfLoaded(name: string, gainVal = 0.8, pitchJitter = 0.05): boolean {
    const buf = this.samples.get(name);
    if (!buf || !this.ctx || !this.masterGain) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
    const g = this.ctx.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(this.masterGain);
    src.start();
    return true;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    this.applyMasterGain();
  }

  public setVolumes(masterVol: number, humVol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, masterVol));
    this.humVolume = Math.max(0, Math.min(1, humVol));
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.masterVolume * 0.9;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(state: GameState, dt: number): void {
    if (!this.initialized || !this.ctx || !this.humGain || !this.humOsc1 || !this.humOsc2 || !this.ozoneGain) {
      return;
    }

    const now = this.ctx.currentTime;

    if (state.mode !== 'playing') {
      const idleHum = state.mode === 'paused' ? 0.004 : 0.015;
      this.humGain.gain.setTargetAtTime(idleHum * this.humVolume, now, 0.12);
      this.ozoneGain.gain.setTargetAtTime(0.0001, now, 0.12);
    } else {
      // Track actual panel frequency for the hum pitch!
      const freq = Math.max(42, Math.min(58, state.frequency));
      this.humOsc1.frequency.setTargetAtTime(freq, now, 0.05);
      this.humOsc2.frequency.setTargetAtTime(freq * 2, now, 0.05);

      if (state.silenceActive || state.phantomSilenceTimer > 0) {
        this.humGain.gain.setTargetAtTime(0.0001, now, 0.015);
        this.ozoneGain.gain.setTargetAtTime(state.silenceActive ? 0.095 : 0.055, now, 0.03);
        this.crackleTimer -= dt;
        if (this.crackleTimer <= 0) {
          this.playOzoneTick(state.silenceActive ? 0.14 : 0.09);
          this.crackleTimer = 0.07 + Math.random() * 0.12;
        }
      } else {
        const poweredCount = state.consumers.filter((c) => c.powered).length;
        const targetHum = (0.045 + poweredCount * 0.025 + state.surgeIntensity * 0.04) * this.humVolume;
        this.humGain.gain.setTargetAtTime(Math.max(0.0001, targetHum), now, 0.08);

        const anomalyRatio = Math.max(0, (state.anomaly - 40) / 60);
        this.ozoneGain.gain.setTargetAtTime(0.0001 + anomalyRatio * 0.035, now, 0.1);

        if (state.anomaly > 52) {
          this.crackleTimer -= dt;
          if (this.crackleTimer <= 0) {
            this.playOzoneTick(0.03 + anomalyRatio * 0.08);
            this.crackleTimer = Math.max(0.09, 0.6 - anomalyRatio * 0.48) * (0.6 + Math.random() * 0.8);
          }
        }
      }
    }

    // One-shot events ALWAYS play even on the exact frame mode switches to victory/gameover!
    const e = state.events;
    if (e.switchFlip) this.playSwitchClick(1.0);
    if (e.sabotageFlip) this.playSwitchClick(1.3);
    if (e.latrTick) this.playDetentTick();
    if (e.fusePull) this.playFuseClunk(240);
    if (e.fuseInsert) this.playFuseClunk(360);
    if (e.jumperInstall) this.playFuseClunk(520);
    if (e.fuseBlow) this.playFuseBlow();
    if (e.jumperBlowout) this.playJumperBlowout();
    if (e.dynamoPump) this.playDynamoWhirr();
    if (e.groundDischarge) this.playGroundDischarge();
    if (e.anomalyStrike) this.playAnomalyStrike();
    if (e.doorKnock) this.playDoorKnock(e.doorKnockPan);
    if (e.priorityPing) this.playRelayPing();
    if (e.eventSuccess) this.playEventSuccess();
    if (e.eventFail) this.playEventFail();
    if (e.gameOver && !e.anomalyStrike) this.playPowerDown();
    if (e.victory) this.playShiftBell();
  }

  private playOzoneTick(gainVal: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3400 + Math.random() * 2500;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.03);
  }

  private playSwitchClick(volume: number): void {
    if (this.playSampleIfLoaded('switch', 0.75 * volume, 0.06)) return;
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Metallic snap
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 2.0;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.28 * volume, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, 0, 0.04);

    // Cabinet body thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.045);

    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.32 * volume, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playUiClick(heavy = false): void {
    if (this.muted || !this.initialized || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Tactile Soviet bakelite microswitch click
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = heavy ? 1450 : 2100;
    bp.Q.value = 2.4;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(heavy ? 0.18 : 0.12, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, 0.026);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 64 : 92, now + 0.028);

    const og = this.ctx.createGain();
    og.gain.setValueAtTime(heavy ? 0.2 : 0.13, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  private playDetentTick(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Meatier bakelite/coil mechanical detent thud
    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, now);
    body.frequency.exponentialRampToValueAtTime(66, now + 0.028);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.14, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    body.connect(bg);
    bg.connect(this.masterGain);
    body.start(now);
    body.stop(now + 0.036);

    // 2. Crisp core click (kept from original character, slightly warmed)
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.017);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.022);

    // 3. Subtle carbon-brush / coil-winding friction grit
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1280;
    bp.Q.value = 2.0;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.09, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.022);
  }

  private playFuseClunk(freq: number): void {
    const key = freq > 450 ? 'jumper' : freq < 300 ? 'fuse_pull' : 'fuse_insert';
    if (this.playSampleIfLoaded(key, 0.7, 0.05)) return;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.07);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private playFuseBlow(): void {
    if (this.playSampleIfLoaded('fuse_blow', 0.85, 0.06)) return;
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.25);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0, 0.3);
  }

  private playDynamoWhirr(): void {
    if (this.playSampleIfLoaded('dynamo', 0.65, 0.05)) return;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Realistic Soviet hand-crank dynamo micro-generator («жучок-фонарь»):
    // Zero white-noise snow crunch — pure mechanical lever click + copper-coil rotor spin!
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 780;
    lp.Q.value = 1.6;
    lp.connect(this.masterGain);

    // 1. Crisp metal lever press click
    const click = this.ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(420, now);
    click.frequency.exponentialRampToValueAtTime(125, now + 0.02);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.14, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
    click.connect(cg);
    cg.connect(lp);
    click.start(now);
    click.stop(now + 0.028);

    // 2. Micro-generator rotor spin-up and coast-down (fundamental + 2nd harmonic)
    const rotor1 = this.ctx.createOscillator();
    rotor1.type = 'triangle';
    rotor1.frequency.setValueAtTime(145, now);
    rotor1.frequency.exponentialRampToValueAtTime(325, now + 0.085);
    rotor1.frequency.exponentialRampToValueAtTime(185, now + 0.22);
    const r1g = this.ctx.createGain();
    r1g.gain.setValueAtTime(0.001, now);
    r1g.gain.linearRampToValueAtTime(0.12, now + 0.025);
    r1g.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
    rotor1.connect(r1g);
    r1g.connect(lp);
    rotor1.start(now);
    rotor1.stop(now + 0.24);

    const rotor2 = this.ctx.createOscillator();
    rotor2.type = 'sine';
    rotor2.frequency.setValueAtTime(290, now);
    rotor2.frequency.exponentialRampToValueAtTime(650, now + 0.085);
    rotor2.frequency.exponentialRampToValueAtTime(370, now + 0.22);
    const r2g = this.ctx.createGain();
    r2g.gain.setValueAtTime(0.001, now);
    r2g.gain.linearRampToValueAtTime(0.055, now + 0.025);
    r2g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    rotor2.connect(r2g);
    r2g.connect(lp);
    rotor2.start(now);
    rotor2.stop(now + 0.24);

    // 3. Tiny brass gear-teeth ticks along the spin
    const gearTimes = [0.015, 0.045, 0.078, 0.115];
    const gearFreqs = [540, 620, 660, 580];
    for (let i = 0; i < gearTimes.length; i++) {
      const t = now + gearTimes[i];
      const tick = this.ctx.createOscillator();
      tick.type = 'sine';
      tick.frequency.setValueAtTime(gearFreqs[i], t);
      tick.frequency.exponentialRampToValueAtTime(gearFreqs[i] * 0.6, t + 0.009);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.042, t);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.011);
      tick.connect(tg);
      tg.connect(lp);
      tick.start(t);
      tick.stop(t + 0.014);
    }
  }

  private playGroundDischarge(): void {
    if (this.playSampleIfLoaded('discharge', 0.95, 0.04)) return;
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Warm soft-clipping saturator so heavy bass hits hard even on small phone speakers!
    const shaper = this.ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 2.4);
    }
    shaper.curve = curve;

    const bassLp = this.ctx.createBiquadFilter();
    bassLp.type = 'lowpass';
    bassLp.frequency.setValueAtTime(240, now);
    bassLp.frequency.exponentialRampToValueAtTime(95, now + 0.65);
    bassLp.Q.value = 1.1;
    shaper.connect(bassLp);
    bassLp.connect(this.masterGain);

    // 1. Massive sub-bass drop (86 -> 26 Hz)
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(86, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.7);
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(1.15, now);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
    sub.connect(subG);
    subG.connect(shaper);
    sub.start(now);
    sub.stop(now + 0.78);

    // 2. Thick punchy bass harmonic body (138 -> 44 Hz) — gives chesty weight on phones
    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(138, now);
    body.frequency.exponentialRampToValueAtTime(44, now + 0.52);
    const bodyG = this.ctx.createGain();
    bodyG.gain.setValueAtTime(0.85, now);
    bodyG.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    body.connect(bodyG);
    bodyG.connect(shaper);
    body.start(now);
    body.stop(now + 0.6);

    // 3. Heavy switchgear contactor slam (180 -> 48 Hz)
    const slam = this.ctx.createOscillator();
    slam.type = 'sine';
    slam.frequency.setValueAtTime(180, now);
    slam.frequency.exponentialRampToValueAtTime(48, now + 0.12);
    const slamG = this.ctx.createGain();
    slamG.gain.setValueAtTime(0.85, now);
    slamG.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    slam.connect(slamG);
    slamG.connect(shaper);
    slam.start(now);
    slam.stop(now + 0.17);

    // 4. Deep muffled earth-shunt rumble (very dark lowpass noise)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(72, now + 0.62);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.52, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, 0, 0.72);
  }

  private playJumperBlowout(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Heavy molten copper pop + short circuit bang
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 0.42);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.58, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, 0, 0.48);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.35);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.45, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  private playAnomalyStrike(): void {
    if (this.playSampleIfLoaded('strike', 0.95, 0.04)) return;
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.6, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.78);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.45, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    src.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, 0, 0.5);
  }

  private playRelayPing(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private playEventSuccess(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [587, 880];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.09;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  private playEventFail(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private playDoorKnock(pan = 0): void {
    if (this.playSampleIfLoaded('knock', 0.75, 0.05)) return;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Directional stereo panner for creepy left/right corridor knocks
    let dest: AudioNode = this.masterGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
      panner.connect(this.masterGain);
      dest = panner;
    }

    // Two hollow metallic knocks from the dark corridor
    [0, 0.34].forEach((offset) => {
      const t = now + offset;
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(112, t);
      osc.frequency.exponentialRampToValueAtTime(44, t + 0.15);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.21);
    });
  }

  private playPowerDown(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.75);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.85);
  }

  private playShiftBell(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.28;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 + i * 140, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.42);
    }
  }
}
