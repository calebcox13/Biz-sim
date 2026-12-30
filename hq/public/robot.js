// The face in the middle. Eyes, mouth and the ring around it all move with the voice.
const NS = "http://www.w3.org/2000/svg";
const el = (name, attrs, parent) => {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.append(e);
  return e;
};
const TICKS = 84;
const BARS = 11;

export class Robot {
  mode = "idle"; // off, idle, listening, thinking, speaking
  level = 0;
  #energy = 0;
  #kick = 0;
  #look = { x: 0, y: 0 };
  #eyes = { x: 0, y: 0 };
  #blinkAt = 2000;
  #calm = matchMedia("(prefers-reduced-motion: reduce)");

  constructor() {
    const svg = this.svg = el("svg", { id: "bot-face", viewBox: "-200 -200 400 400", role: "img" });
    this.ring = Array.from({ length: TICKS }, (_, i) => el("line", { "stroke-width": 3, "stroke-linecap": "round", transform: `rotate(${(i * 360) / TICKS})` }, svg));
    this.head = el("g", {}, svg);
    // The antenna is a squeegee. Of course it is.
    this.squeegee = el("g", {}, this.head);
    el("path", { d: "M0 -84V-122", stroke: "var(--brass-fill)", "stroke-width": 7 }, this.squeegee);
    el("rect", { x: -36, y: -132, width: 72, height: 11, rx: 4, fill: "var(--brass-fill)" }, this.squeegee);
    el("rect", { x: -38, y: -137, width: 76, height: 5, rx: 2.5, fill: "var(--visor)" }, this.squeegee);
    for (const x of [-117, 97]) el("rect", { x, y: -28, width: 20, height: 52, rx: 9, fill: "var(--shell-edge)" }, this.head);
    el("rect", { x: -104, y: -88, width: 208, height: 176, rx: 62, fill: "var(--shell)", stroke: "var(--shell-edge)", "stroke-width": 2.5 }, this.head);
    el("rect", { x: -82, y: -62, width: 164, height: 122, rx: 45, fill: "var(--visor)" }, this.head);
    el("path", { d: "M-58 -44C-46 -53 -30 -55 -12 -55L-46 8C-62 4 -72 -12 -71 -22C-70 -31 -66 -38 -58 -44Z", fill: "#fff", opacity: .07 }, this.head);
    this.face = el("g", {}, this.head);
    this.pupils = [-32, 32].map((x) => el("rect", { x: x - 8.5, width: 17, rx: 8.5, fill: "var(--glow)" }, this.face));
    this.mouth = Array.from({ length: BARS }, (_, i) => el("rect", { x: (i - (BARS - 1) / 2) * 8 - 2.25, width: 4.5, rx: 2.25, fill: "var(--glow)" }, this.face));
    addEventListener("pointermove", (e) => {
      const b = svg.getBoundingClientRect();
      this.#look = { x: Math.max(-1, Math.min(1, (e.clientX - b.x - b.width / 2) / 500)), y: Math.max(-1, Math.min(1, (e.clientY - b.y - b.height / 2) / 400)) };
    });
    const frame = (t) => { if (svg.isConnected) this.#draw(t); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }

  /** Called on each spoken word so the face lands on the beat. */
  pulse() { this.#kick = 1; }

  #draw(t) {
    const { mode } = this;
    const calm = this.#calm.matches;
    this.#kick *= 0.9;
    // Browsers don't share their voice's sound, so speech blends word beats with a syllable-rate flutter.
    const flutter = 0.32 + 0.24 * Math.sin(t / 61) * Math.sin(t / 143) + 0.14 * Math.sin(t / 37);
    const target = mode === "speaking" ? Math.min(1, flutter + this.#kick * 0.5) : mode === "listening" ? 0.08 + this.level : mode === "thinking" ? 0.16 : 0.03;
    this.#energy += (target - this.#energy) * 0.24;
    const e = this.#energy;

    const color = mode === "listening" ? "var(--brass-fill)" : mode === "off" ? "var(--line)" : "var(--water)";
    this.ring.forEach((line, i) => {
      const a = (i / TICKS) * Math.PI * 2;
      let wave = Math.abs(Math.sin(a * 3 + t / 420) * Math.sin(a * 5 - t / 310));
      if (mode === "thinking") wave = Math.max(0, Math.cos(a - t / 260)) ** 6 * 3.4;
      const long = 5 + e * 40 * (calm ? 0.5 : wave + 0.12);
      line.setAttribute("y1", -154); line.setAttribute("y2", -154 - Math.min(40, long));
      line.setAttribute("stroke", color);
      line.setAttribute("opacity", 0.38 + Math.min(0.62, e * wave * 2));
    });

    const sway = calm ? 0 : 1;
    this.#eyes.x += (this.#look.x * 9 - this.#eyes.x) * 0.08;
    this.#eyes.y += (this.#look.y * 7 - this.#eyes.y) * 0.08;
    const bob = sway * (Math.sin(t / 1300) * 3 - (mode === "speaking" ? e * 7 : 0));
    const tilt = sway * (mode === "listening" ? 5 : mode === "thinking" ? -4 + Math.sin(t / 700) * 2 : Math.sin(t / 900) * (mode === "speaking" ? 2.4 : 0.8));
    this.head.setAttribute("transform", `translate(0 ${bob}) rotate(${tilt})`);
    this.squeegee.setAttribute("transform", `rotate(${sway * Math.sin(t / 240) * e * 5} 0 -84)`);
    this.face.setAttribute("transform", `translate(${this.#eyes.x} ${this.#eyes.y})`);

    if (t > this.#blinkAt + 130) this.#blinkAt = t + 2200 + Math.random() * 3800;
    let open = mode === "off" ? 4 : mode === "listening" ? 37 : mode === "thinking" ? 17 : 30 - e * 5;
    if (t > this.#blinkAt) open = 4;
    this.pupils.forEach((p) => { p.setAttribute("height", open); p.setAttribute("y", -20 - open / 2); });

    this.mouth.forEach((bar, i) => {
      const middle = 1 - Math.abs(i - (BARS - 1) / 2) / (BARS / 2 + 1);
      const ripple = calm ? 0.6 : 0.45 + 0.55 * Math.abs(Math.sin(t / 95 + i * 1.7));
      const tall = 4.5 + (mode === "speaking" || mode === "listening" ? e * 40 * middle * ripple : 0);
      bar.setAttribute("height", tall); bar.setAttribute("y", 30 - tall / 2);
      bar.setAttribute("opacity", mode === "off" ? 0.35 : 1);
    });
  }
}
