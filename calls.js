
import { getApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getDatabase, ref, set, push, update, remove, onValue, onChildAdded, onDisconnect } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

const app = getApp(), db = getDatabase(app);
const ctx = () => (window.__jokerCtx ? window.__jokerCtx() : {});
const ICE = {
  iceServers: [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }
  ]
};

let actx = null;
function beep() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.25;
    o.connect(g).connect(actx.destination);
    o.start();
    o.stop(actx.currentTime + 0.6);
  } catch (_) {}
}

let me = null, call = null, callsOff = false, unsubs = [];

const box = document.createElement("div");
box.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b1224f2;color:#fff;display:none;flex-direction:column;align-items:center;justify-content:center;gap:18px;direction:rtl";
box.innerHTML = '<div style="font-size:56px">📞</div><h2></h2><p></p><div style="display:flex;gap:12px"></div><audio autoplay playsinline></audio>';
document.body.appendChild(box);

const [title, status, btns, audio] = [
  box.querySelector("h2"),
  box.querySelector("p"),
  box.querySelector("p+div"),
  box.querySelector("audio")
];

audio.setAttribute("playsinline", "");
audio.autoplay = true;

function screen(name, text, list) {
  box.style.display = "flex";
  title.textContent = name;
  status.textContent = text;
  btns.innerHTML = "";

  list.forEach(([label, color, fn]) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = () => fn(b);
    b.style.cssText = `padding:14px 22px;border:0;border-radius:30px;color:#fff;font-size:17px;background:${color}`;
    btns.appendChild(b);
  });
}

const inCall = name => screen(name, status.textContent, [
  ["🎙️ كتم", "#475569", b => {
    const t = call?.stream?.getAudioTracks()[0];
    if (t) {
      t.enabled = !t.enabled;
      b.textContent = t.enabled ? "🎙️ كتم" : "🔇 مكتوم";
    }
  }],
  ["إنهاء", "#dc2626", () => end()]
]);

function end(msg) {
  const c = call;
  if (!c) return;

  call = null;

  clearTimeout(c.timeout);
  clearInterval(c.clock);
  clearInterval(c.ring);

  (c.subs || []).forEach(f => {
    try { f(); } catch (_) {}
  });

  try { c.pc?.close(); } catch (_) {}

  c.stream?.getTracks().forEach(t => t.stop());

  audio.pause();
  audio.srcObject = null;
  navigator.vibrate?.(0);

  if (c.path) {
    onDisconnect(ref(db, c.path)).cancel().catch(() => {});
    remove(ref(db, c.path)).catch(() => {});
  }

  screen(c.name || "المكالمة", msg || "انتهت المكالمة", []);

  setTimeout(() => {
    if (!call) box.style.display = "none";
  }, 1800);
}

async function connect(c, mine, theirs) {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new Error("MIC_UNAVAILABLE");

  c.stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    }
  });

  if (call !== c) {
    c.stream.getTracks().forEach(t => t.stop());
    throw new Error("ended");
  }

  const pc = c.pc = new RTCPeerConnection(ICE);

  c.remoteIceQueue = [];
  c.remoteReady = false;
  c.localIceQueue = [];
  c.signalReady = false;

  c.stream.getTracks().forEach(track => pc.addTrack(track, c.stream));

  pc.ontrack = async e => {
    const remote = e.streams?.[0];

    if (remote) {
      audio.srcObject = remote;

      try {
        await audio.play();
      } catch (_) {
        status.textContent = "اضغط على الشاشة لتشغيل الصوت";
      }
    }
  };

  pc.onicecandidate = e => {
    if (!e.candidate || call !== c) return;

    const candidate = e.candidate.toJSON();

    if (!c.signalReady || !c.path) {
      c.localIceQueue.push(candidate);
    } else {
      push(ref(db, c.path + "/ice/" + mine), candidate)
        .catch(err => console.error("ICE send:", err));
    }
  };

  pc.onconnectionstatechange = () => {
    if (call !== c) return;

    if (pc.connectionState === "failed") {
      end("فشل الاتصال بالشبكة؛ جرّب شبكة أخرى");
    } else if (pc.connectionState === "connected" && !c.clock) {
      clearTimeout(c.timeout);

      let seconds = 0;
      status.textContent = "00:00";

      c.clock = setInterval(() => {
        seconds++;
        status.textContent =
          String(Math.floor(seconds / 60)).padStart(2, "0") +
          ":" +
          String(seconds % 60).padStart(2, "0");
      }, 1000);
    }
  };

  c.listenIce = () => {
    if (c.iceListening) return;
    c.iceListening = true;

    const off = onChildAdded(
      ref(db, c.path + "/ice/" + theirs),
      snap => {
        const candidate = snap.val();
        if (!candidate || call !== c) return;

        if (!c.remoteReady) {
          c.remoteIceQueue.push(candidate);
        } else {
          pc.addIceCandidate(candidate)
            .catch(err => console.error("ICE receive:", err));
        }
      },
      err => {
        console.error("ICE listener:", err);
        if (call === c) end("تعذر استقبال بيانات الاتصال");
      }
    );

    c.subs.push(off);
  };

  c.setRemote = async description => {
    await pc.setRemoteDescription(description);
    c.remoteReady = true;

    for (const candidate of c.remoteIceQueue.splice(0)) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        console.error("ICE queued:", err);
      }
    }
  };

  c.publishIce = async () => {
    c.signalReady = true;

    for (const candidate of c.localIceQueue.splice(0)) {
      await push(ref(db, c.path + "/ice/" + mine), candidate);
    }
  };
}

async function start() {
  const x = ctx();
  const other = x.currentPrivateOtherUid;
  const name = x.currentPrivateOtherName || "عضو";

  if (!me || !other || call) return;

  if (callsOff)
    return alert("المكالمات مقفولة من الإدارة");

  if (await x.isMutedNow?.(me.uid))
    return alert("إنت مكتوم دلوقتي ومش هتقدر تتصل");

  if (
    x.canSendPrivateMessage &&
    !(await x.canSendPrivateMessage(me.uid, other))
  ) {
    return alert("الخاص مقفول بينكم أو فيه حظر. لازم العضو يفتحلك الخاص الأول");
  }

  if (call) return;

  const c = call = { name, subs: [] };

  screen(name, "جاري الاتصال...", [
    ["إنهاء", "#dc2626", () => end()]
  ]);

  try {
    await connect(c, "caller", "callee");

    const offer = await c.pc.createOffer();
    await c.pc.setLocalDescription(offer);

    if (call !== c) return;

    c.path = "calls/" + other;

    await set(ref(db, c.path), {
      from: me.uid,
      name: x.currentName || "عضو",
      offer: c.pc.localDescription.sdp,
      at: Date.now()
    });

    if (call !== c) return;

    await onDisconnect(ref(db, c.path)).remove();

    await c.publishIce();
    c.listenIce();

    c.subs.push(onValue(
      ref(db, c.path),
      async snap => {
        if (call !== c) return;

        const v = snap.val();

        if (!v) return end("انتهت المكالمة قبل الرد");

        if (v.from !== me.uid)
          return end("بيانات المكالمة غير صحيحة");

        if (v.answer && !c.pc.remoteDescription) {
          try {
            await c.setRemote({
              type: "answer",
              sdp: v.answer
            });

            if (call !== c) return;

            status.textContent = "تم الرد، جاري توصيل الصوت...";
            inCall(name);

          } catch (err) {
            console.error("Set answer:", err);
            end("تعذر إكمال الاتصال؛ حاول مرة أخرى");
          }
        }
      },
      err => {
        console.error("Call listener:", err);
        if (call === c) end("تعذر استقبال رد العضو");
      }
    ));

    c.timeout = setTimeout(() => {
      if (call === c && c.pc?.connectionState !== "connected")
        end("مفيش رد أو تعذر توصيل الاتصال");
    }, 45000);

  } catch (e) {
    console.error("Start call:", e);

    if (call === c) {
      end(
        e.name === "NotAllowedError"
          ? "لازم تسمح باستخدام المايك"
          : e.message === "MIC_UNAVAILABLE"
          ? "المتصفح لا يدعم تشغيل الميكروفون"
          : "تعذر بدء المكالمة؛ تأكد من الاتصال بالإنترنت وإذن المايك"
      );
    }
  }
}

function incoming(v) {
  const c = call = {
    name: v.name || "عضو",
    subs: [],
    path: "calls/" + me.uid
  };

  onDisconnect(ref(db, c.path)).remove()
    .catch(err => console.error("Incoming disconnect:", err));

  navigator.vibrate?.([500, 300, 500, 300, 500]);
  beep();

  c.ring = setInterval(() => {
    beep();
    navigator.vibrate?.([500, 300, 500]);
  }, 2500);

  c.timeout = setTimeout(() => {
    if (call === c) end("مكالمة فائتة");
  }, 45000);

  screen(c.name, "مكالمة صوت واردة", [
    ["✅ رد", "#16a34a", async () => {
      if (call !== c) return;

      clearInterval(c.ring);
      navigator.vibrate?.(0);

      screen(c.name, "جاري توصيل المكالمة...", []);

      try {
        await connect(c, "callee", "caller");

        await c.pc.setRemoteDescription({
          type: "offer",
          sdp: v.offer
        });

        c.remoteReady = true;

        for (const candidate of c.remoteIceQueue.splice(0)) {
          try {
            await c.pc.addIceCandidate(candidate);
          } catch (err) {
            console.error("Incoming queued ICE:", err);
          }
        }

        c.listenIce();

        const answer = await c.pc.createAnswer();
        await c.pc.setLocalDescription(answer);

        if (call !== c) return;

        await update(ref(db, c.path), {
          answer: c.pc.localDescription.sdp
        });

        await c.publishIce();

        status.textContent = "تم الرد، جاري توصيل الصوت...";
        inCall(c.name);

      } catch (e) {
        console.error("Answer call:", e);

        end(
          e.name === "NotAllowedError"
            ? "لازم تسمح باستخدام المايك"
            : "تعذر الرد على المكالمة؛ تأكد من إذن المايك والإنترنت"
        );
      }
    }],

    ["❌ رفض", "#dc2626", () => end("تم الرفض")]
  ]);
}

function addButtons() {
  const head = document.querySelector(
    "#privateChatPage .private-header-actions"
  );

  const menu = document.getElementById("privateMenu");

  if (head && !document.getElementById("callBtn")) {
    const b = document.createElement("button");

    b.id = "callBtn";
    b.type = "button";
    b.textContent = "📞";
    b.title = "مكالمة صوت";
    b.onclick = start;

    head.prepend(b);
  }

  if (
    menu &&
    !document.getElementById("callsToggle") &&
    (ctx().ownerUids || []).includes?.(me?.uid)
  ) {
    const t = document.createElement("button");

    t.id = "callsToggle";
    t.type = "button";

    t.textContent = callsOff
      ? "📞 فتح المكالمات للكل"
      : "📵 قفل المكالمات للكل";

    t.onclick = () => {
      set(ref(db, "settings/callsOff"), !callsOff)
        .catch(() => alert("تعذر الحفظ"));
    };

    menu.appendChild(t);
  }
}

onAuthStateChanged(getAuth(app), user => {
  unsubs.forEach(f => f());
  unsubs = [];

  end();
  me = user;

  document.getElementById("callsToggle")?.remove();

  if (!user) return;

  unsubs.push(onValue(
    ref(db, "settings/callsOff"),
    s => {
      callsOff = s.val() === true;
      document.getElementById("callsToggle")?.remove();
      addButtons();
    },
    err => console.error("Calls settings:", err)
  ));

  unsubs.push(onValue(
    ref(db, "calls/" + user.uid),
    s => {
      const v = s.val();

      if (v?.offer && !v.answer && !call) {
        incoming(v);
      } else if (!v && call?.path === "calls/" + user.uid) {
        end();
      }
    },
    err => console.error("Incoming calls listener:", err)
  ));
});

document.addEventListener("click", () => addButtons(), true);
