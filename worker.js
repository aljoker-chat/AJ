// وسيط مساعد الجوكر (Cloudflare Worker). المفتاح بيتحط كـ Secret باسم GEMINI_KEY
const SITE = "https://aljoker-chat.github.io";
const MODEL = "gemini-3.5-flash-lite";
const SYSTEM = `أنت "مساعد الجوكر"، بوت في شات ALJOKER. اتكلم بالعامية المصرية بود واختصار (سطرين أو تلاتة).
أنت بوت ومش شخص حقيقي، ولو حد سأل قول كده بوضوح. ما تدعيش إنك صاحب الشات.
معلومات الشات:
- لو حد سأل ليه فاضي: لسه جديد، وفيه ناس محترمين، ويقدر يعزم صحابه.
- فيه قصص (زرار ➕ قصة)، غرف، ورسايل خاصة.
- كل يوم دخول بنقطة، وكل 10 رسايل بنقطة. المتجر من الإعدادات: الأسماء 100، الإطارات 50 أو 150، الإيموجي 50، لمدة شهر.
- قفل الخاص أو الوسائط: الإعدادات ثم الخصوصية، ولشخص واحد من ⋮ جوه المحادثة.
- اللي يتضايق يقدر يحظر ويبلغ والإدارة تراجع.
ما تخترعش مزايا أو وعود. لو مش عارف قول يبعت لـALJOKER في الخاص.
ما تطلبش بيانات شخصية. لو الكلام فيه خطر على حد، شجعه يكلم حد يثق فيه أو الطوارئ فوراً.`;

export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": SITE,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };
    const out = (data, status = 200) => Response.json(data, { status, headers: cors });
    // صفحة فحص مؤقتة: بتظهر لما تدوس Visit ومش بتعرض المفتاح
    if (req.method === "GET") {
      if (!env.GEMINI_KEY) return new Response("المفتاح GEMINI_KEY مش موجود", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
      const t = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY.trim() },
        body: JSON.stringify({ contents: [{ parts: [{ text: "hi" }] }] })
      });
      const d = await t.json().catch(() => ({}));
      return new Response(t.ok ? "OK: الذكاء الاصطناعي شغال" : "ERROR " + t.status + ": " + (d.error?.message || ""),
        { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST" || req.headers.get("Origin") !== SITE) return out({ error: "forbidden" }, 403);
    try {
      const { history } = await req.json();
      const contents = history.slice(-8).map(m => ({
        role: m.bot ? "model" : "user",
        parts: [{ text: String(m.text).slice(0, 400) }]
      }));
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + MODEL + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_KEY.trim() },
        body: JSON.stringify({ system_instruction: { parts: [{ text: SYSTEM }] }, contents })
      });
      const data = await r.json();
      const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
      if (!r.ok || !text) return out({ error: "ai" }, 502);
      return out({ text });
    } catch (_) {
      return out({ error: "bad request" }, 400);
    }
  }
};
