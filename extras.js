/* extras.js — ALJOKER / شات الجوكر */
import { ref, onValue, query, orderByChild, startAt, limitToLast, set, update, remove, push, get } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = (id) => document.getElementById(id);

const STORY_MS = 24 * 60 * 60 * 1000;
const MAX_STORY_IMAGE_BYTES = 350 * 1024;

// تعطيل فلتر الشتائم بأمان بدون إلقاء أخطاء
const profanityHit = () => false;
window.__jokerCheckText = () => true;

let currentUser = null;
let currentProfile = null;
let storiesMap = {};
let activeStoryId = null;
let storyTimer = null;
let subs = [];

function clearSubs() {
  while (subs.length) {
    const fn = subs.pop();
    try { if (typeof fn === "function") fn(); } catch (_) {}
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTimeAgo(ts) {
  const diff = Math.max(0, Date.now() - Number(ts || 0));
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "الآن";
  const min = Math.floor(sec / 60);
  if (min < 60) return `منذ ${min} د`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `منذ ${hr} س`;
  const day = Math.floor(hr / 24);
  return `منذ ${day} ي`;
}

function closeStoryViewer() {
  activeStoryId = null;
  if (storyTimer) {
    clearTimeout(storyTimer);
    storyTimer = null;
  }
  const modal = $("storyViewerModal") || $("storyModal");
  if (modal) {
    modal.hidden = true;
    modal.classList.remove("open", "active", "show");
  }
}

function openStoryViewer(storyId) {
  const story = storiesMap[storyId];
  if (!story) return;
  activeStoryId = storyId;

  const modal = $("storyViewerModal") || $("storyModal");
  const imgEl = $("storyViewerImg") || $("storyModalImg");
  const textEl = $("storyViewerText") || $("storyModalText");
  const authorEl = $("storyViewerAuthor") || $("storyModalAuthor");
  const timeEl = $("storyViewerTime") || $("storyModalTime");

  if (imgEl) {
    if (story.imageData) {
      imgEl.src = story.imageData;
      imgEl.hidden = false;
    } else {
      imgEl.removeAttribute("src");
      imgEl.hidden = true;
    }
  }
  if (textEl) {
    textEl.textContent = story.text || "";
    textEl.hidden = !story.text;
  }
  if (authorEl) {
    authorEl.textContent = story.authorName || story.username || "مستخدم";
  }
  if (timeEl) {
    timeEl.textContent = formatTimeAgo(story.createdAt);
  }

  if (modal) {
    modal.hidden = false;
    modal.classList.add("open", "active", "show");
  }

  if (currentUser && story.uid && story.uid !== currentUser.uid) {
    set(ref(window.db, `stories/${storyId}/views/${currentUser.uid}`), Date.now()).catch(() => {});
  }

  if (storyTimer) clearTimeout(storyTimer);
  storyTimer = setTimeout(() => {
    closeStoryViewer();
  }, 6000);
}

function renderStories() {
  const listEl = $("storiesList") || $("storiesBar") || $("storiesContainer");
  if (!listEl) return;

  const now = Date.now();
  const entries = Object.entries(storiesMap || {})
    .filter(([, s]) => s && Number(s.createdAt || 0) >= now - STORY_MS)
    .sort((a, b) => Number(b[1].createdAt || 0) - Number(a[1].createdAt || 0))
    .slice(0, 15);

  if (!entries.length) {
    listEl.innerHTML = `<div class="empty-stories">لا توجد حالات حالياً</div>`;
    return;
  }

  listEl.innerHTML = entries.map(([id, s]) => {
    const name = escapeHtml(s.authorName || s.username || "عضو");
    const ago = escapeHtml(formatTimeAgo(s.createdAt));
    const avatar = s.authorPhoto
      ? `<img src="${escapeHtml(s.authorPhoto)}" alt="${name}" class="story-avatar-img">`
      : `<div class="story-avatar-fallback">${name.slice(0, 1)}</div>`;
    const preview = s.imageData
      ? `<img src="${escapeHtml(s.imageData)}" alt="" class="story-thumb">`
      : `<div class="story-text-preview">${escapeHtml((s.text || "").slice(0, 45))}</div>`;

    return `
      <div class="story-card" data-story-id="${escapeHtml(id)}">
        <div class="story-card-head">
          ${avatar}
          <div class="story-meta">
            <span class="story-name">${name}</span>
            <span class="story-time">${ago}</span>
          </div>
        </div>
        ${preview}
      </div>
    `;
  }).join("");

  listEl.querySelectorAll("[data-story-id]").forEach((card) => {
    card.addEventListener("click", () => {
      const sid = card.getAttribute("data-story-id");
      if (sid) openStoryViewer(sid);
    });
  });
}

async function compressStoryImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة الصورة"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("تعذر تحميل الصورة"));
      img.onload = () => {
        const maxW = 540;
        let w = img.width;
        let h = img.height;
        if (w > maxW) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.55;
        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        while (dataUrl.length * 0.75 > MAX_STORY_IMAGE_BYTES && quality > 0.2) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL("image/jpeg", quality);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function handlePublishStory() {
  if (!currentUser || !window.db) return;
  const textInput = $("storyTextInput") || $("newStoryText");
  const fileInput = $("storyImageInput") || $("newStoryImage");
  const text = (textInput?.value || "").trim();
  const file = fileInput?.files?.[0] || null;

  if (!text && !file) return;

  let imageData = "";
  if (file) {
    imageData = await compressStoryImage(file);
  }

  const storyRef = push(ref(window.db, "stories"));
  await set(storyRef, {
    uid: currentUser.uid,
    authorName: currentProfile?.displayName || currentProfile?.username || "♠ ALJOKER 👑",
    username: currentProfile?.username || "",
    authorPhoto: currentProfile?.photo || "",
    text,
    imageData,
    createdAt: Date.now()
  });

  if (textInput) textInput.value = "";
  if (fileInput) fileInput.value = "";
}

function bindStaticEvents() {
  const publishBtn = $("publishStoryBtn") || $("sendStoryBtn");
  if (publishBtn && !publishBtn.dataset.bound) {
    publishBtn.dataset.bound = "1";
    publishBtn.addEventListener("click", () => {
      handlePublishStory().catch((err) => console.error(err));
    });
  }

  const closeBtn = $("closeStoryViewerBtn") || $("closeStoryModal");
  if (closeBtn && !closeBtn.dataset.bound) {
    closeBtn.dataset.bound = "1";
    closeBtn.addEventListener("click", closeStoryViewer);
  }
}

function startExtrasForUser(user) {
  clearSubs();
  currentUser = user;
  const db = window.db;
  if (!db || !user) return;

  const uid = user.uid;

  const profSub = onValue(ref(db, `users/${uid}/profile`), (snap) => {
    currentProfile = snap.val() || null;
  }, () => {});
  subs.push(profSub);

  // تحميل القصص عند فتح صفحة الأونلاين فقط وبحد أقصى 15 قصة لتقليل استهلاك البيانات
  let storiesSub = null;
  const ensureStoriesSub = () => {
    if (storiesSub || !uid) return;
    const qStories = query(
      ref(db, "stories"),
      orderByChild("createdAt"),
      startAt(Date.now() - STORY_MS),
      limitToLast(15)
    );
    storiesSub = onValue(qStories, (s) => {
      storiesMap = s.val() || {};
      renderStories();
    }, () => {});
  };
  subs.push(() => {
    if (storiesSub) {
      storiesSub();
      storiesSub = null;
    }
  });

  const onPage = $("onlinePage");
  if (onPage) {
    const observer = new MutationObserver(() => {
      if (!onPage.hidden) ensureStoriesSub();
    });
    observer.observe(onPage, { attributes: true, attributeFilter: ["hidden"] });
    subs.push(() => observer.disconnect());
    if (!onPage.hidden) ensureStoriesSub();
  } else {
    ensureStoriesSub();
  }
}

bindStaticEvents();

if (window.auth) {
  onAuthStateChanged(window.auth, (user) => {
    if (user) {
      startExtrasForUser(user);
    } else {
      currentUser = null;
      currentProfile = null;
      storiesMap = {};
      clearSubs();
      renderStories();
    }
  });
}

export { profanityHit, renderStories, openStoryViewer, closeStoryViewer };
