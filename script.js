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
  $("message").textContent = text;
}

function showChatNotice(text) {
  $("chatNotice").textContent = text;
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

    // إظهار زر مسح العام لصاحب الموقع فقط
    if ($("clearPublicChatBtn")) {
      $("clearPublicChatBtn").hidden = user.uid !== OWNER_UID;
    }

    // زر تأمين الحساب بكلمة سر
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

        $("onlineUsers").innerHTML = "";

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
              ? "♠ ALJOKER ♠ 🃏🖤 👑 صاحب الموق"
              : (data.name || "عضو")) +
            badge +
            (data.age ? " (" + data.age + " سنة)" : " (السن غير محدد)") +
            (uid === user.uid ? " (أنت)" : "");

          row.append(dot, username);

          if (uid !== user.uid) {
            row.style.cursor = "pointer";

            row.onclick = () => {
              openPrivateChat(uid, data.name || "عضو");
            };
          }

          $("onlineUsers").appendChild(row);
        });

        if (count === 0) {
          $("onlineUsers").textContent =
            "لا يوجد أعضاء متصلون حالياً";
        }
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

// فتح محادثة خاصة (مع النوع، آخر ظهور، ووقت كل رسالة)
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
      updatedAt: Date.now()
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
          if (profile.online === true) {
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

    // رسائل الدردشة الخاصة مع وقت الإرسال
    stopPrivateMessages = onChildAdded(
      ref(db, "privateChats/" + chatId + "/messages"),
      snap => {
        const data = snap.val();
        if (!data) return;

        const div = document.createElement("div");
        div.className = "message";

        const sender = document.createElement("strong");
        sender.textContent = (data.name || "عضو") + ": ";

        const content = document.createTextNode(data.text || "");

        const timeSpan = document.createElement("span");
        timeSpan.className = "message-time";
        const formatted = formatTime(data.time);
        timeSpan.textContent = formatted ? " (" + formatted + ")" : "";

        div.append(sender, content, timeSpan);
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

// إرسال رسالة خاصة
$("sendPrivateBtn").onclick = async () => {
  const text = $("privateMessageInput").value.trim();

  if (!text || !currentUser || !currentPrivateChat) return;

  try {
    await push(
      ref(db, "privateChats/" + currentPrivateChat + "/messages"),
      {
        uid: currentUser.uid,
        name: currentName,
        text: text,
        time: Date.now()
      }
    );

    await update(ref(db, "publicProfiles/" + currentUser.uid), {
      lastSeen: Date.now()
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

console.log("ALJOKER SCRIPT WORKING");
/* تمييز الولد والبنت في قائمة المتصلين وعنوان الخاص */
.gender-male .online-name,
.online-name.gender-male {
  color: #38bdf8; /* أزرق للولد */
}

.gender-female .online-name,
.online-name.gender-female {
  color: #f472b6; /* وردي للبنت */
}

/* حالة الاتصال وآخر ظهور في الدردشة الخاصة */
#privateChatStatus {
  font-size: 0.85rem;
  color: #94a3b8;
  margin-top: 4px;
  margin-bottom: 10px;
}

#privateChatStatus.is-online {
  color: #22c55e;
  font-weight: 600;
}

/* وقت إرسال الرسالة */
.message-time {
  font-size: 0.75rem;
  color: #94a3b8;
  margin-inline-start: 6px;
  white-space: nowrap;
}

/* صف المحادثة الخاصة وزر المسح من القائمة */
.private-chat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.private-chat-row .private-chat-item {
  flex: 1;
  text-align: start;
}

.delete-private-chat-btn {
  background-color: #dc2626;
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 0.85rem;
  cursor: pointer;
  transition: background-color 0.2s ease, transform 0.1s ease;
}

.delete-private-chat-btn:hover {
  background-color: #b91c1c;
}

.delete-private-chat-btn:active {
  transform: scale(0.97);
}

/* زر مسح المحادثة داخل صفحة الشات الخاص */
#deleteCurrentPrivateBtn {
  background-color: #ef4444;
  color: #ffffff;
  border: none;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 0.85rem;
  cursor: pointer;
  margin-inline-start: 8px;
}

#deleteCurrentPrivateBtn:hover {
  background-color: #dc2626;
}

/* زر مسح الشات العام (للمالك) */
#clearPublicChatBtn {
  background-color: #991b1b;
  color: #ffffff;
  border: 1px solid #f87171;
  border-radius: 8px;
  padding: 8px 14px;
  font-size: 0.85rem;
  cursor: pointer;
  margin-bottom: 10px;
}

#clearPublicChatBtn:hover {
  background-color: #7f1d1d;
}
