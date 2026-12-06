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
