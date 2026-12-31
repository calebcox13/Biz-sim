// Ears and mouth, using the speech built into Edge and Chrome. No extra account or fee.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;

export class Voice {
  constructor({ meter = true, onWord, onSpeaking, onHeard, onListening, onLevel, onProblem }) {
    Object.assign(this, { meter, onWord, onSpeaking, onHeard, onListening, onLevel, onProblem });
    this.queue = 0;
    this.canListen = Boolean(Recognition) && window.isSecureContext;
    synth?.getVoices(); // starts loading the list
  }

  voices() { return (synth?.getVoices() ?? []).filter((v) => v.lang.startsWith(navigator.language.slice(0, 2)) || v.lang.startsWith("en")); }

  #pick(name) {
    const all = this.voices();
    const british = all.filter((v) => v.lang.replace("_", "-") === "en-GB");
    return all.find((v) => v.name === name)
      ?? british.find((v) => /ryan|thomas|daniel|arthur|george|uk english male/i.test(v.name))
      ?? all.find((v) => /natural/i.test(v.name)) ?? british[0] ?? all.find((v) => v.default) ?? null;
  }

  /** Queues text sentence by sentence; long single utterances get cut off by some browsers. */
  say(text, { name, rate }) {
    const clean = text.replace(/https?:\/\/\S+/g, "a link").replace(/[*_#`>|]/g, "").trim();
    if (!clean || !synth) return;
    this.stopListening();
    for (const part of clean.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|[.!?]+|\n|$)/g) ?? [clean]) {
      if (!/[\p{L}\p{N}]/u.test(part)) continue;
      const u = new SpeechSynthesisUtterance(part.trim());
      u.voice = this.#pick(name);
      if (u.voice) u.lang = u.voice.lang;
      u.rate = rate;
      this.queue++;
      (this.keep ??= new Set()).add(u); // browsers forget utterances nobody holds on to
      let over = false;
      const end = () => {
        if (over) return;
        over = true;
        this.keep.delete(u);
        if (--this.queue === 0) this.onSpeaking(false);
      };
      u.onstart = () => this.onSpeaking(true);
      u.onboundary = () => this.onWord();
      u.onend = end;
      u.onerror = (e) => { if (e.error === "not-allowed") this.onProblem("blocked", clean); end(); };
      synth.speak(u);
    }
  }

  /** Phones only allow speech that starts from a tap, so claim that right while the finger is down. */
  warmUp() { synth?.speak(new SpeechSynthesisUtterance(" ")); }

  hush() { synth?.cancel(); }
  get speaking() { return this.queue > 0; }

  listen() {
    if (!Recognition) return this.onProblem("no-speech-support");
    if (this.ear) return;
    this.hush();
    const ear = this.ear = new Recognition();
    ear.lang = navigator.language || "en-US";
    ear.interimResults = true;
    let failed = false;
    ear.onresult = (e) => {
      const r = [...e.results].map((x) => x[0].transcript).join("").trim();
      this.onHeard(r, e.results[e.results.length - 1].isFinal);
    };
    ear.onerror = (e) => {
      if (["no-speech", "aborted"].includes(e.error)) return;
      failed = true;
      this.onProblem(e.error);
    };
    ear.onend = () => {
      if (this.ear !== ear) return;
      this.ear = null;
      this.#meter(false);
      this.onListening(false, failed);
    };
    ear.start();
    this.onListening(true, false);
    if (this.meter) this.#meter(true);
  }

  stopListening() { this.ear?.abort(); }

  // Real microphone level, so the robot visibly hears you.
  async #meter(on) {
    if (!on) {
      cancelAnimationFrame(this.loop);
      this.mic?.getTracks().forEach((t) => t.stop());
      this.sound?.close();
      this.mic = this.sound = null;
      this.onLevel(0);
      return;
    }
    const mic = await navigator.mediaDevices?.getUserMedia({ audio: true }).catch(() => null);
    if (!mic) return;
    if (!this.ear || this.mic) return mic.getTracks().forEach((t) => t.stop());
    this.mic = mic;
    this.sound = new AudioContext();
    const meter = this.sound.createAnalyser();
    meter.fftSize = 512;
    this.sound.createMediaStreamSource(mic).connect(meter);
    const wave = new Float32Array(meter.fftSize);
    const read = () => {
      meter.getFloatTimeDomainData(wave);
      this.onLevel(Math.min(0.9, Math.sqrt(wave.reduce((n, x) => n + x * x, 0) / wave.length) * 7));
      this.loop = requestAnimationFrame(read);
    };
    read();
  }
}
