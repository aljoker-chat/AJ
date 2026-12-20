import { getApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, get, update, onValue, onDisconnect, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const app = getApp(), db = getDatabase(app);
let me = null, connected = false, last = 0;

async function mark(force) {
  if (!me || !connected || document.visibilityState === "hidden") return;
  if (!force && Date.now() - last < 20000) return;
  last = Date.now();
  const r = ref(db, "publicProfiles/" + me.uid);
  try {
    const s = await get(ref(db, "publicProfiles/" + me.uid + "/name"));
    if (!s.exists()) return;
    await onDisconnect(r).update({ online: false, lastSeen: serverTimestamp() });
    await update(r, { online: true, lastSeen: serverTimestamp() });
  } catch (_) {}
}

onValue(ref(db, ".info/connected"), s => { connected = s.val() === true; if (connected) mark(true); });
onAuthStateChanged(getAuth(app), u => { me = u; if (u) setTimeout(() => mark(true), 3000); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") mark(true); });
window.addEventListener("focus", () => mark(false));
window.addEventListener("online", () => mark(true));
document.addEventListener("touchstart", () => mark(false), { passive: true });
