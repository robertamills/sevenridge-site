// Shared team storage: Firestore when configured, otherwise a local demo store.
import { FIREBASE_CONFIG, HUNT_ID } from "./config.js?v=20261220b";

const FB = "https://www.gstatic.com/firebasejs/13.5.1/";
export const TEST = new URLSearchParams(location.search).has("test");
const huntId = TEST ? "test" : HUNT_ID;

function demoStore() {
  const key = `hunt-demo-${huntId}`;
  const subs = new Set();
  const read = () => JSON.parse(localStorage.getItem(key) || "{}");
  const write = (all) => { localStorage.setItem(key, JSON.stringify(all)); emit(); };
  const list = () => Object.entries(read()).map(([id, t]) => ({ id, ...t }));
  const emit = () => { const l = list(); subs.forEach((cb) => cb(l)); };
  addEventListener("storage", (e) => { if (e.key === key) emit(); });
  return {
    mode: "demo",
    watchTeams(cb) { subs.add(cb); cb(list()); return () => subs.delete(cb); },
    async createTeam(id, team) { const all = read(); all[id] = team; write(all); },
    async updateTeam(id, patch) { const all = read(); all[id] = { ...all[id], ...patch }; write(all); },
  };
}

async function firebaseStore() {
  const { initializeApp } = await import(FB + "firebase-app.js");
  const fs = await import(FB + "firebase-firestore.js");
  const db = fs.getFirestore(initializeApp(FIREBASE_CONFIG));
  const col = fs.collection(db, "hunts", huntId, "teams");
  return {
    mode: "firebase",
    watchTeams(cb) {
      return fs.onSnapshot(col, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => console.error("teams listener", err));
    },
    createTeam: (id, team) => fs.setDoc(fs.doc(col, id), team),
    updateTeam: (id, patch) => fs.updateDoc(fs.doc(col, id), patch),
  };
}

export const storePromise = FIREBASE_CONFIG ? firebaseStore() : Promise.resolve(demoStore());
