import { storePromise, TEST } from "./store.js";
import { START_AT as REAL_START } from "./config.js";
import { HUNT } from "./hunt-data.js";

// Test mode (?test) uses a separate team list and starts 20 seconds after the page loads.
const START_AT = TEST ? Date.now() + 20000 : REAL_START;
const HINT_AFTER_MIN = TEST ? [0.5, 1] : [8, 15];
const LAST = HUNT.stages.length; // 11 riddles
const DONE = LAST + 1; // stage 12 = finished
const NS = TEST ? "test" : "live";
const COLORS = ["#c8243a", "#f2c14e", "#3fa06b", "#4f8fd6", "#e86a2c", "#b35bd6"];

const $app = document.getElementById("app");
const $nav = document.getElementById("nav");
const enc = new TextEncoder();
let store;
let teams = [];
let route = "";
let renderedKey = "";

// ---------- helpers ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (w) => String(w).toUpperCase().replace(/[^A-Z]/g, "");
const ub64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const started = () => Date.now() >= START_AT;
const myId = () => localStorage.getItem(`hunt-${NS}-team`);
const myTeam = () => teams.find((t) => t.id === myId());
const savedRiddles = (id) => JSON.parse(localStorage.getItem(`hunt-${NS}-riddles-${id}`) || "{}");
const saveRiddle = (id, n, r) => { const all = savedRiddles(id); all[n] = r; localStorage.setItem(`hunt-${NS}-riddles-${id}`, JSON.stringify(all)); };
const initial = (name) => esc((name || "?").trim().charAt(0).toUpperCase());
const avatar = (t) => (t.photo ? `<img src="${esc(t.photo)}" alt="">` : `<span class="noimg" aria-hidden="true">${initial(t.name)}</span>`);
const fmtDur = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(x).padStart(2, "0")}`; };

async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function unseal(blob, word) {
  const w = norm(word);
  if (!w) return null;
  const base = await crypto.subtle.importKey("raw", enc.encode(w), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: ub64(blob.s), iterations: HUNT.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub64(blob.i) }, key, ub64(blob.c));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch { return null; }
}

const hintsUsed = (t) => Object.entries(t.times || {}).reduce((n, [k, v]) => n + (k[0] === "h" ? Number(v) || 0 : 0), 0);

function ranked() {
  const reached = (t) => (t.times && t.times[t.stage]) || t.created || 0;
  return [...teams].sort((a, b) => (b.stage || 0) - (a.stage || 0) || reached(a) - reached(b));
}

function countdownHTML() {
  return `<div class="count" role="timer" aria-live="off">
    ${["days", "hours", "minutes", "seconds"].map((u) => `<div class="unit"><b data-count="${u}">--</b><span>${u}</span></div>`).join("")}
  </div>`;
}

function tickCountdown() {
  const left = Math.max(0, START_AT - Date.now());
  const parts = { days: Math.floor(left / 864e5), hours: Math.floor(left / 36e5) % 24, minutes: Math.floor(left / 6e4) % 60, seconds: Math.floor(left / 1e3) % 60 };
  document.querySelectorAll("[data-count]").forEach((el) => { el.textContent = String(parts[el.dataset.count]).padStart(2, "0"); });
  document.querySelectorAll("[data-hintclock]").forEach((el) => {
    const left = Number(el.dataset.hintclock) - Date.now();
    if (left <= 0) render(true); else el.textContent = fmtDur(left);
  });
  document.querySelectorAll("[data-elapsed]").forEach((el) => { el.textContent = fmtDur(Date.now() - Number(el.dataset.elapsed)); });
}

function setNav() {
  const mine = myTeam();
  const links = [["#/", "Teams"], mine ? ["#/hunt", "Our hunt"] : ["#/signup", "Sign up"]];
  $nav.innerHTML = links.map(([h, l]) => `<a href="${h}"${route === h ? ' aria-current="page"' : ""}>${l}</a>`).join("");
}

// ---------- views ----------
function homeView() {
  const mine = myTeam();
  const live = started();
  const top = live
    ? `<p class="edition">The Mills' Christmas Riddle Hunt · 2026 Edition</p><h1>The hunt is on!</h1><p class="lead">Follow the lights to see which team is closest to the final password.</p>`
    : `<h1>The Mills' Christmas Riddle Hunt</h1><p class="edition">✦ The 2026 Edition ✦</p><p class="lead">Eleven riddles are hidden around the yard. Sign up your team, then come back for the start.</p>
       ${countdownHTML()}<p class="when">Noon on Christmas Day</p>`;
  const cta = mine
    ? `<a class="btn gold" href="#/hunt">Go to ${esc(mine.name)}'s hunt</a>`
    : `<a class="btn" href="#/signup">Sign up your team</a>${teams.length ? `<a class="btn ghost" href="#/join">Already signed up?</a>` : ""}`;
  let body;
  if (!teams.length) body = `<div class="empty">No teams yet. Be the first!</div>`;
  else if (!live) {
    body = `<div class="wall">${[...teams].sort((a, b) => a.created - b.created).map((t, i) => `
      <div class="polaroid${t.id === myId() ? " mine" : ""}" style="--tilt:${[-2.5, 1.8, -1, 2.6, -1.8, 1][i % 6]}deg">
        ${avatar(t)}<b>${esc(t.name)}</b>${t.members ? `<small>${esc(t.members)}</small>` : ""}
      </div>`).join("")}</div>`;
  } else {
    body = `<div class="board">${ranked().map((t, i) => {
      const s = t.stage || 0;
      const status = s >= DONE ? `Finished in ${fmtDur(t.times[DONE] - START_AT)}` : s === 0 ? "Waiting for the start word" : s === LAST ? "Racing back with the password!" : `Hunting riddle ${s}`;
      const used = hintsUsed(t);
      const hintNote = s > 0 ? ` · ${used ? `💡 ${used} hint${used === 1 ? "" : "s"} used` : "No hints used"}` : "";
      const lights = Array.from({ length: LAST }, (_, k) => `<i class="${k < s ? "on" : ""}${k === s - 1 && s < DONE ? " now" : ""}" style="--c:${COLORS[k % COLORS.length]}"></i>`).join("");
      return `<div class="lane${t.id === myId() ? " mine" : ""}"><span class="rank">${s >= DONE ? ["🥇", "🥈", "🥉"][i] || i + 1 : i + 1}</span>${avatar(t)}
        <div class="info"><b>${esc(t.name)}</b><small>${status}${hintNote}</small><div class="lights" aria-label="${Math.min(s, LAST)} of ${LAST} riddles">${lights}</div></div></div>`;
    }).join("")}</div>`;
  }
  const yardSec = `<section class="section"><div class="section-head"><h2>The hunting grounds</h2><small>Drag to spin · pinch or scroll to zoom</small></div><div id="yard-slot"></div></section>`;
  const teamSec = `<section class="section"><div class="section-head"><h2>${live ? "Leaderboard" : "The teams"}</h2><small>${teams.length} team${teams.length === 1 ? "" : "s"}</small></div>${body}</section>`;
  return `<section class="hero">${top}<div class="actions">${cta}</div></section>${live ? teamSec + yardSec : yardSec + teamSec}`;
}

function signupView() {
  if (myTeam()) return `<div class="card center"><h2>You're already signed up</h2><p class="sub">This phone belongs to ${esc(myTeam().name)}.</p><div class="actions"><a class="btn" href="#/hunt">Go to our hunt</a></div></div>`;
  return `<form class="card" id="signup" novalidate>
    <h2>Sign up your team</h2>
    <p class="sub">One phone per team works best. Bring it on the hunt!</p>
    <label class="field"><span>Team name</span><input class="input" name="name" maxlength="40" required autocomplete="off" placeholder="The Jolly Elves"></label>
    <label class="field"><span>Who's on the team?</span><input class="input" name="members" maxlength="160" autocomplete="off" placeholder="Grandpa and Lily"></label>
    <div class="field"><span>Team photo</span>
      <div class="photo-pick"><div class="preview" id="preview">No photo yet</div>
        <label class="btn gold">Choose or take photo<input type="file" name="photo" accept="image/*"></label></div></div>
    <label class="field"><span>Team PIN</span><input class="input" name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" placeholder="4 digits">
      <small>So you can switch to another phone if this one dies.</small></label>
    <p class="err" id="err" role="alert"></p>
    <div class="actions"><button class="btn" type="submit">Join the hunt</button></div>
  </form>`;
}

function joinView() {
  return `<form class="card" id="join" novalidate>
    <h2>Rejoin your team</h2><p class="sub">Pick your team and enter the PIN you chose at sign-up.</p>
    <div class="pick-team">${teams.map((t) => `<button type="button" data-team="${esc(t.id)}" aria-pressed="false">${avatar(t)}${esc(t.name)}</button>`).join("") || "<p>No teams yet.</p>"}</div>
    <label class="field"><span>Team PIN</span><input class="input" name="pin" inputmode="numeric" maxlength="4" autocomplete="off"></label>
    <p class="err" id="err" role="alert"></p>
    <div class="actions"><button class="btn" type="submit">That's us</button></div>
  </form>`;
}

function riddleHTML(r) {
  return `<div class="riddle">${r.lines.map((l) => `<p${/^(First|Second|Third|Fourth),/.test(l) ? ' class="clue"' : ""}>${esc(l)}</p>`).join("")}</div>`;
}

function huntView() {
  const t = myTeam();
  if (!t) {
    if (myId() && store && !teams.length) return `<div class="card center"><p>Loading your team…</p></div>`;
    return `<div class="card center"><h2>Who are you?</h2><p class="sub">This phone isn't on a team yet.</p><div class="actions"><a class="btn" href="#/signup">Sign up</a><a class="btn gold" href="#/join">Rejoin a team</a></div></div>`;
  }
  const chip = `<div class="teamchip">${avatar(t)}<b>${esc(t.name)}</b></div>`;
  const s = t.stage || 0;
  if (!started()) {
    return `${chip}<div class="card center ribbon"><h2>Get ready!</h2><p class="sub">Riddle 1 appears when the hunt starts at noon on Christmas Day.</p>${countdownHTML()}
      <div class="actions"><label class="btn gold">Change team photo<input type="file" id="rephoto" accept="image/*" hidden></label></div><p class="ok" id="msg" role="status"></p></div>`;
  }
  if (s === 0) {
    return `${chip}<form class="card center" id="unlock" data-blob="0"><span class="stop">Ready, set…</span><h2 style="margin-top:12px">Listen for the start word</h2>
      <p class="sub">The host will shout it. Type it in to reveal riddle 1.</p>
      <div class="unlock"><div class="row"><input class="input big" name="word" autocomplete="off" autocapitalize="characters" aria-label="Start word" placeholder="Start word"><button class="btn">Go!</button></div></div>
      <p class="err" id="err" role="alert"></p></form>`;
  }
  if (s >= DONE) {
    const finishers = ranked().filter((x) => x.stage >= DONE);
    const place = finishers.findIndex((x) => x.id === t.id) + 1;
    return `${chip}<div class="card center"><p class="big-msg">${place === 1 ? "First!" : "You did it!"}</p>
      <h2 style="margin-top:10px">Password accepted</h2>
      <p class="sub">${place ? `You were team #${place} to crack it, in ${fmtDur(t.times[DONE] - START_AT)}.` : ""} ${hintsUsed(t) ? `You used ${hintsUsed(t)} hint${hintsUsed(t) === 1 ? "" : "s"}.` : "No hints used!"} Now hand your whole stack of riddles to the host and shout it out loud!</p>
      <div class="actions"><a class="btn" href="#/">See the leaderboard</a></div></div>${trailHTML(t, DONE)}`;
  }
  const r = savedRiddles(t.id)[s];
  if (!r) {
    return `${chip}<form class="card center" id="restore" data-blob="${s - 1}"><span class="stop">Riddle ${s}</span><h2 style="margin-top:12px">Show it on this phone</h2>
      <p class="sub">Type the word printed on riddle ${s}${s === 1 ? " (the start word)" : ""} to show it here.</p>
      <div class="unlock"><div class="row"><input class="input big" name="word" autocomplete="off" autocapitalize="characters" aria-label="Card word"><button class="btn">Show</button></div></div>
      <p class="err" id="err" role="alert"></p></form>`;
  }
  const since = (t.times && t.times[s]) || Date.now();
  // Hints wait behind a button: the team has to choose to open each one.
  const opened = (t.times && t.times["h" + s]) || 0;
  const hints = r.hints.map((h, i) => {
    if (i < opened) return `<div class="hint">💡 ${esc(h)}</div>`;
    if (i > opened) return "";
    const at = since + HINT_AFTER_MIN[i] * 6e4;
    const nth = i ? "second" : "first";
    if (Date.now() >= at) return `<button type="button" class="btn gold hint-btn" data-hint="${i + 1}">Do you want your ${nth} hint?</button>`;
    return `<div class="hint locked">🔒 Your ${nth} hint unlocks in <span data-hintclock="${at}">${fmtDur(at - Date.now())}</span></div>`;
  }).join("");
  const final = s === LAST;
  return `${chip}<form class="card" id="unlock" data-blob="${final ? "finale" : s}">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="stop">Riddle ${s} of ${LAST}</span><small style="color:var(--muted)">On this riddle <span data-elapsed="${since}">0:00</span></small></div>
    ${riddleHTML(r)}
    <div class="hints">${hints}</div>
    <div class="unlock"><b>${final ? "What's the password?" : "Found the next envelope?"}</b>
      <p style="color:var(--muted);font-size:15px">${final ? "Type it here, then run your riddles back to the host." : "Type the word printed on the riddle inside it."}</p>
      <div class="row"><input class="input big" name="word" autocomplete="off" autocapitalize="characters" aria-label="${final ? "Password" : "Card word"}"><button class="btn">${final ? "Finish" : "Unlock"}</button></div></div>
    <p class="err" id="err" role="alert"></p>
  </form>${trailHTML(t, s)}`;
}

function trailHTML(t, s) {
  const saved = savedRiddles(t.id);
  const past = Object.keys(saved).map(Number).filter((n) => n < s).sort((a, b) => a - b);
  if (!past.length) return "";
  return `<details class="trail"><summary>Riddles you've solved (${past.length})</summary>${past.map((n) => `<p style="margin-top:12px"><b>Riddle ${n}</b></p>${riddleHTML(saved[n])}`).join("")}</details>`;
}

// ---------- actions ----------
async function resizePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = c.height = 360;
    c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 360, 360);
    return c.toDataURL("image/jpeg", 0.82);
  } finally { URL.revokeObjectURL(url); }
}

function fail(form, msg) {
  const err = form.querySelector("#err");
  if (err) err.textContent = msg;
  const box = form.querySelector(".unlock") || form;
  box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake");
}

function bindView() {
  const signup = document.getElementById("signup");
  if (signup) {
    let photo = "";
    signup.photo.addEventListener("change", async () => {
      const f = signup.photo.files[0];
      if (!f) return;
      try {
        photo = await resizePhoto(f);
        const p = document.getElementById("preview");
        p.outerHTML = `<img class="preview" id="preview" src="${photo}" alt="Your team photo">`;
      } catch { fail(signup, "That photo didn't load. Try another one."); }
    });
    signup.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = signup.name.value.trim(), members = signup.members.value.trim(), pin = signup.pin.value.trim();
      if (!name) return fail(signup, "Give your team a name.");
      if (teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return fail(signup, "That name is taken. Pick another!");
      if (!/^\d{4}$/.test(pin)) return fail(signup, "The PIN needs exactly 4 digits.");
      const btn = signup.querySelector("button[type=submit]");
      btn.disabled = true;
      const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
      try {
        await store.createTeam(id, { name, members, photo, pin: await sha256(`${id}:${pin}`), stage: 0, times: {}, created: Date.now() });
        localStorage.setItem(`hunt-${NS}-team`, id);
        location.hash = "#/hunt";
      } catch (err) {
        console.error(err); btn.disabled = false;
        fail(signup, "Couldn't save your team. Check your connection and try again.");
      }
    });
  }

  const join = document.getElementById("join");
  if (join) {
    let pick = "";
    join.querySelectorAll("[data-team]").forEach((b) => b.addEventListener("click", () => {
      pick = b.dataset.team;
      join.querySelectorAll("[data-team]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    join.addEventListener("submit", async (e) => {
      e.preventDefault();
      const t = teams.find((x) => x.id === pick);
      if (!t) return fail(join, "Tap your team first.");
      if ((await sha256(`${t.id}:${join.pin.value.trim()}`)) !== t.pin) return fail(join, "That PIN doesn't match.");
      localStorage.setItem(`hunt-${NS}-team`, t.id);
      location.hash = "#/hunt";
    });
  }

  const rephoto = document.getElementById("rephoto");
  if (rephoto) rephoto.addEventListener("change", async () => {
    const f = rephoto.files[0];
    if (!f) return;
    try {
      await store.updateTeam(myId(), { photo: await resizePhoto(f) });
      const m = document.getElementById("msg"); if (m) m.textContent = "New photo saved!";
    } catch (err) { console.error(err); }
  });

  document.querySelectorAll("[data-hint]").forEach((b) => b.addEventListener("click", async () => {
    const t = myTeam();
    const n = Number(b.dataset.hint);
    b.disabled = true;
    try {
      // Hint counts live in the times map as "h<riddle>" so the database rules don't need to change.
      await store.updateTeam(t.id, { times: { ...(t.times || {}), ["h" + t.stage]: Math.max(n, (t.times || {})["h" + t.stage] || 0) } });
      render(true);
    } catch (err) { console.error(err); b.disabled = false; }
  }));

  for (const id of ["unlock", "restore"]) {
    const form = document.getElementById(id);
    if (!form) continue;
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const t = myTeam();
      const word = form.word.value;
      const btn = form.querySelector("button");
      btn.disabled = true;
      const which = form.dataset.blob;
      const blob = which === "finale" ? HUNT.finale : HUNT.stages[Number(which)];
      const res = await unseal(blob, word);
      btn.disabled = false;
      if (!res) return fail(form, id === "restore" ? "That's not the word on that card." : "Not quite. Check the card and try again.");
      if (id === "restore") { saveRiddle(t.id, res.n, res); return render(true); }
      const next = which === "finale" ? DONE : res.n;
      if (res.n) saveRiddle(t.id, res.n, res);
      form.word.value = "";
      try {
        if ((t.stage || 0) < next) await store.updateTeam(t.id, { stage: next, times: { ...(t.times || {}), [next]: Date.now() } });
        if (next === DONE) confetti();
        render(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) { console.error(err); form.word.value = word; fail(form, "Couldn't save. Check your connection and try again."); }
    });
  }
}

// ---------- render ----------
function render(force = false) {
  route = location.hash.replace(/\?.*$/, "") || "#/";
  if (!["#/", "#/signup", "#/join", "#/hunt"].includes(route)) route = "#/";
  const t = myTeam();
  // Re-render forms only when something they show changes, so typing isn't wiped.
  const key = route === "#/" ? JSON.stringify([started(), teams.map((x) => [x.id, x.name, x.stage, x.photo?.length, x.members, hintsUsed(x)])])
    : route === "#/hunt" ? JSON.stringify([started(), t?.id, t?.stage, t?.times?.["h" + t?.stage], t?.photo?.length, !!store, teams.length > 0])
    : route === "#/join" ? JSON.stringify(teams.map((x) => [x.id, x.name]))
    : route + !!t;
  const full = route + "|" + key;
  if (!force && full === renderedKey) return;
  const prevRoute = renderedKey.split("|")[0];
  renderedKey = full;
  const typed = $app.querySelector("input[name=word]")?.value;
  const typedIn = $app.querySelector("form")?.id;
  setNav();
  $app.innerHTML = route === "#/signup" ? signupView() : route === "#/join" ? joinView() : route === "#/hunt" ? huntView() : homeView();
  const again = $app.querySelector("input[name=word]");
  if (typed && again && $app.querySelector("form")?.id === typedIn) again.value = typed;
  bindView();
  placeYard();
  tickCountdown();
  if (prevRoute !== route) $app.focus({ preventScroll: true });
}

// ---------- 3D yard ----------
// One viewer for the whole visit: it's moved into the home page's slot on each render
// so the WebGL scene survives leaderboard updates.
const yardEl = document.createElement("div");
yardEl.className = "yard";
yardEl.innerHTML = `<p class="yard-msg">Loading the yard…</p><button type="button" class="yard-reset">Reset view</button>`;
let yard = null, yardLoading = false;
yardEl.querySelector(".yard-reset").addEventListener("click", () => yard?.resetView());

function placeYard() {
  const slot = document.getElementById("yard-slot");
  if (!slot) { yard?.stop(); return; }
  slot.replaceWith(yardEl);
  if (yard) { yard.start(); return; }
  if (yardLoading) return;
  yardLoading = true;
  import("./yard3d.bundle.js").then((m) => {
    yard = m.mountYard(yardEl);
    yardEl.querySelector(".yard-msg").remove();
    if (yardEl.isConnected) yard.start();
  }).catch((err) => {
    console.error(err);
    yardEl.querySelector(".yard-msg").textContent = "The 3D yard can't load on this device.";
  });
}

// ---------- effects ----------
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas");
  c.className = "confetti"; document.body.appendChild(c);
  const ctx = c.getContext("2d");
  c.width = innerWidth; c.height = innerHeight;
  const bits = Array.from({ length: 160 }, () => ({ x: c.width / 2, y: c.height / 3, vx: (Math.random() - 0.5) * 14, vy: Math.random() * -14 - 4, r: Math.random() * 6 + 4, col: COLORS[Math.floor(Math.random() * COLORS.length)], a: Math.random() * 6 }));
  let f = 0;
  (function step() {
    ctx.clearRect(0, 0, c.width, c.height);
    bits.forEach((b) => { b.vy += 0.35; b.x += b.vx; b.y += b.vy; b.a += 0.2; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillStyle = b.col; ctx.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2); ctx.restore(); });
    if (++f < 200) requestAnimationFrame(step); else c.remove();
  })();
}

function snow() {
  const c = document.getElementById("snow");
  const ctx = c.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let flakes = [];
  const size = () => {
    c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
    flakes = Array.from({ length: Math.round(innerWidth / 14) }, () => ({ x: Math.random() * c.width, y: Math.random() * c.height, r: (Math.random() * 2.2 + 0.8) * devicePixelRatio, s: Math.random() * 0.6 + 0.3, d: Math.random() * Math.PI * 2 }));
  };
  size(); addEventListener("resize", size);
  (function frame() {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = "rgba(255,255,255,.75)";
    flakes.forEach((f) => {
      if (!still) { f.y += f.s * devicePixelRatio; f.d += 0.01; f.x += Math.sin(f.d) * 0.4; if (f.y > c.height) { f.y = -5; f.x = Math.random() * c.width; } }
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    });
    if (!still) requestAnimationFrame(frame);
  })();
}

// ---------- boot ----------
snow();
addEventListener("hashchange", () => render());
let wasStarted = started();
setInterval(() => { tickCountdown(); if (started() !== wasStarted) { wasStarted = started(); render(true); } }, 1000);
render();
storePromise.then((s) => {
  store = s;
  const banner = document.getElementById("banner");
  if (TEST || s.mode === "demo") {
    banner.hidden = false;
    banner.textContent = TEST ? "Test mode: separate team list, and the hunt starts 20 seconds after you load the page." : "Demo mode: teams are only saved in this browser until the hunt is connected to its database.";
  }
  s.watchTeams((list) => { teams = list; render(); });
}).catch((err) => {
  console.error(err);
  $app.innerHTML = `<div class="card center"><h2>Can't reach the hunt</h2><p class="sub">Check your connection and reload the page.</p></div>`;
});
