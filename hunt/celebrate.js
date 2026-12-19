// A different carol jingle and celebration splash for every riddle found.
// Sounds are synthesized with Web Audio, so there are no audio files to load.

const SOUND_KEY = "hunt-sound";
let ctx = null;

export const soundOn = () => localStorage.getItem(SOUND_KEY) !== "off";
export const setSound = (on) => localStorage.setItem(SOUND_KEY, on ? "on" : "off");

// Call from inside a tap/click so phones allow audio later in the same flow.
export function primeAudio() {
  if (!soundOn()) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
  } catch { ctx = null; }
}

// ---------- music ----------
const SEMI = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
function freq(note) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(note);
  const n = SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (n / 12);
}
// "E5:1 E5:1 E5:2" -> notes with beats; "R" is a rest.
const tune = (bpm, s, voice = "bell") => ({ bpm, voice, notes: s.trim().split(/\s+/).map((t) => { const [n, b] = t.split(":"); return [n, Number(b || 1)]; }) });

// Index 1-11 = riddles, 12 = the password. All are public-domain carols.
const TUNES = [
  null,
  tune(300, "E5 E5 E5:2 E5 E5 E5:2 E5 G5 C5:1.5 D5:0.5 E5:4"), // Jingle Bells
  tune(260, "G5:1.5 F5:0.5 E5 D5 C5 D5 E5 C5 D5:0.5 E5:0.5 F5:0.5 D5:0.5 E5:1.5 D5:0.5 C5 B4 C5:3", "music"), // Deck the Halls
  tune(250, "D5 G5 G5:0.5 A5:0.5 G5:0.5 F#5:0.5 E5 E5 E5 A5 A5:0.5 B5:0.5 A5:0.5 G5:0.5 F#5 D5:2", "music"), // We Wish You a Merry Christmas
  tune(220, "C6:2 B5:1.5 A5:0.5 G5:3 F5 E5:2 D5:2 C5:3"), // Joy to the World
  tune(200, "D5 G5:1.5 G5:0.5 G5:2 A5 B5:1.5 B5:0.5 B5:2 B5 A5 B5 C6 F#5:2 A5 G5:2", "music"), // O Christmas Tree
  tune(280, "G5 G5 A5 G5 E5 C5 E5 G5:2 A5 A5 G5 E5 D5:3", "music"), // Up on the Housetop
  tune(150, "G5:1.5 A5:0.5 G5 E5:3 G5:1.5 A5:0.5 G5 E5:3", "soft"), // Silent Night
  tune(230, "C5 F5 F5:1.5 E5:0.5 F5 A5 A5 G5 C6 C6 C6:1.5 Bb5:0.5 A5 G5 A5:3"), // Hark the Herald
  tune(240, "G5 G5 G5 A5 G5 G5 D5:2 E5 D5 E5 F#5 G5:2 G5:2", "music"), // Good King Wenceslas
  tune(330, "Bb5 A5:0.5 Bb5:0.5 G5 Bb5 A5:0.5 Bb5:0.5 G5 Bb5 A5:0.5 Bb5:0.5 G5 Bb5 A5:0.5 Bb5:0.5 G5:2", "bell"), // Carol of the Bells
  tune(260, "D5:0.5 D5:0.5 D5 G5:0.5 G5:0.5 G5 F#5:0.5 G5:0.5 A5:0.5 B5:0.5 C6:0.5 A5:0.5 B5:0.5 C6:0.5 D6:2", "music"), // Twelve Days of Christmas
  tune(300, "E5 E5 E5:2 E5 E5 E5:2 E5 G5 C5:1.5 D5:0.5 E5:2 R:1 F5 F5 F5:1.5 F5:0.5 F5 E5 E5 E5:0.5 E5:0.5 G5 G5 F5 D5 C5:4"), // Jingle Bells chorus, the finale
];

function playNote(f, t, dur, voice) {
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const parts = voice === "bell" ? [[1, 0.5, "sine"], [2.76, 0.12, "sine"], [5.4, 0.05, "sine"]]
    : voice === "soft" ? [[1, 0.42, "sine"], [2, 0.06, "sine"]]
    : [[1, 0.32, "triangle"], [2, 0.1, "sine"], [3, 0.04, "sine"]];
  const tail = voice === "bell" ? dur * 2.2 + 0.3 : dur * 1.2 + 0.1;
  for (const [mult, amp, type] of parts) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = f * mult;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + tail + 0.05);
  }
}

function sleighBells(t, beats, spb) {
  const len = Math.floor(ctx.sampleRate * 0.08);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  for (let i = 0; i < beats * 2; i++) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.value = i % 2 ? 0.05 : 0.09;
    src.connect(hp).connect(g).connect(ctx.destination);
    src.start(t + i * spb / 2);
  }
}

function playTune(n) {
  if (!ctx || !soundOn()) return;
  const tn = TUNES[n] || TUNES[1];
  const spb = 60 / tn.bpm;
  let t = ctx.currentTime + 0.05;
  const start = t;
  for (const [note, beats] of tn.notes) {
    if (note !== "R") playNote(freq(note), t, beats * spb, tn.voice);
    t += beats * spb;
  }
  sleighBells(start, Math.ceil((t - start) / spb), spb);
}

// ---------- splash ----------
const SPLASH = [
  null,
  { icon: "🔔", bits: ["🔔", "✨", "❄️"], mode: "burst", title: "Ring-a-ding!", color: "#f2c14e" },
  { icon: "🎄", bits: ["🎄", "⭐", "✨"], mode: "rise", title: "Fa la la la la!", color: "#3fa06b" },
  { icon: "🎁", bits: ["🎁", "🎀", "✨"], mode: "rain", title: "Merry Christmas!", color: "#c8243a" },
  { icon: "⭐", bits: ["⭐", "🌟", "✨"], mode: "spiral", title: "Joy to the yard!", color: "#f2c14e" },
  { icon: "⛄", bits: ["⛄", "❄️", "✨"], mode: "fireworks", title: "Snow way!", color: "#e86a2c" },
  { icon: "🍪", bits: ["🍪", "🥛", "✨"], mode: "burst", title: "Cookie-cutter genius!", color: "#c98a4b" },
  { icon: "🕯️", bits: ["❄️", "✨", "⭐"], mode: "rain", title: "All is bright!", color: "#4f8fd6" },
  { icon: "🍬", bits: ["🍬", "🍭", "✨"], mode: "spiral", title: "Sweet find!", color: "#e23b6d" },
  { icon: "👑", bits: ["👑", "✨", "❄️"], mode: "rise", title: "Fit for a king!", color: "#b35bd6" },
  { icon: "🛷", bits: ["🛷", "🔔", "❄️"], mode: "fireworks", title: "Sleigh-ing it!", color: "#4cd38a" },
  { icon: "🎶", bits: ["🎶", "🎵", "✨"], mode: "burst", title: "Last riddle!", color: "#f2c14e" },
  { icon: "🏆", bits: ["🎄", "🎁", "⭐", "🔔", "✨", "❄️"], mode: "fireworks", title: "You cracked it!", color: "#f2c14e" },
];

export function celebrate(n, subtitle) {
  primeAudio();
  playTune(n);
  const s = SPLASH[n] || SPLASH[1];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = document.createElement("div");
  el.className = "splash";
  el.style.setProperty("--c", s.color);
  el.setAttribute("role", "status");
  el.innerHTML = `<canvas></canvas><div class="splash-card"><div class="splash-icon" aria-hidden="true">${s.icon}</div>
    <p class="splash-title">${s.title}</p><p class="splash-sub">${subtitle || ""}</p><p class="splash-tap">Tap to continue</p></div>`;
  document.body.appendChild(el);
  const close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 350); };
  el.addEventListener("click", close);
  setTimeout(close, n === 12 ? 6500 : 3800);
  if (still) return;

  const c = el.querySelector("canvas");
  const g = c.getContext("2d");
  const W = (c.width = innerWidth * devicePixelRatio), H = (c.height = innerHeight * devicePixelRatio);
  const px = devicePixelRatio;
  const parts = [];
  const add = (x, y, vx, vy, extra = {}) => parts.push({ x, y, vx, vy, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2, size: (18 + Math.random() * 22) * px, ch: s.bits[Math.floor(Math.random() * s.bits.length)], life: 0, ...extra });
  const count = n === 12 ? 140 : 70;
  if (s.mode === "burst") for (let i = 0; i < count; i++) { const a = Math.random() * Math.PI * 2, v = (4 + Math.random() * 9) * px; add(W / 2, H / 2, Math.cos(a) * v, Math.sin(a) * v, { drag: 0.96, grav: 0.12 * px }); }
  if (s.mode === "rain") for (let i = 0; i < count; i++) add(Math.random() * W, -Math.random() * H * 0.8, (Math.random() - 0.5) * px, (3 + Math.random() * 4) * px, { sway: Math.random() * 6 });
  if (s.mode === "rise") for (let i = 0; i < count; i++) add(Math.random() * W, H + Math.random() * H * 0.6, (Math.random() - 0.5) * 1.5 * px, -(4 + Math.random() * 5) * px, { sway: Math.random() * 6 });
  if (s.mode === "spiral") for (let i = 0; i < count; i++) add(W / 2, H / 2, 0, 0, { spiral: true, a0: (i / count) * Math.PI * 8, speed: (2.2 + Math.random()) * px });
  if (s.mode === "fireworks") {
    const shots = n === 12 ? 6 : 4;
    for (let k = 0; k < shots; k++) {
      const cx = W * (0.2 + Math.random() * 0.6), cy = H * (0.15 + Math.random() * 0.4), delay = k * 22;
      for (let i = 0; i < count / shots * 1.4; i++) { const a = (i / (count / shots * 1.4)) * Math.PI * 2, v = (3 + Math.random() * 5) * px; add(cx, cy, Math.cos(a) * v, Math.sin(a) * v, { drag: 0.95, grav: 0.1 * px, delay }); }
    }
  }
  let frame = 0;
  (function step() {
    if (!el.isConnected) return;
    g.clearRect(0, 0, W, H);
    g.textAlign = "center"; g.textBaseline = "middle";
    for (const p of parts) {
      if (p.delay && frame < p.delay) continue;
      p.life++;
      if (p.spiral) { const a = p.a0 + p.life * 0.06, rad = p.life * p.speed; p.x = W / 2 + Math.cos(a) * rad; p.y = H / 2 + Math.sin(a) * rad; }
      else {
        if (p.drag) { p.vx *= p.drag; p.vy *= p.drag; }
        if (p.grav) p.vy += p.grav;
        p.x += p.vx + (p.sway ? Math.sin((frame + p.sway * 20) * 0.05) * px : 0);
        p.y += p.vy;
      }
      p.r += p.vr;
      g.globalAlpha = Math.max(0, 1 - p.life / 170);
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.font = `${p.size}px serif`; g.fillText(p.ch, 0, 0); g.restore();
    }
    g.globalAlpha = 1;
    if (++frame < 260) requestAnimationFrame(step);
  })();
}
