import { getApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, get, set, push, update, remove, onValue, onChildAdded, onDisconnect } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const app = getApp(), db = getDatabase(app);
const ctx = () => (window.__jokerCtx ? window.__jokerCtx() : {});
const TURN = { username: "6832f53fed32c14e15455bf5", credential: "Vtg0cfdOXTRVbI1a" };
const ICE = { iceServers: [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun.relay.metered.ca:80"] },
  { urls: ["turn:global.relay.metered.ca:80", "turn:global.relay.metered.ca:80?transport=tcp", "turn:global.relay.metered.ca:443", "turns:global.relay.metered.ca:443?transport=tcp"], ...TURN }
] };
let actx = null;
function beep() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = 880; g.gain.value = 0.25;
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.6);
  } catch (_) {}
}
// نغمة الرنين اللي بيسمعها المتصل (ثانية رنّة، 3 ثواني سكوت)
function tone(freq, dur, vol) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = freq; g.gain.value = vol;
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
  } catch (_) {}
}
function startRingback(c) {
  if (!c || c.rb) return;
  tone(425, 1, 0.2);
  c.rb = setInterval(() => tone(425, 1, 0.2), 4000);
}
function stopRingback(c) {
  if (c && c.rb) { clearInterval(c.rb); c.rb = null; }
}
let me = null, call = null, callsOff = false, unsubs = [];

const box = document.createElement("div");
box.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b1224f2;color:#fff;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px;direction:rtl";
box.innerHTML = '<div style="font-size:56px">📞</div><h2></h2><p></p><div style="display:flex;gap:12px"></div><audio autoplay playsinline></audio>';
document.body.appendChild(box);
const [title, status, btns, audio] = [box.querySelector("h2"), box.querySelector("p"), box.querySelector("p+div"), box.querySelector("audio")];

function screen(name, text, list) {
  box.style.display = "flex"; title.textContent = name; status.textContent = text; btns.innerHTML = "";
  list.forEach(([label, color, fn]) => {
    const b = document.createElement("button");
    b.textContent = label; b.onclick = () => fn(b);
    b.style.cssText = `padding:14px 22px;border:0;border-radius:30px;color:#fff;font-size:17px;background:${color}`;
    btns.appendChild(b);
  });
}
const inCall = name => screen(name, status.textContent, [
  ["🎙️ كتم", "#475569", b => { const t = call?.stream?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; b.textContent = t.enabled ? "🎙️ كتم" : "🔇 مكتوم"; } }],
  ["إنهاء", "#dc2626", () => end()]
]);

function end(msg) {
  const c = call; if (!c) return;
  call = null;
  clearTimeout(c.timeout); clearTimeout(c.hint); clearInterval(c.clock); clearInterval(c.ring); stopRingback(c);
  c.subs.forEach(f => f());
  c.pc?.close(); c.stream?.getTracks().forEach(t => t.stop());
  audio.srcObject = null; navigator.vibrate?.(0);
  if (c.path) { onDisconnect(ref(db, c.path)).cancel().catch(() => {}); remove(ref(db, c.path)).catch(() => {}); }
  screen(c.name, msg || "انتهت المكالمة", []);
  setTimeout(() => { if (!call) box.style.display = "none"; }, msg ? 4500 : 1500);
}

async function connect(c, mine, theirs) {
  c.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  if (call !== c) { c.stream.getTracks().forEach(t => t.stop()); throw new Error("ended"); }
  const pc = c.pc = new RTCPeerConnection(ICE);
  c.stream.getTracks().forEach(t => pc.addTrack(t, c.stream));
  pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); };
  pc.onicecandidate = e => { if (e.candidate && call === c) push(ref(db, c.path + "/ice/" + mine), e.candidate.toJSON()).catch(() => {}); };
  pc.onconnectionstatechange = () => {
    if (call !== c) return;
    if (pc.connectionState === "failed") end("الشبكة منعت الاتصال");
    if (pc.connectionState === "connected" && !c.clock) {
      clearTimeout(c.timeout);
      let s = 0;
      c.clock = setInterval(() => { s++; status.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }, 1000);
    }
  };
  c.listenIce = () => c.subs.push(onChildAdded(ref(db, c.path + "/ice/" + theirs), s => pc.addIceCandidate(s.val()).catch(() => {}), () => {}));
}

// بيحوّل الخطأ لسبب واضح (بدل رسالة عامة)
function whyCall(e) {
  const txt = String((e && (e.code || "")) + " " + (e && (e.message || "")));
  if (e && e.name === "NotAllowedError") return "لازم تسمح باستخدام المايك من إعدادات المتصفح";
  if (e && e.name === "NotFoundError") return "مفيش مايك في الجهاز";
  if (e && e.name === "NotReadableError") return "المايك مستخدم في تطبيق تاني";
  if (/PERMISSION_DENIED/i.test(txt)) return "قواعد Firebase مانعة المكالمة (أو العضو بيكلم حد تاني دلوقتي)";
  if (/network|offline|unavailable/i.test(txt)) return "مشكلة في الاتصال بالإنترنت";
  return "تعذر بدء المكالمة: " + ((e && (e.message || e.name)) || "خطأ غير معروف");
}

async function start() {
  const x = ctx(), other = x.currentPrivateOtherUid, name = x.currentPrivateOtherName || "عضو";
  if (!me || !other || call) return;
  if (callsOff) return alert("المكالمات مقفولة من الإدارة");
  if (await x.isMutedNow?.(me.uid)) return alert("إنت مكتوم دلوقتي ومش هتقدر تتصل");
  if (x.canSendPrivateMessage && !(await x.canSendPrivateMessage(me.uid, other))) return alert("الخاص مقفول بينكم أو فيه حظر. لازم العضو يفتحلك الخاص الأول");
  if (call) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (_) {}
  const c = call = { name, subs: [] };
  screen(name, "جاري الاتصال...", [["إنهاء", "#dc2626", () => end()]]);
  try {
    await connect(c, "caller", "callee");
    const offer = await c.pc.createOffer();
    const path = "calls/" + other;
    await set(ref(db, path), { from: me.uid, name: x.currentName || "عضو", offer: offer.sdp, at: Date.now() });
    c.path = path;
    if (call !== c) return void remove(ref(db, path)).catch(() => {});
    onDisconnect(ref(db, path)).remove();
    startRingback(c);
    await c.pc.setLocalDescription(offer);
    c.subs.push(onValue(ref(db, path), async s => {
      const v = s.val();
      if (!v) return end(c.rung ? "العضو رفض المكالمة أو قفلها" : "المكالمة اتلغت قبل ما العضو يستلمها");
      if (v.from !== me.uid) return end("العضو بيكلم حد تاني دلوقتي");
      if (v.ringing && !v.answer) { c.rung = true; status.textContent = "بيرن عند العضو..."; }
      if (v.answer && !c.pc.remoteDescription) {
        stopRingback(c);
        await c.pc.setRemoteDescription({ type: "answer", sdp: v.answer });
        status.textContent = "بيتم التوصيل..."; inCall(name); c.listenIce();
      }
    }, err => end(/PERMISSION_DENIED/i.test(String((err && err.code) || err)) ? "المكالمة انتهت من الطرف التاني" : "تعذر متابعة المكالمة: " + ((err && err.code) || err))));
    c.timeout = setTimeout(() => end("مفيش رد من العضو"), 40000);
    c.hint = setTimeout(() => {
      if (call === c && !c.rung && !c.pc.remoteDescription) status.textContent = "العضو مش بيرن... غالبًا مش أونلاين أو مش فاتح آخر نسخة من الموقع";
    }, 8000);
  } catch (e) {
    if (call === c) end(whyCall(e));
  }
}

function incoming(v) {
  const c = call = { name: v.name, subs: [], path: "calls/" + me.uid };
  onDisconnect(ref(db, c.path)).remove();
  update(ref(db, c.path), { ringing: true }).catch(() => {});
  navigator.vibrate?.([500, 300, 500, 300, 500]);
  beep();
  c.ring = setInterval(() => { beep(); navigator.vibrate?.([500, 300, 500]); }, 2500);
  c.timeout = setTimeout(() => end("مكالمة فائتة"), 40000);
  screen(v.name, "مكالمة صوت واردة", [
    ["✅ رد", "#16a34a", async () => {
      clearInterval(c.ring); navigator.vibrate?.(0);
      screen(v.name, "بيتم التوصيل...", []);
      try {
        await connect(c, "callee", "caller");
        await c.pc.setRemoteDescription({ type: "offer", sdp: v.offer });
        const answer = await c.pc.createAnswer();
        await c.pc.setLocalDescription(answer);
        await update(ref(db, c.path), { answer: answer.sdp });
        inCall(v.name); c.listenIce();
      } catch (e) { end(whyCall(e)); }
    }],
    ["❌ رفض", "#dc2626", () => end("تم الرفض")]
  ]);
}

function addButtons() {
  const head = document.querySelector("#privateChatPage .private-header-actions");
  const menu = document.getElementById("privateMenu");
  if (head && !document.getElementById("callBtn")) {
    const b = document.createElement("button");
    b.id = "callBtn"; b.type = "button"; b.textContent = "📞"; b.title = "مكالمة صوت"; b.onclick = start;
    head.prepend(b);
  }
  if (menu && !document.getElementById("callsToggle") && (ctx().ownerUids || []).includes?.(me?.uid)) {
    const t = document.createElement("button");
    t.id = "callsToggle"; t.type = "button";
    t.textContent = callsOff ? "📞 فتح المكالمات للكل" : "📵 قفل المكالمات للكل";
    t.onclick = () => set(ref(db, "settings/callsOff"), !callsOff).catch(() => alert("تعذر الحفظ"));
    menu.appendChild(t);
  }
}

onAuthStateChanged(getAuth(app), user => {
  unsubs.forEach(f => f()); unsubs = []; end(); me = user;
  document.getElementById("callsToggle")?.remove();
  if (!user) return;
  unsubs.push(onValue(ref(db, "settings/callsOff"), s => {
    callsOff = s.val() === true;
    document.getElementById("callsToggle")?.remove(); addButtons();
  }, () => {}));
  unsubs.push(onValue(ref(db, "calls/" + user.uid), s => {
    const v = s.val();
    if (v?.offer && !v.answer && !call) incoming(v);
    else if (!v && call?.path === "calls/" + user.uid) end();
  }, () => {}));
});
document.addEventListener("click", () => addButtons(), true);
