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
  onValue,
  onChildAdded,
  onDisconnect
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

let profileSaving = false;
let loginRunning = false;
let sendingPrivateImage = false;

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

// التنقل
function showPage(page) {
  if ($("onlinePage")) $("onlinePage").hidden = page !== "online";
  if ($("privatePage")) $("privatePage").hidden = page !== "private";
  if ($("privateChatPage")) $("privateChatPage").hidden = page !== "privateChat";
  if ($("publicPage")) $("publicPage").hidden = page !== "public";
}

if ($("onlineTab")) $("onlineTab").onclick = () => showPage("online");
if ($("privateTab")) $("privateTab").onclick = () => showPage("private");
if ($("publicTab")) $("publicTab").onclick = () => showPage("public");

if ($("backToPrivateBtn")) {
  $("backToPrivateBtn").onclick = () => {
    if (stopPrivateMessages) {
      stopPrivateMessages();
      stopPrivateMessages = null;
    }

    currentPrivateChat = null;
    showPage("private");
  };
}

// إيقاف المستمعين
function stopAllListeners() {
  if (stopMessages) stopMessages();
  if (stopOnlineUsers) stopOnlineUsers();
  if (stopPrivateChats) stopPrivateChats();
  if (stopPrivateMessages) stopPrivateMessages();

  stopMessages = null;
  stopOnlineUsers = null;
  stopPrivateChats = null;
  stopPrivateMessages = null;
}

// تحويل وضغط الصورة إلى Base64
function compressImageToBase64(file, maxWidth = 700, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = event => {
      const img = new Image();

      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const base64 = canvas.toDataURL("image/jpeg", quality);
        resolve(base64);
      };

      img.onerror = () => reject(new Error("تعذر قراءة الصورة"));
      img.src = event.target.result;
    };

    reader.onerror = () => reject(new Error("فشل تحميل ملف الصورة"));
    reader.readAsDataURL(file);
  });
}

// إنشاء حساب جديد
if ($("saveProfileBtn")) {
  $("saveProfileBtn").onclick = async () => {
    if (profileSaving) return;

    const name = $("name").value.trim();
    const age = Number($("age").value);
    const password = $("password").value;

    if (!name) {
      showMessage("اكتب اسمك الأول");
      return;
    }

    if (!Number.isInteger(age) || age < 1 || age > 120) {
      showMessage("اكتب عمرك بشكل صحيح");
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
        result = await createUserWithEmailAndPassword(auth, email, password);
      }

      currentUser = result.user;
      currentName = name;

      await set(ref(db, "publicProfiles/" + currentUser.uid), {
        name: name,
        age: age,
        online: false
      });

      const privateUserRef = ref(db, "privateUsers/" + currentUser.uid);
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
      if ($("saveProfileBtn")) $("saveProfileBtn").disabled = false;
    }
  };
}

// تسجيل الدخول لحساب موجود
if ($("loginBtn")) {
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
      const result = await signInWithEmailAndPassword(auth, email, password);
      currentUser = result.user;

      const snapshot = await get(ref(db, "publicProfiles/" + currentUser.uid));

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
      if ($("loginBtn")) $("loginBtn").disabled = false;
    }
  };
}

// متابعة حالة الحساب
onAuthStateChanged(auth, async user => {
  currentUser = user;

  stopAllListeners();
  activeChatUid = null;
  currentPrivateChat = null;

  if (!user) {
    if ($("authSection")) $("authSection").hidden = false;
    if ($("chatSection")) $("chatSection").hidden = true;
    return;
  }

  try {
    const snapshot = await get(ref(db, "publicProfiles/" + user.uid));

    if (!snapshot.exists() || !snapshot.val().name) {
      if ($("authSection")) $("authSection").hidden = false;
      if ($("chatSection")) $("chatSection").hidden = true;
      return;
    }

    currentName = snapshot.val().name;

    if ($("authSection")) $("authSection").hidden = true;
    if ($("chatSection")) $("chatSection").hidden = false;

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
    const onlineRef = ref(db, "publicProfiles/" + user.uid + "/online");

    await onDisconnect(onlineRef).set(false);

    await update(userRef, {
      online: true
    });

    if ($("welcome")) {
      $("welcome").textContent = "أهلاً يا " + currentName;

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
    }

    showPage("online");

    // الأعضاء المتصلون
    if ($("onlineUsers")) {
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

            const dot = document.createElement("span");
            dot.className = "online-dot";

            const username = document.createElement("span");
            username.className = "online-name";

            username.textContent =
              (uid === OWNER_UID
                ? "♠ ALJOKER 👑 صاحب الموقع"
                : data.name || "عضو") +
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
            $("onlineUsers").textContent = "لا يوجد أعضاء متصلون حالياً";
          }
        },
        error => showChatNotice(error.message)
      );
    }

    // المحادثات الخاصة
    if ($("privateChatsList")) {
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
            const button = document.createElement("button");

            button.className = "private-chat-item";
            button.textContent = "♠ " + (data.otherName || "عضو");

            button.onclick = () => {
              openPrivateChat(data.otherUid, data.otherName || "عضو");
            };

            list.appendChild(button);
          });
        },
        error => showChatNotice(error.message)
      );
    }

    // الرسائل العامة
    if ($("messages")) {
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

          $("messages").scrollTop = $("messages").scrollHeight;
        },
        error => showChatNotice(error.message)
      );
    }

    showChatNotice("");
  } catch (error) {
    activeChatUid = null;
    showChatNotice("تعذر تشغيل الشات: " + error.message);
    throw error;
  }
}

// فتح محادثة خاصة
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

    await update(ref(db, "userChats/" + myUid + "/" + chatId), {
      otherUid: otherUid,
      otherName: otherName
    });

    await update(ref(db, "userChats/" + otherUid + "/" + chatId), {
      otherUid: myUid,
      otherName: currentName
    });

    if (stopPrivateMessages) {
      stopPrivateMessages();
      stopPrivateMessages = null;
    }

    currentPrivateChat = chatId;

    if ($("privateChatTitle")) {
      $("privateChatTitle").textContent = "محادثة مع " + otherName;
    }

    if ($("privateMessages")) {
      $("privateMessages").innerHTML = "";
    }

    showPage("privateChat");

    stopPrivateMessages = onChildAdded(
      ref(db, "privateChats/" + chatId + "/messages"),
      snap => {
        const data = snap.val();
        if (!data || !$("privateMessages")) return;

        const div = document.createElement("div");
        div.className = "message";

        const sender = document.createElement("strong");
        sender.textContent = (data.name || "عضو") + ": ";

        div.append(sender);

        if (data.type === "image" && data.imageData) {
          const img = document.createElement("img");
          img.src = data.imageData;
          img.alt = "صورة";
          img.style.maxWidth = "220px";
          img.style.maxHeight = "220px";
          img.style.borderRadius = "10px";
          img.style.display = "block";
          img.style.marginTop = "6px";
          div.appendChild(img);
        } else {
          const content = document.createTextNode(data.text || "");
          div.appendChild(content);
        }

        $("privateMessages").appendChild(div);
        $("privateMessages").scrollTop = $("privateMessages").scrollHeight;
      },
      error => showChatNotice(error.message)
    );

    showChatNotice("");
  } catch (error) {
    showChatNotice("تعذر فتح المحادثة: " + error.message);
  }
}

// إرسال رسالة عامة
if ($("sendBtn")) {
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
}

// إرسال رسالة خاصة نصية
if ($("sendPrivateBtn")) {
  $("sendPrivateBtn").onclick = async () => {
    const text = $("privateMessageInput").value.trim();

    if (!text || !currentUser || !currentPrivateChat) return;

    try {
      await push(
        ref(db, "privateChats/" + currentPrivateChat + "/messages"),
        {
          uid: currentUser.uid,
          name: currentName,
          type: "text",
          text: text,
          time: Date.now()
        }
      );

      $("privateMessageInput").value = "";
      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر إرسال الرسالة: " + error.message);
    }
  };
}

// إرسال صورة في الشات الخاص بدون Storage
if ($("privateImageBtn") && $("privateImageInput")) {
  $("privateImageBtn").onclick = () => {
    if (!currentUser || !currentPrivateChat || sendingPrivateImage) return;
    $("privateImageInput").click();
  };

  $("privateImageInput").onchange = async event => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";

    if (!file || !currentUser || !currentPrivateChat || sendingPrivateImage) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      showChatNotice("اختر ملف صورة صحيح");
      return;
    }

    if (file.size > 6 * 1024 * 1024) {
      showChatNotice("حجم الصورة كبير، اختر صورة أصغر");
      return;
    }

    sendingPrivateImage = true;
    $("privateImageBtn").disabled = true;
    showChatNotice("جاري ضغط وإرسال الصورة...");

    try {
      const imageData = await compressImageToBase64(file, 700, 0.6);

      await push(
        ref(db, "privateChats/" + currentPrivateChat + "/messages"),
        {
          uid: currentUser.uid,
          name: currentName,
          type: "image",
          imageData: imageData,
          time: Date.now()
        }
      );

      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر إرسال الصورة: " + error.message);
    } finally {
      sendingPrivateImage = false;
      if ($("privateImageBtn")) $("privateImageBtn").disabled = false;
    }
  };
}

// الإرسال بزر Enter
if ($("messageInput")) {
  $("messageInput").addEventListener("keydown", event => {
    if (event.key === "Enter") {
      $("sendBtn").click();
    }
  });
}

if ($("privateMessageInput")) {
  $("privateMessageInput").addEventListener("keydown", event => {
    if (event.key === "Enter") {
      $("sendPrivateBtn").click();
    }
  });
}

// تسجيل الخروج
if ($("logoutBtn")) {
  $("logoutBtn").onclick = async () => {
    if (!currentUser) return;

    if (currentUser.isAnonymous) {
      showChatNotice(
        "حسابك غير مربوط بكلمة سر. أنشئ حسابًا دائمًا أولًا حتى لا تفقد إمكانية الرجوع إليه."
      );
      return;
    }

    const confirmed = confirm("هل تريد تسجيل الخروج من حساب الجوكر؟");
    if (!confirmed) return;

    try {
      await set(
        ref(db, "publicProfiles/" + currentUser.uid + "/online"),
        false
      );

      await signOut(auth);

      showChatNotice("");
    } catch (error) {
      showChatNotice("تعذر تسجيل الخروج: " + error.message);
    }
  };
}

console.log("ALJOKER SCRIPT WORKING");

// تحويل وضغط الصورة قبل إرسالها إلى Realtime Database
function compressImageToBase64(file, maxWidth = 800, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        // إخراج الصورة بصيغة JPEG مضغوطة لتقليل حجم النص في قاعدة البيانات
        const compressedBase64 = canvas.toDataURL("image/jpeg", quality);
        resolve(compressedBase64);
      };

      img.onerror = () => reject(new Error("تعذر قراءة الصورة."));
      img.src = event.target.result;
    };

    reader.onerror = () => reject(new Error("فشل تحميل الملف."));
    reader.readAsDataURL(file);
  });
}

// مثال على إرسال الصورة داخل محادثة خاصة في Realtime Database
async function sendPrivateCompressedImage(dbRef, senderName, file) {
  if (!file || !file.type.startsWith("image/")) {
    throw new Error("من فضلك اختر ملف صورة صحيح.");
  }

  // حد أقصى للملف الأصلي قبل الضغط (مثلاً 8 ميجابايت)
  const maxBytes = 8 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error("حجم الصورة كبير جداً، اختر صورة أصغر.");
  }

  const imageDataUrl = await compressImageToBase64(file, 800, 0.65);

  await dbRef.push({
    sender: senderName,
    type: "image",
    imageData: imageDataUrl,
    createdAt: Date.now()
  });
}
