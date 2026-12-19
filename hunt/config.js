// Firebase web config for the live hunt. Paste the firebaseConfig object from
// Firebase console > Project settings > Your apps. These values are public by
// design; access is controlled by firestore.rules.
// If this is set to null the page runs in demo mode (data stays in this browser).
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDH8NEkzL1KDNS7HR-8SFDJu5Cf2Fa-3TY",
  authDomain: "christmas-hunt-71518.firebaseapp.com",
  projectId: "christmas-hunt-71518",
  storageBucket: "christmas-hunt-71518.firebasestorage.app",
  messagingSenderId: "532162860183",
  appId: "1:532162860183:web:9e9631dfbdab18b5cc45d2",
};

// Noon on Christmas Day 2026, Central time (18:00 UTC).
export const START_AT = Date.UTC(2026, 11, 25, 18, 0, 0);
export const HUNT_ID = "2026";
