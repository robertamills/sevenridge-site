// Spectator view: live standings, splits, ETAs and fun stats for people who aren't playing,
// plus the answer key, which unlocks with the spectator passcode.
import { storePromise, TEST } from "./store.js?v=20261220b";
import { START_AT } from "./config.js?v=20261220b";
import { WATCH } from "./watch-data.js?v=20261220b";

const LAST = 11, DONE = 12;
const DEFAULT_SPLIT = 8 * 6e4;
const KEY_STORE = "hunt-watch-key";
const COLORS = ["#c8243a", "#f2c14e", "#3fa06b", "#4f8fd6", "#e86a2c", "#b35bd6"];
const enc = new TextEncoder();
const $live = document.getElementById("live");
const $key = document.getElementById("key");
let teams = [];
let answers = null; // decrypted answer key

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initial = (n) => esc((n || "?").trim().charAt(0).toUpperCase());
const avatar = (t) => (t.photo ? `<img src="${esc(t.photo)}" alt="">` : `<span class="noimg" aria-hidden="true">${initial(t.name)}</span>`);
const dur = (ms) => { if (ms == null || !isFinite(ms)) return "–"; const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(x).padStart(2, "0")}`; };
const mins = (ms) => `${Math.max(1, Math.round(ms / 6e4))} min`;
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const hintsUsed = (t) => Object.entries(t.times || {}).reduce((n, [k, v]) => n + (k[0] === "h" ? Number(v) || 0 : 0), 0);
const at = (t, k) => (t.times ? t.times[k] : undefined);
const split = (t, k) => (at(t, k) && at(t, k + 1) ? at(t, k + 1) - at(t, k) : null); // time to solve riddle k

function startTime() {
  if (!TEST) return START_AT;
  const firsts = teams.map((t) => at(t, 1)).filter(Boolean);
  return firsts.length ? Math.min(...firsts) : Date.now();
}

// Average time each riddle has taken across the teams that solved it.
function riddleAverages() {
  const avg = [];
  for (let k = 1; k <= LAST; k++) {
    const xs = teams.map((t) => split(t, k)).filter((x) => x != null);
    avg[k] = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  }
  return avg;
}

function eta(t, avg) {
  const s = t.stage || 0;
  if (s >= DONE || s === 0) return null;
  const own = [];
  for (let k = 1; k < s; k++) if (split(t, k) != null) own.push(split(t, k));
  const pace = own.length ? own.reduce((a, b) => a + b, 0) / own.length : null;
  let left = 0;
  for (let k = s; k <= LAST; k++) {
    // Blend the team's own pace with how long this riddle has taken others.
    const base = avg[k] ?? pace ?? DEFAULT_SPLIT;
    const est = pace && avg[k] ? (base + pace) / 2 : base;
    // For the riddle they're on now, count only what's left (at least a minute).
    left += k === s ? Math.max(est - (Date.now() - at(t, s)), 60e3) : est;
  }
  return Math.max(left, 30e3);
}

function ranked() {
  const reached = (t) => at(t, t.stage) || t.created || 0;
  return [...teams].sort((a, b) => (b.stage || 0) - (a.stage || 0) || reached(a) - reached(b));
}

function renderLive() {
  const now = Date.now();
  const start = startTime();
  const live = TEST ? teams.some((t) => t.stage > 0) : now >= START_AT;
  const avg = riddleAverages();
  const order = ranked();
  const finished = teams.filter((t) => t.stage >= DONE);
  const found = teams.reduce((n, t) => n + ((t.stage || 0) >= DONE ? LAST : Math.max((t.stage || 0) - 1, 0)), 0);
  const hints = teams.reduce((n, t) => n + hintsUsed(t), 0);

  const top = live
    ? `<div class="stats-row">
        <div class="stat big"><b>${dur(now - start)}</b><span>Hunt clock</span></div>
        <div class="stat"><b>${teams.length}</b><span>Teams</span></div>
        <div class="stat"><b>${found}</b><span>Riddles solved</span></div>
        <div class="stat"><b>${hints}</b><span>Hints opened</span></div>
        <div class="stat"><b>${finished.length}</b><span>Finished</span></div>
      </div>`
    : `<div class="stats-row"><div class="stat big"><b>${dur(START_AT - now)}</b><span>Until noon on Christmas Day</span></div><div class="stat"><b>${teams.length}</b><span>Teams signed up</span></div></div>`;

  const lanes = order.map((t, i) => {
    const s = t.stage || 0;
    const e = eta(t, avg);
    let status, sub;
    if (s >= DONE) { status = `Finished in ${dur(at(t, DONE) - start)}`; sub = `Cracked the password at ${clock(at(t, DONE))}`; }
    else if (s === 0) { status = live ? "Waiting for the start word" : "Signed up and ready"; sub = ""; }
    else {
      status = s === LAST ? "On the final riddle: the password!" : `Hunting riddle ${s} of ${LAST}`;
      sub = `On this riddle ${dur(now - at(t, s))} · total ${dur(now - start)}${e ? ` · about ${mins(e)} to go (done ~${clock(now + e)})` : ""}`;
    }
    const looking = answers && s >= 1 && s < DONE ? `<div class="looking">🔎 Looking for: ${esc(answers.riddles[s - 1].answer)}</div>` : "";
    const lights = Array.from({ length: LAST }, (_, k) => `<i class="${k < s ? "on" : ""}${k === s - 1 && s < DONE ? " now" : ""}" style="--c:${COLORS[k % COLORS.length]}"></i>`).join("");
    const used = hintsUsed(t);
    return `<div class="lane wide"><span class="rank">${s >= DONE ? ["🥇", "🥈", "🥉"][finished.indexOf(t)] || i + 1 : i + 1}</span>${avatar(t)}
      <div class="info"><b>${esc(t.name)}</b>${t.members ? `<small class="members">${esc(t.members)}</small>` : ""}
        <small><strong>${status}</strong></small>${sub ? `<small>${sub}</small>` : ""}
        <div class="lights">${lights}</div>${looking}</div>
      <div class="hintpill${used ? "" : " none"}">${used ? `💡 ${used}` : "No hints"}</div></div>`;
  }).join("") || `<div class="empty">No teams yet.</div>`;

  // Split table: how long each team took on each riddle, fastest per riddle starred.
  const best = [];
  for (let k = 1; k <= LAST; k++) { const xs = teams.map((t) => split(t, k)).filter((x) => x != null); best[k] = xs.length ? Math.min(...xs) : null; }
  const splitRows = order.map((t) => `<tr><th scope="row">${esc(t.name)}</th>${Array.from({ length: LAST }, (_, j) => {
    const k = j + 1, x = split(t, k);
    const cur = (t.stage || 0) === k && t.stage < DONE;
    const h = (t.times || {})["h" + k];
    return `<td class="${x != null && x === best[k] ? "best" : ""}${cur ? " cur" : ""}">${x != null ? dur(x) : cur ? `<em>${dur(now - at(t, k))}</em>` : ""}${h ? `<sup>💡${h}</sup>` : ""}</td>`;
  }).join("")}<td class="tot">${t.stage >= DONE ? dur(at(t, DONE) - start) : ""}</td></tr>`).join("");
  const avgRow = `<tr class="avg"><th scope="row">Average</th>${Array.from({ length: LAST }, (_, j) => `<td>${avg[j + 1] != null ? dur(avg[j + 1]) : ""}</td>`).join("")}<td></td></tr>`;

  // Fun stats.
  const fun = [];
  let fastest = null, toughest = null;
  for (let k = 1; k <= LAST; k++) {
    for (const t of teams) { const x = split(t, k); if (x != null && (!fastest || x < fastest.x)) fastest = { x, k, t }; }
    if (avg[k] != null && (!toughest || avg[k] > toughest.x)) toughest = { x: avg[k], k };
  }
  if (fastest) fun.push(["⚡ Fastest solve", `${esc(fastest.t.name)} cracked riddle ${fastest.k} in ${dur(fastest.x)}`]);
  if (toughest) fun.push(["🧩 Toughest riddle", `Riddle ${toughest.k}, averaging ${dur(toughest.x)}`]);
  const paces = teams.filter((t) => t.stage > 1).map((t) => { const s = Math.min(t.stage, DONE); return { t, p: ((s >= DONE ? at(t, DONE) : at(t, s)) - at(t, 1)) / (Math.min(s, DONE) - 1) }; }).filter((x) => isFinite(x.p) && x.p > 0);
  if (paces.length) { const p = paces.sort((a, b) => a.p - b.p)[0]; fun.push(["🏃 Best pace", `${esc(p.t.name)}, ${dur(p.p)} per riddle`]); }
  const heroes = teams.filter((t) => t.stage > 1 && !hintsUsed(t));
  if (heroes.length) fun.push(["🧠 No-hint heroes", heroes.map((t) => esc(t.name)).join(", ")]);
  const hintiest = [...teams].sort((a, b) => hintsUsed(b) - hintsUsed(a))[0];
  if (hintiest && hintsUsed(hintiest) > 0) fun.push(["💡 Hint lovers", `${esc(hintiest.name)} with ${hintsUsed(hintiest)}`]);
  if (order.length > 1 && order[0].stage > 0 && order[0].stage < DONE) {
    const gap = (order[0].stage || 0) - (order[1].stage || 0);
    fun.push(["🏁 Leader's cushion", gap > 0 ? `${esc(order[0].name)} is ${gap} riddle${gap > 1 ? "s" : ""} ahead` : `Neck and neck on riddle ${order[0].stage}!`]);
  }
  const locks = teams.filter((t) => t.stage >= 6).length, locks2 = teams.filter((t) => t.stage >= 10).length;
  if (live) fun.push(["🔐 Padlocks opened", `${locks} team${locks === 1 ? "" : "s"} past lock 1, ${locks2} past lock 2`]);

  $live.innerHTML = `${top}
    <section class="section"><div class="section-head"><h2>Standings</h2><small>Updates live</small></div><div class="board">${lanes}</div></section>
    ${fun.length ? `<section class="section"><div class="section-head"><h2>Fun stats</h2></div><div class="fun">${fun.map(([h, b]) => `<div class="funcard"><b>${h}</b><span>${b}</span></div>`).join("")}</div></section>` : ""}
    ${live && teams.length ? `<section class="section"><div class="section-head"><h2>Riddle times</h2><small>⭐ fastest · 💡 hints opened</small></div>
      <div class="splits-wrap"><table class="splits"><thead><tr><th></th>${Array.from({ length: LAST }, (_, j) => `<th scope="col">${j + 1}</th>`).join("")}<th scope="col">Total</th></tr></thead><tbody>${splitRows}${avgRow}</tbody></table></div></section>` : ""}`;
}

// ---------- answer key ----------
async function unlock(code) {
  const w = String(code).toUpperCase().replace(/[^A-Z]/g, "");
  if (!w) return null;
  const ub = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const base = await crypto.subtle.importKey("raw", enc.encode(w), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: ub(WATCH.s), iterations: WATCH.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: ub(WATCH.i) }, key, ub(WATCH.c)))); } catch { return null; }
}

function renderKey() {
  if (!answers) {
    $key.innerHTML = `<form class="card" id="keyform"><h2>The answer key</h2>
      <p class="sub">Every riddle, its answer, the word on each card, and the hints. Spectators only, so ask the host for the passcode. No peeking, players!</p>
      <div class="unlock"><div class="row"><input class="input big" name="code" autocomplete="off" autocapitalize="characters" aria-label="Spectator passcode" placeholder="Passcode"><button class="btn">Unlock</button></div></div>
      <p class="err" id="err" role="alert"></p></form>`;
    const f = document.getElementById("keyform");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const res = await unlock(f.code.value);
      if (!res) { f.querySelector("#err").textContent = "That's not the passcode."; return; }
      sessionStorage.setItem(KEY_STORE, f.code.value);
      answers = res; renderKey(); renderLive();
    });
    return;
  }
  $key.innerHTML = `<div class="section-head"><h2>The answer key</h2><button type="button" class="btn ghost small" id="lock">Hide answers</button></div>
    <div class="keytop"><div class="funcard"><b>Start word</b><span class="word">${esc(answers.startWord)}</span></div>
      <div class="funcard"><b>Final password</b><span class="word">${esc(answers.password)}</span></div></div>
    <div class="keygrid">${answers.riddles.map((r) => `<article class="card keycard">
      <div class="keyhead"><span class="stop">Riddle ${r.n}</span><span class="word">Card word: ${esc(r.word)}</span></div>
      <p class="found">📍 Hidden at: ${esc(r.foundAt)}</p>
      <div class="riddle">${r.lines.map((l) => `<p${/^(First|Second|Third|Fourth),/.test(l) ? ' class="clue"' : ""}>${esc(l)}</p>`).join("")}</div>
      <p class="answer"><b>Answer:</b> ${esc(r.answer)}</p><p class="explain">${esc(r.explain)}</p>
      <div class="hints">${r.hints.map((h, i) => `<div class="hint">💡 Hint ${i + 1}: ${esc(h)}</div>`).join("")}</div>
    </article>`).join("")}</div>`;
  document.getElementById("lock").addEventListener("click", () => { answers = null; sessionStorage.removeItem(KEY_STORE); renderKey(); renderLive(); });
}

// ---------- boot ----------
(async () => {
  const saved = sessionStorage.getItem(KEY_STORE);
  if (saved) answers = await unlock(saved);
  renderKey();
  renderLive();
  if (TEST) { const b = document.getElementById("banner"); b.hidden = false; b.textContent = "Test mode: showing the practice team list."; }
  const store = await storePromise;
  store.watchTeams((list) => { teams = list; renderLive(); });
  setInterval(renderLive, 1000);
})();
