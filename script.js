import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

import {
  getDatabase,
  ref,
  push,
  set,
  get,
  update,
  remove,
  onValue,
  onChildAdded,
  onDisconnect,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js";

// استيراد دوال Firebase Storage
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyBd-4B6V-fo9ANff3yQygJbpoHoVsnkndA",
  authDomain: "aljoker-120d2.firebaseapp.com",
  databaseURL: "https://aljoker-120d2-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "aljoker-120d2",
  storageBucket: "aljoker-120d2.firebasestorage.app",
  messagingSenderId: "322911105440",
  appId: "1:322911105440:web:282756b26ba0fc684eb4c5",
  measurementId: "G-R99G696P7M"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const storage = getStorage(app); // تهيئة Storage

const $ = id => document.getElementById(id);

let currentUser = null;
let currentName = "";
let currentPrivateChat = null;
let activeChatUid = null;
const OWNER_UID = "AG5UvSwpqhZC9x9ncbRKOfp0qFu2";

let stopMessages = null;
let stopOnlineUsers = null;
let stopPrivateChats = null;
let stopPrivateMessages = null;
let stopOtherStatus = null;

let profileSaving = false;
let loginRunning = false;
let uploadRunning = false; // لمنع تكرار الرفع

let selectedBroadcastUids = new Set();
let latestOnlineUsersMap = {};
let broadcastSending = false;

// إنشاء معرف دخول من الاسم
function makeLoginEmail(name) {
  let hash = 2166136261;
  const value = name.trim().toLowerCase();

  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  return "joker" + (hash >>> 0).toString(16) + "@aljoker-login.com";
}

// التنبيهات
function showMessage(text) {
  if ($("message")) $("message").textContent = text;
}

function showChatNotice(text) {
  if ($("chatNotice")) $("chatNotice").textContent = text;
}

// تنسيق الوقت
function formatTime(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

// رمز تمييز النوع
function getGenderBadge(gender) {
  if (gender === "male") return " ♂";
  if (gender === "female") return " ♀";
  return "";
}

// التنقل
function showPage(page) {
  $("onlinePage").hidden = page !== "online";
  $("privatePage").hidden = page !== "private";
  $("privateChatPage").hidden = page !== "privateChat";
  $("publicPage").hidden = page !== "public";
}

function clearPrivateChatListener() {
  if (stopPrivateMessages) {
    stopPrivateMessages();
    stopPrivateMessages = null;
  }
  if (stopOtherStatus) {
    stopOtherStatus();
    stopOtherStatus = null;
  }
  // إيقاف أي عملية رفع صور جارية عند الخروج من المحادثة
  uploadRunning = false;
}

$("onlineTab").onclick = () => showPage("online");
$("privateTab").onclick = () => showPage("private");
$("publicTab").onclick = () => showPage("public");

$("backToPrivateBtn").onclick = () => {
  clearPrivateChatListener();
  currentPrivateChat = null;
  showPage("private");
};

// إيقاف المستمعين
function stopAllListeners() {
  if (stopMessages) stopMessages();
  if (stopOnlineUsers) stopOnlineUsers();
  if (stopPrivateChats) stopPrivateChats();
  clearPrivateChatListener();

  stopMessages = null;
  stopOnlineUsers = null;
  stopPrivateChats = null;
}

// تحديث قائمة اختيار الأعضاء للإرسال الجماعي
function renderBroadcastTargets(users, currentUid) {
  const container = $("broadcastTargets");
  if (!container) return;

  container.innerHTML = "";

  const candidates = Object.entries(users).filter(
    ([uid, data]) => uid !== currentUid && data && data.online === true
  );

  const activeSet = new Set(candidates.map(([uid]) => uid));
  Array.from(selectedBroadcastUids).forEach(uid => {
    if (!activeSet.has(uid)) {
      selectedBroadcastUids.delete(uid);
    }
  });

  if (candidates.length === 0) {
    const emptyMsg = document.createElement("p");
    emptyMsg.textContent = "لا يوجد أعضاء آخرون متصلون للاختيار";
    container.appendChild(emptyMsg);
    if ($("broadcastStatus")) {
      $("broadcastStatus").textContent = "المحددون: 0";
    }
    return;
  }

  candidates.forEach(([uid, data]) => {
    const label = document.createElement("label");
    label.className = "broadcast-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = uid;
    checkbox.checked = selectedBroadcastUids.has(uid);

    checkbox.onchange = () => {
      if (checkbox.checked) {
        selectedBroadcastUids.add(uid);
      } else {
        selectedBroadcastUids.delete(uid);
      }
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent =
          "المحددون: " + selectedBroadcastUids.size;
      }
    };

    const nameSpan = document.createElement("span");
    nameSpan.textContent = (data.name || "عضو") + getGenderBadge(data.gender);

    label.append(checkbox, nameSpan);
    container.appendChild(label);
  });

  if ($("broadcastStatus")) {
    $("broadcastStatus").textContent =
      "المحددون: " + selectedBroadcastUids.size;
  }
}

// عرض قائمة المتصلين
function renderOnlineUsers(users, currentUid) {
  const container = $("onlineUsers");
  if (!container) return;

  container.innerHTML = "";
  let count = 0;

  Object.entries(users).forEach(([uid, data]) => {
    if (!data || data.online !== true) return;

    count++;

    const row = document.createElement("div");
    row.className = "online-user";
    if (data.gender === "male") row.classList.add("gender-male");
    if (data.gender === "female") row.classList.add("gender-female");

    const dot = document.createElement("span");
    dot.className = "online-dot";

    const badge = getGenderBadge(data.gender);
    const username = document.createElement("span");
    username.className = "online-name";
    username.textContent =
      (uid === OWNER_UID
        ? "♠ ALJOKER ♠ 🃏🖤 👑 صاحب الموقع"
        : (data.name || "عضو")) +
      badge +
      (data.age ? " (" + data.age + " سنة)" : " (السن غير محدد)") +
      (uid === currentUid ? " (أنت)" : "");

    row.append(dot, username);

    if (uid !== currentUid) {
      row.style.cursor = "pointer";
      row.onclick = () => openPrivateChat(uid, data.name || "عضو");
    }

    container.appendChild(row);
  });

  if (count === 0) {
    container.textContent = "لا يوجد أعضاء متصلون حالياً";
  }

  renderBroadcastTargets(users, currentUid);
}

// إنشاء حساب جديد
$("saveProfileBtn").onclick = async () => {
  if (profileSaving) return;

  const name = $("name").value.trim();
  const age = Number($("age").value);
  const gender = $("gender") ? $("gender").value : "";
  const password = $("password").value;

  if (!name) {
    showMessage("اكتب اسمك الأول");
    return;
  }

  if (!Number.isInteger(age) || age < 1 || age > 120) {
    showMessage("اكتب عمرك بشكل صحيح");
    return;
  }

  if ($("gender") && !gender) {
    showMessage("اختر النوع (ذكر أو أنثى)");
    return;
  }

  if (password.length < 6) {
    showMessage("كلمة السر لازم تكون 6 أحرف على الأقل");
    return;
  }

  if (currentUser && !currentUser.isAnonymous) {
    showMessage("أنت مسجل بالفعل في حساب");
    return;
  }

  profileSaving = true;
  $("saveProfileBtn").disabled = true;

  try {
    const email = makeLoginEmail(name);
    const credential = EmailAuthProvider.credential(email, password);

    let result;

    if (currentUser && currentUser.isAnonymous) {
      result = await linkWithCredential(currentUser, credential);
    } else {
      result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );
    }

    currentUser = result.user;
    currentName = name;

    await set(ref(db, "publicProfiles/" + currentUser.uid), {
      name: name,
      age: age,
      gender: gender || "",
      online: false,
      lastSeen: Date.now()
    });

    const privateUserRef = ref(
      db,
      "privateUsers/" + currentUser.uid
    );

    const oldPrivateUser = await get(privateUserRef);

    if (oldPrivateUser.exists()) {
      await update(privateUserRef, { age: age });
    } else {
      await set(privateUserRef, {
        age: age,
        createdAt: Date.now()
      });
    }

    $("authSection").hidden = true;
    $("chatSection").hidden = false;

    await startChat(currentUser);

    showMessage("");
    $("password").value = "";

  } catch (error) {
    if (error.code === "auth/credential-already-in-use") {
      showMessage("اسم المستخدم مستخدم بالفعل");
    } else if (error.code === "auth/weak-password") {
      showMessage("كلمة السر ضعيفة");
    } else if (error.code === "auth/email-already-in-use") {
      showMessage("هذا الاسم مستخدم بالفعل");
    } else {
      showMessage("تعذر إنشاء الحساب: " + error.message);
    }
  } finally {
    profileSaving = false;
    $("saveProfileBtn").disabled = false;
  }
};

// تسجيل الدخول لحساب موجود
$("loginBtn").onclick = async () => {
  if (loginRunning) return;

  const name = $("name").value.trim();
  const password = $("password").value;

  if (!name) {
    showMessage("اكتب اسم المستخدم");
    return;
  }

  if (!password) {
    showMessage("اكتب كلمة السر");
    return;
  }

  loginRunning = true;
  $("loginBtn").disabled = true;

  try {
    const email = makeLoginEmail(name);

    const result = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    currentUser = result.user;

    const snapshot = await get(
      ref(db, "publicProfiles/" + currentUser.uid)
    );

    if (!snapshot.exists()) {
      showMessage("الحساب موجود لكن بيانات الملف الشخصي غير موجودة");
      return;
    }

    currentName = snapshot.val().name;

    $("authSection").hidden = true;
    $("chatSection").hidden = false;

    await startChat(currentUser);

    $("password").value = "";
    showMessage("");

  } catch (error) {
    if (
      error.code === "auth/invalid-credential" ||
      error.code === "auth/wrong-password" ||
      error.code === "auth/user-not-found"
    ) {
      showMessage("اسم المستخدم أو كلمة السر غير صحيحة");
    } else {
      showMessage("تعذر تسجيل الدخول: " + error.message);
    }
  } finally {
    loginRunning = false;
    $("loginBtn").disabled = false;
  }
};

// متابعة حالة الحساب
onAuthStateChanged(auth, async user => {
  currentUser = user;

  stopAllListeners();
  activeChatUid = null;
  currentPrivateChat = null;

  if (!user) {
    $("authSection").hidden = false;
    $("chatSection").hidden = true;
    return;
  }

  try {
    const snapshot = await get(
      ref(db, "publicProfiles/" + user.uid)
    );

    if (!snapshot.exists() || !snapshot.val().name) {
      $("authSection").hidden = false;
      $("chatSection").hidden = true;
      return;
    }

    currentName = snapshot.val().name;

    $("authSection").hidden = true;
    $("chatSection").hidden = false;

    await startChat(user);

  } catch (error) {
    showMessage("حصل خطأ: " + error.message);
  }
});

// تشغيل الشات
async function startChat(user) {
  if (activeChatUid === user.uid) return;

  activeChatUid = user.uid;

  try {
    const userRef = ref(db, "publicProfiles/" + user.uid);
    const onlineRef = ref(
      db,
      "publicProfiles/" + user.uid + "/online"
    );
    const lastSeenRef = ref(
      db,
      "publicProfiles/" + user.uid + "/lastSeen"
    );

    await onDisconnect(onlineRef).set(false);
    await onDisconnect(lastSeenRef).set(serverTimestamp());

    await update(userRef, {
      online: true,
      lastSeen: Date.now()
    });

    $("welcome").textContent = "أهلاً يا " + currentName;

    if ($("clearPublicChatBtn")) {
      $("clearPublicChatBtn").hidden = user.uid !== OWNER_UID;
    }

    if (!$("secureAccountBtn")) {
      const secureBtn = document.createElement("button");
      secureBtn.id = "secureAccountBtn";
      secureBtn.textContent = "🔐 تأمين حسابي بكلمة سر";
      secureBtn.style.cssText =
        "display:block;width:100%;margin:10px 0;padding:12px;border-radius:10px;";

      $("welcome").after(secureBtn);

      secureBtn.onclick = async () => {
        if (!currentUser || !currentUser.isAnonymous) {
          showChatNotice("حسابك مربوط بالفعل بكلمة سر");
          return;
        }

        const password = prompt("اكتب كلمة سر من 6 أحرف على الأقل:");

        if (!password) return;

        if (password.length < 6) {
          alert("كلمة السر لازم تكون 6 أحرف على الأقل");
          return;
        }

        try {
          const email = makeLoginEmail(currentName);
          const credential = EmailAuthProvider.credential(email, password);

          const result = await linkWithCredential(currentUser, credential);
          currentUser = result.user;

          showChatNotice("تم تأمين حسابك بنجاح 🔐");

          secureBtn.textContent = "✅ حسابك مؤمّن";
          secureBtn.disabled = true;

        } catch (error) {
          if (error.code === "auth/credential-already-in-use") {
            alert("اسم المستخدم مستخدم في حساب آخر");
          } else {
            alert("تعذر تأمين الحساب: " + error.message);
          }
        }
      };
    }

    showPage("online");

    // الأعضاء المتصلون
    stopOnlineUsers = onValue(
      ref(db, "publicProfiles"),
      snapshot => {
        const users = snapshot.val() || {};
        latestOnlineUsersMap = users;
        renderOnlineUsers(users, user.uid);
      },
      error => showChatNotice("خطأ في جلب المتصلين: " + error.message)
    );

    // المحادثات الخاصة (مع زر المسح من القائمة)
    stopPrivateChats = onValue(
      ref(db, "userChats/" + user.uid),
      snapshot => {
        const chats = snapshot.val() || {};
        const list = $("privateChatsList");

        list.innerHTML = "";

        const entries = Object.entries(chats);

        if (entries.length === 0) {
          list.textContent = "لسه مفيش محادثات خاصة";
          return;
        }

        entries.forEach(([chatId, data]) => {
          const itemRow = document.createElement("div");
          itemRow.className = "private-chat-row";

          const openBtn = document.createElement("button");
          openBtn.className = "private-chat-item";
          openBtn.textContent = "♠ " + (data.otherName || "عضو");
          openBtn.onclick = () => {
            openPrivateChat(
              data.otherUid,
              data.otherName || "عضو"
            );
          };

          const deleteBtn = document.createElement("button");
          deleteBtn.className = "delete-private-chat-btn";
          deleteBtn.textContent = "🗑 مسح";
          deleteBtn.onclick = async event => {
            event.stopPropagation();

            if (!currentUser) return;

            const confirmed = confirm(
              "هل تريد مسح محادثة " + (data.otherName || "هذا العضو") + " من الخاص؟"
            );
            if (!confirmed) return;

            try {
              await remove(ref(db, "userChats/" + currentUser.uid + "/" + chatId));

              if (currentPrivateChat === chatId) {
                clearPrivateChatListener();
                currentPrivateChat = null;
                showPage("private");
              }

              showChatNotice("تم مسح الشخص من قائمة الخاص");
            } catch (error) {
              showChatNotice("تعذر مسح المحادثة: " + error.message);
            }
          };

          itemRow.append(openBtn, deleteBtn);
          list.appendChild(itemRow);
        });
      },
      error => showChatNotice(error.message)
    );

    // الرسائل العامة
    $("messages").innerHTML = "";

    stopMessages = onChildAdded(
      ref(db, "messages"),
      snap => {
        const data = snap.val();
        if (!data) return;

        const div = document.createElement("div");
        div.className = "message";

        const sender = document.createElement("strong");
        sender.textContent = (data.name || "عضو") + ": ";

        const content = document.createTextNode(data.text || "");

        div.append(sender, content);
        $("messages").appendChild(div);

        $("messages").scrollTop =
          $("messages").scrollHeight;
      },
      error => showChatNotice(error.message)
    );

    showChatNotice("");

  } catch (error) {
    activeChatUid = null;
    showChatNotice("تعذر تشغيل الشات: " + error.message);
    throw error;
  }
}

// إرسال رسالة جماعية للأعضاء المحددين في نفس الوقت
if ($("sendBroadcastBtn")) {
  $("sendBroadcastBtn").onclick = async () => {
    if (broadcastSending) return;

    if (!currentUser) {
      showChatNotice("سجل دخولك أولاً");
      return;
    }

    const text = $("broadcastInput") ? $("broadcastInput").value.trim() : "";
    if (!text) {
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent = "اكتب نص الرسالة أولاً";
      }
      return;
    }

    const targetUids = Array.from(selectedBroadcastUids).filter(
      uid => uid !== currentUser.uid && latestOnlineUsersMap[uid]?.online === true
    );

    if (targetUids.length === 0) {
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent = "اختر عضواً واحداً على الأقل";
      }
      return;
    }

    broadcastSending = true;
    $("sendBroadcastBtn").disabled = true;

    try {
      const now = Date.now();
      const updates = {};
      const myUid = currentUser.uid;

      targetUids.forEach(otherUid => {
        const chatId = [myUid, otherUid].sort().join("_");
        const msgId = push(ref(db, "privateChats/" + chatId + "/messages")).key;
        const otherName = latestOnlineUsersMap[otherUid]?.name || "عضو";

        updates["privateChats/" + chatId + "/members/" + myUid] = true;
        updates["privateChats/" + chatId + "/members/" + otherUid] = true;
        updates["privateChats/" + chatId + "/updatedAt"] = now;

        updates["privateChats/" + chatId + "/messages/" + msgId] = {
          uid: myUid,
          name: currentName,
          text: text,
          time: now
        };

        updates["userChats/" + myUid + "/" + chatId + "/otherUid"] = otherUid;
        updates["userChats/" + myUid + "/" + chatId + "/otherName"] = otherName;

        updates["userChats/" + otherUid + "/" + chatId + "/otherUid"] = myUid;
        updates["userChats/" + otherUid + "/" + chatId + "/otherName"] = currentName;
      });

      updates["publicProfiles/" + myUid + "/lastSeen"] = now;

      await update(ref(db), updates);

      $("broadcastInput").value = "";
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent =
          "تم إرسال الرسالة لـ " + targetUids.length + " عضو بنجاح";
      }
      showChatNotice("");
    } catch (error) {
      if ($("broadcastStatus")) {
        $("broadcastStatus").textContent = "تعذر الإرسال الجماعي: " + error.message;
      }
      showChatNotice("تعذر الإرسال الجماعي: " + error.message);
    } finally {
      broadcastSending = false;
      $("sendBroadcastBtn").disabled = false;
    }
  };
}

if ($("broadcastInput")) {
  $("broadcastInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && $("sendBroadcastBtn")) {
      $("sendBroadcastBtn").click();
    }
  });
}

// مسح كل رسائل الشات العام (للمالك فقط)
if ($("clearPublicChatBtn")) {
  $("clearPublicChatBtn").onclick = async () => {
    if (!currentUser || currentUser.uid !== OWNER_UID) return;

    const ok = confirm("هل أنت متأكد من مسح كل رسائل الشات العام نهائياً؟");
    if (!ok) return;

    try {
      await remove(ref(db, "messages"));
      $("messages").innerHTML = "";
      showChatNotice("تم مسح الشات العام بالكامل");
    } catch (error) {
      showChatNotice("تعذر مسح الشات العام: " + error.message);
    }
  };
}

// مسح المحادثة الحالية من جوه صفحة الدردشة الخاصة
if ($("deleteCurrentPrivateBtn")) {
  $("deleteCurrentPrivateBtn").onclick = async () => {
    if (!currentUser || !currentPrivateChat) return;

    const ok = confirm("هل تريد مسح هذه المحادثة من الخاص؟");
    if (!ok) return;

    try {
      const chatIdToDelete = currentPrivateChat;

      clearPrivateChatListener();
      currentPrivateChat = null;

      await remove(ref(db, "userChats/" + currentUser.uid + "/" + chatIdToDelete));

      showPage("private");
      showChatNotice("تم مسح المحادثة من قائمة الخاص");
    } catch (error) {
      showChatNotice("تعذر مسح المحادثة: " + error.message);
    }
  };
}

// فتح محادثة خاصة (مع النوع، آخر ظهور، وقت كل رسالة، وإرسال الصور)
async function openPrivateChat(otherUid, otherName) {
  if (!currentUser || otherUid === currentUser.uid) return;

  try {
    showChatNotice("جاري فتح المحادثة...");

    const myUid = currentUser.uid;
    const chatId = [myUid, otherUid].sort().join("_");

    const chatRef = ref(db, "privateChats/" + chatId);

    await update(chatRef, {
      members: {
        [myUid]: true,
        [otherUid]: true
      },
      updatedAt: serverTimestamp() // استخدام serverTimestamp
    });

    await update(
      ref(db, "userChats/" + myUid + "/" + chatId),
      {
        otherUid: otherUid,
        otherName: otherName
      }
    );

    await update(
      ref(db, "userChats/" + otherUid + "/" + chatId),
      {
        otherUid: myUid,
        otherName: currentName
      }
    );

    clearPrivateChatListener();
    currentPrivateChat = chatId;

    $("privateChatTitle").textContent = "محادثة مع " + otherName;
    if ($("privateChatStatus")) {
      $("privateChatStatus").textContent = "";
      $("privateChatStatus").classList.remove("is-online");
    }
    $("privateMessages").innerHTML = "";

    showPage("privateChat");

    // متابعة حالة الاتصال وآخر ظهور للطرف الآخر
    stopOtherStatus = onValue(
      ref(db, "publicProfiles/" + otherUid),
      snap => {
        const profile = snap.val() || {};
        const displayName = profile.name || otherName;
        const badge = getGenderBadge(profile.gender);

        $("privateChatTitle").textContent = "محادثة مع " + displayName + badge;

        if ($("privateChatStatus")) {
          const isOnline = profile.online === true;
          $("privateChatStatus").classList.toggle("is-online", isOnline);

          if (isOnline) {
            $("privateChatStatus").textContent = "متصل الآن";
          } else if (profile.lastSeen) {
            $("privateChatStatus").textContent = "آخر ظهور: " + formatTime(profile.lastSeen);
          } else {
            $("privateChatStatus").textContent = "غير متصل";
          }
        }
      },
      error => showChatNotice(error.message)
    );

    // رسائل الدردشة الخاصة مع وقت الإرسال (ودعم الصور)
    stopPrivateMessages = onChildAdded(
      ref(db, "privateChats/" + chatId + "/messages"),
      snap => {
        const data = snap.val();
        if (!data) return;

        const div = document.createElement("div");
        div.className = "message";
        
        const sender = document.createElement("strong");
        sender.textContent = (data.name || "عضو") + ": ";

        // دعم عرض الصور
        let messageContent = document.createDocumentFragment();
        messageContent.appendChild(sender);
        
        if (data.imageUrl) {
            const img = document.createElement("img");
            img.src = data.imageUrl;
            img.className = "chat-image";
            img.alt = "صورة من " + (data.name || "عضو");
            
            // إضافة حدث لفتح الصورة بحجم كامل عند الضغط عليها
            img.onclick = () => window.open(data.imageUrl, '_blank');
            
            div.classList.add("has-image");
            messageContent.appendChild(img);
            
            if (data.text) {
                const textSpan = document.createElement("span");
                textSpan.className = "message-with-text";
                textSpan.textContent = data.text;
                messageContent.appendChild(textSpan);
            }
        } else {
             const content = document.createTextNode(data.text || "");
             messageContent.appendChild(content);
        }

        const timeSpan = document.createElement("span");
        timeSpan.className = "message-time";
        const formatted = formatTime(data.time);
        timeSpan.textContent = formatted ? " (" + formatted + ")" : "";

        div.appendChild(messageContent);
        div.appendChild(timeSpan);
        $("privateMessages").appendChild(div);

        $("privateMessages").scrollTop =
          $("privateMessages").scrollHeight;
      },
      error => showChatNotice(error.message)
    );

    showChatNotice("");

  } catch (error) {
    showChatNotice("تعذر فتح المحادثة: " + error.message);
  }
}

// رفع الصورة وإرسالها
async function uploadAndSendImage(file) {
  if (uploadRunning || !currentUser || !currentPrivateChat) return;

  if (file.size > 5 * 1024 * 1024) { // حد أقصى 5 ميجابايت
    alert("حجم الصورة كبير جداً. الحد الأقصى 5 ميجابايت.");
    return;
  }

  uploadRunning = true;
  showChatNotice("جاري رفع الصورة...");

  try {
    const myUid = currentUser.uid;
    const timestamp = Date.now();
    // إنشاء مسار فريد للصورة في Storage
    const imagePath = `privateChatImages/${currentPrivateChat}/${myUid}_${timestamp}_${file.name}`;
    const imageRef = storageRef(storage, imagePath);

    // رفع الصورة
    const uploadResult = await uploadBytes(imageRef, file);
    // الحصول على رابط التحميل العام
    const downloadUrl = await getDownloadURL(uploadResult.ref);

    // إرسال الرسالة بقاعدة البيانات
    await push(
      ref(db, "privateChats/" + currentPrivateChat + "/messages"),
      {
        uid: myUid,
        name: currentName,
        text: $("privateMessageInput").value.trim(), // النص المكتوب مع الصورة
        imageUrl: downloadUrl,
        time: timestamp
      }
    );

    await update(ref(db, "publicProfiles/" + myUid), {
      lastSeen: timestamp
    });

    $("privateMessageInput").value = "";
    $("privateImageInput").value = ""; // مسح اختيار الملف
    showChatNotice("");

  } catch (error) {
    showChatNotice("تعذر رفع الصورة: " + error.message);
    $("privateImageInput").value = ""; // مسح الملف عند الخطأ
  } finally {
    uploadRunning = false;
  }
}

// زر اختيار الصورة
if ($("privateImageBtn")) {
    $("privateImageBtn").onclick = () => {
        if (uploadRunning) return;
        $("privateImageInput").click();
    };
}

// عند اختيار ملف
if ($("privateImageInput")) {
    $("privateImageInput").onchange = (event) => {
        const file = event.target.files[0];
        if (file && currentUser && currentPrivateChat) {
            uploadAndSendImage(file);
        }
    };
}

// إرسال رسالة عامة
$("sendBtn").onclick = async () => {
  const text = $("messageInput").value.trim();

  if (!text || !currentUser) return;

  try {
    await push(ref(db, "messages"), {
      uid: currentUser.uid,
      name: currentName,
      text: text,
      time: Date.now()
    });

    $("messageInput").value = "";
    showChatNotice("");

  } catch (error) {
    showChatNotice(error.message);
  }
};

// تعديل زر إرسال النص فقط (سواء مع صورة مختارة أو بدونها)
$("sendPrivateBtn").onclick = async () => {
    const text = $("privateMessageInput").value.trim();
    const file = $("privateImageInput") ? $("privateImageInput").files[0] : null;

    if (!currentUser || !currentPrivateChat) return;

    // إذا كان في ملف مختار، نستخدم دالة الرفع
    if (file) {
        uploadAndSendImage(file);
        return;
    }

    // إذا كان نص فقط
    if (!text) return;

    try {
        const timestamp = Date.now();
        await push(
          ref(db, "privateChats/" + currentPrivateChat + "/messages"),
          {
            uid: currentUser.uid,
            name: currentName,
            text: text,
            time: timestamp
          }
        );

        await update(ref(db, "publicProfiles/" + currentUser.uid), {
          lastSeen: timestamp
        });

        $("privateMessageInput").value = "";
        showChatNotice("");

    } catch (error) {
        showChatNotice("تعذر إرسال الرسالة: " + error.message);
    }
};

// الإرسال بزر Enter
$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    $("sendBtn").click();
  }
});

$("privateMessageInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    $("sendPrivateBtn").click();
  }
});

// تسجيل الخروج
$("logoutBtn").onclick = async () => {
  if (!currentUser) return;

  if (currentUser.isAnonymous) {
    showChatNotice(
      "حسابك غير مربوط بكلمة سر. أنشئ حسابًا دائمًا أولًا حتى لا تفقد إمكانية الرجوع إليه."
    );
    return;
  }

  const confirmed = confirm(
    "هل تريد تسجيل الخروج من حساب الجوكر؟"
  );

  if (!confirmed) return;

  try {
    await update(ref(db, "publicProfiles/" + currentUser.uid), {
      online: false,
      lastSeen: Date.now()
    });

    await signOut(auth);

    showChatNotice("");

  } catch (error) {
    showChatNotice("تعذر تسجيل الخروج: " + error.message);
  }
};

console.log("ALJOKER SCRIPT WITH IMAGE UPLOAD WORKING");
