import type { RideSound } from "./tivoli-kit";
import type { GhostCue } from "./tivoli-ghost";

/** Synthesised fairground sound: organ waltz, crowd, ride noise and haunted-house effects. */
export type FairCue = NonNullable<RideSound["cue"]> | GhostCue | "scream";

export interface FairState {
  /** 0..1 closeness to the park. */
  park: number;
  /** 0..1 closeness to the carousel organ. */
  organ: number;
  /** The ride the player sits in. */
  ride: RideSound | null;
  /** Inside the haunted house. */
  ghost: boolean;
  /** 0..1 roar of a passing coaster train heard from the ground. */
  train: number;
}

// An original 16-bar waltz: [midi note, beats].
const MELODY: [number, number][] = [
  [76, 1], [79, 1], [84, 1], [83, 2], [81, 1], [79, 1], [77, 1], [76, 1], [74, 3],
  [77, 1], [81, 1], [86, 1], [84, 2], [83, 1], [81, 1], [79, 1], [77, 1], [76, 3],
  [76, 1], [79, 1], [84, 1], [88, 2], [86, 1], [84, 1], [81, 1], [77, 1], [76, 2], [79, 1],
  [77, 1], [74, 1], [71, 1], [72, 1], [76, 1], [79, 1], [74, 1.5], [76, 0.5], [74, 1], [72, 3],
];
const CHORDS: [number, number[]][] = [
  [48, [60, 64, 67]], [43, [59, 62, 67]], [48, [60, 64, 67]], [43, [59, 62, 65]],
  [41, [60, 65, 69]], [43, [59, 62, 67]], [41, [60, 65, 69]], [48, [60, 64, 67]],
  [48, [60, 64, 67]], [48, [60, 64, 67]], [41, [60, 65, 69]], [48, [60, 64, 67]],
  [43, [59, 62, 67]], [48, [60, 64, 67]], [43, [59, 62, 65]], [48, [60, 64, 67]],
];
const BEAT = 60 / 156;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class FairAudio {
  private context: AudioContext | undefined;
  private out: GainNode | undefined;
  private noise: AudioBuffer | undefined;
  private music: GainNode | undefined;
  private crowd: GainNode | undefined;
  private wind: GainNode | undefined;
  private windFilter: BiquadFilterNode | undefined;
  private rumble: GainNode | undefined;
  private rumbleTone: OscillatorNode | undefined;
  private drone: GainNode | undefined;
  private nextNote = 0;
  private noteIndex = 0;
  private beatInBar = 0;
  private bar = 0;
  private nextBeat = 0;
  private nextClick = 0;
  /** Volume of the cue being created, for sounds heard from a distance. */
  private level = 1;

  connect(context: AudioContext, destination: AudioNode): void {
    this.context = context;
    this.out = context.createGain();
    this.out.gain.value = 1.4;
    this.out.connect(destination);
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    this.music = this.gain(0);
    const organ = context.createBiquadFilter();
    organ.type = "lowpass";
    organ.frequency.value = 2600;
    this.music.disconnect();
    this.music.connect(organ).connect(this.out);
    this.crowd = this.loop(this.bandpass(700, 0.6), 0);
    this.windFilter = this.bandpass(900, 0.5);
    this.wind = this.loop(this.windFilter, 0);
    this.rumble = this.loop(this.lowpass(140), 0);
    this.rumbleTone = context.createOscillator();
    this.rumbleTone.type = "triangle";
    this.rumbleTone.frequency.value = 48;
    this.rumbleTone.connect(this.rumble);
    this.rumbleTone.start();
    this.drone = this.gain(0);
    for (const [frequency, level] of [[55, 0.5], [55.6, 0.5], [82.4, 0.25], [110.3, 0.15]] as const) {
      const osc = context.createOscillator();
      osc.frequency.value = frequency;
      const g = context.createGain();
      g.gain.value = level;
      osc.connect(g).connect(this.drone);
      osc.start();
    }
    this.nextNote = this.nextBeat = context.currentTime + 0.1;
  }

  private gain(value: number): GainNode {
    const g = this.context!.createGain();
    g.gain.value = value;
    g.connect(this.out!);
    return g;
  }

  private bandpass(frequency: number, q: number): BiquadFilterNode {
    const f = this.context!.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  }

  private lowpass(frequency: number): BiquadFilterNode {
    const f = this.context!.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = frequency;
    return f;
  }

  /** Looping noise through a filter into its own volume control. */
  private loop(filter: BiquadFilterNode, value: number): GainNode {
    const source = this.context!.createBufferSource();
    source.buffer = this.noise!;
    source.loop = true;
    const g = this.gain(value);
    source.connect(filter).connect(g);
    source.start();
    return g;
  }

  update(state: FairState): void {
    const ctx = this.context;
    if (!ctx || !this.music) return;
    const now = ctx.currentTime;
    const riding = state.ride;
    const ride = riding ?? { wind: 0, rumble: 0, clicks: 0, scream: false };
    const musicLevel = state.ghost ? 0 : Math.max(state.park * 0.32, state.organ) * (riding ? 1 - ride.wind * 0.6 : 1);
    this.music.gain.setTargetAtTime(musicLevel * 0.5, now, 0.4);
    this.crowd!.gain.setTargetAtTime(state.ghost ? 0 : state.park * 0.18 * (1 - ride.wind * 0.7), now, 0.6);
    this.wind!.gain.setTargetAtTime(ride.wind * ride.wind * 1.6, now, 0.08);
    this.windFilter!.frequency.setTargetAtTime(500 + ride.wind * 2400, now, 0.1);
    this.rumble!.gain.setTargetAtTime(Math.max(ride.rumble * 0.9, state.train * 0.6), now, 0.08);
    this.rumbleTone!.frequency.setTargetAtTime(40 + Math.max(ride.rumble, state.train) * 50, now, 0.1);
    this.drone!.gain.setTargetAtTime(state.ghost ? 0.12 : 0, now, 0.8);
    if (ride.clicks > 0 && now >= this.nextClick) {
      this.nextClick = now + 1 / ride.clicks;
      this.click(now, 0.25);
    } else if (ride.clicks === 0) this.nextClick = now;
    if (ride.scream) this.cue("scream");
    if (ride.cue) this.cue(ride.cue);
    if (musicLevel > 0.001) this.scheduleMusic(now);
    else {
      // Start the waltz from the top next time it is heard.
      this.nextNote = this.nextBeat = now + 0.1;
      this.noteIndex = this.bar = this.beatInBar = 0;
    }
  }

  private scheduleMusic(now: number): void {
    while (this.nextNote < now + 0.25) {
      const [note, beats] = MELODY[this.noteIndex];
      this.organNote(hz(note), this.nextNote, beats * BEAT * 0.92, 0.16);
      this.nextNote += beats * BEAT;
      this.noteIndex = (this.noteIndex + 1) % MELODY.length;
    }
    while (this.nextBeat < now + 0.25) {
      const [root, chord] = CHORDS[this.bar % CHORDS.length];
      if (this.beatInBar === 0) this.organNote(hz(root), this.nextBeat, BEAT * 0.8, 0.22, "triangle");
      else for (const n of chord) this.organNote(hz(n), this.nextBeat, BEAT * 0.35, 0.05, "square");
      this.nextBeat += BEAT;
      this.beatInBar = (this.beatInBar + 1) % 3;
      if (this.beatInBar === 0) this.bar++;
    }
  }

  private organNote(frequency: number, at: number, length: number, level: number, type: OscillatorType = "square"): void {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const flute = ctx.createOscillator();
    flute.frequency.value = frequency * 2;
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 5.5;
    const depth = ctx.createGain();
    depth.gain.value = frequency * 0.006;
    vibrato.connect(depth).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.015);
    g.gain.setTargetAtTime(level * 0.7, at + 0.05, 0.1);
    g.gain.setTargetAtTime(0, at + length, 0.04);
    const fluteGain = ctx.createGain();
    fluteGain.gain.value = 0.35;
    osc.connect(g);
    flute.connect(fluteGain).connect(g);
    g.connect(this.music!);
    for (const node of [osc, flute, vibrato]) { node.start(at); node.stop(at + length + 0.3); }
    osc.onended = () => { g.disconnect(); fluteGain.disconnect(); depth.disconnect(); };
  }

  private burst(at: number, length: number, filter: BiquadFilterNode, level: number, decay = length / 3): void {
    const ctx = this.context!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level * this.level, at);
    g.gain.setTargetAtTime(0, at + 0.01, decay);
    source.connect(filter).connect(g).connect(this.out!);
    source.start(at, Math.random());
    source.stop(at + length);
    source.onended = () => g.disconnect();
  }

  private tone(frequency: number, at: number, length: number, level: number, type: OscillatorType = "sine", glideTo?: number, filter?: BiquadFilterNode): OscillatorNode {
    const ctx = this.context!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, at);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level * this.level, at + 0.02);
    g.gain.setTargetAtTime(0, at + length * 0.6, length * 0.2);
    if (filter) osc.connect(filter).connect(g);
    else osc.connect(g);
    g.connect(this.out!);
    osc.start(at);
    osc.stop(at + length + 0.5);
    osc.onended = () => g.disconnect();
    return osc;
  }

  private click(at: number, level: number): void {
    this.burst(at, 0.03, this.bandpass(2600, 3), level, 0.006);
  }

  /** A cheerful group "wheee!": formant-filtered voices gliding up and down. */
  private scream(at: number, level: number): void {
    const ctx = this.context!;
    for (let v = 0; v < 4; v++) {
      const start = at + v * 0.08;
      const base = 380 + v * 90 + Math.random() * 60;
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.linearRampToValueAtTime(base * 1.6, start + 0.35);
      osc.frequency.linearRampToValueAtTime(base * 1.25, start + 1.6);
      const vibrato = ctx.createOscillator();
      vibrato.frequency.value = 6 + v;
      const depth = ctx.createGain();
      depth.gain.value = 14;
      vibrato.connect(depth).connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(level * this.level, start + 0.1);
      g.gain.setTargetAtTime(0, start + 1.1, 0.25);
      const f1 = this.bandpass(900, 6), f2 = this.bandpass(1500, 8);
      osc.connect(f1).connect(g);
      osc.connect(f2).connect(g);
      g.connect(this.out!);
      osc.start(start);
      vibrato.start(start);
      osc.stop(start + 2.2);
      vibrato.stop(start + 2.2);
      osc.onended = () => { g.disconnect(); depth.disconnect(); };
    }
  }

  cue(name: FairCue, volume = 1): void {
    const ctx = this.context;
    if (!ctx || !this.out) return;
    const t = ctx.currentTime + 0.01;
    this.level = volume;
    switch (name) {
      case "scream": this.scream(t, 0.16); break;
      case "bell": for (let k = 0; k < 3; k++) { this.tone(1320, t + k * 0.16, 0.5, 0.08); this.tone(1980, t + k * 0.16, 0.4, 0.03); } break;
      case "release": this.burst(t, 0.6, this.bandpass(4200, 0.8), 0.25, 0.18); break;
      case "brake": this.burst(t, 1.4, this.bandpass(700, 0.7), 0.35, 0.4); this.tone(220, t, 1.2, 0.05, "sawtooth", 90); break;
      case "bump": this.tone(70, t, 0.25, 0.4, "sine", 40); this.burst(t, 0.12, this.lowpass(900), 0.35, 0.03); break;
      case "slam": this.tone(55, t, 0.5, 0.6, "sine", 35); this.burst(t, 0.4, this.lowpass(600), 0.6, 0.08); break;
      case "clock": for (let k = 0; k < 3; k++) { this.tone(196, t + k * 1.1, 2, 0.18); this.tone(392.5, t + k * 1.1, 1.5, 0.06); } break;
      case "knock": for (let k = 0; k < 3; k++) this.burst(t + k * 0.22, 0.1, this.bandpass(320, 2), 0.5, 0.025); break;
      case "whoosh": {
        const f = this.bandpass(300, 1);
        f.frequency.setValueAtTime(300, t);
        f.frequency.exponentialRampToValueAtTime(2400, t + 0.7);
        f.frequency.exponentialRampToValueAtTime(400, t + 1.4);
        this.burst(t, 1.5, f, 0.45, 0.6);
        this.tone(330, t + 0.2, 1.6, 0.06, "sine", 200);
        break;
      }
      case "boo": this.tone(310, t, 1.6, 0.12, "sine", 210); break;
      case "shh": this.burst(t, 1.1, this.bandpass(4200, 1.4), 0.35, 0.35); break;
      case "rattle": for (let k = 0; k < 10; k++) this.burst(t + k * 0.06 + Math.random() * 0.03, 0.04, this.bandpass(1800 + Math.random() * 1500, 4), 0.25, 0.01); break;
      case "spider":
        for (const n of [61, 62, 67, 68]) this.tone(hz(n), t, 0.9, 0.06, "square");
        this.burst(t, 0.5, this.bandpass(1800, 0.8), 0.3, 0.12);
        break;
      case "creak": this.tone(70, t, 0.9, 0.3, "sawtooth", 110, this.bandpass(900, 6)); break;
      case "laugh": for (let k = 0; k < 6; k++) { this.tone(180 - k * 8, t + k * 0.17, 0.14, 0.14, "sawtooth", 140 - k * 6); this.burst(t + k * 0.17, 0.1, this.bandpass(1200, 2), 0.08, 0.04); } break;
      case "thunder": this.burst(t + 0.15, 2.6, this.lowpass(220), 1.1, 0.8); this.burst(t + 0.1, 0.4, this.lowpass(1200), 0.5, 0.12); break;
      case "bats": for (let k = 0; k < 9; k++) this.tone(4200 + Math.random() * 2500, t + k * 0.09 + Math.random() * 0.05, 0.05, 0.035, "sine", 3000); break;
    }
    this.level = 1;
  }
}
