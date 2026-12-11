/**
 * Barcode scan via html5-qrcode + optional Tesseract OCR for nutrition labels.
 */
window.CookbookScan = (() => {
  let html5Qr = null;
  let lastCode = null;
  let lastAt = 0;

  async function ensureHtml5Qrcode() {
    if (window.Html5Qrcode) return window.Html5Qrcode;
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load html5-qrcode"));
      document.head.appendChild(s);
    });
    return window.Html5Qrcode;
  }

  async function ensureTesseract() {
    if (window.Tesseract) return window.Tesseract;
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Failed to load tesseract.js"));
      document.head.appendChild(s);
    });
    return window.Tesseract;
  }

  async function startCamera(elementId, onCode) {
    const Html5Qrcode = await ensureHtml5Qrcode();
    await stop();
    html5Qr = new Html5Qrcode(elementId);
    lastCode = null;
    const cameras = await Html5Qrcode.getCameras();
    const camId = cameras?.[0]?.id;
    const config = { fps: 8, qrbox: { width: 260, height: 140 }, formatsToSupport: undefined };
    const handler = (decoded) => {
      const code = String(decoded || "").replace(/\s/g, "");
      if (!code) return;
      const now = Date.now();
      if (code === lastCode && now - lastAt < 2500) return;
      lastCode = code;
      lastAt = now;
      onCode(code);
    };
    if (camId) {
      await html5Qr.start(camId, config, handler);
    } else {
      await html5Qr.start({ facingMode: "environment" }, config, handler);
    }
  }

  async function stop() {
    if (!html5Qr) return;
    try {
      const state = html5Qr.getState?.();
      // 2 = SCANNING in html5-qrcode
      if (state === 2 || html5Qr.isScanning) await html5Qr.stop();
      await html5Qr.clear();
    } catch {
      /* already stopped */
    }
    html5Qr = null;
  }

  async function scanFile(file) {
    const Html5Qrcode = await ensureHtml5Qrcode();
    const tmp = new Html5Qrcode("qr-file-helper");
    try {
      const result = await tmp.scanFile(file, true);
      return String(result || "").replace(/\s/g, "");
    } finally {
      try {
        await tmp.clear();
      } catch {
        /* ignore */
      }
    }
  }

  function parseNutritionText(text) {
    const t = String(text || "").replace(/,/g, ".");
    const find = (...pats) => {
      for (const p of pats) {
        const m = t.match(p);
        if (m) return Number(m[1]);
      }
      return null;
    };
    const calories = find(
      /(?:calories|energy|kcal)[^\d]{0,12}(\d+(?:\.\d+)?)/i,
      /(\d+(?:\.\d+)?)\s*kcal/i
    );
    const protein = find(/protein[^\d]{0,12}(\d+(?:\.\d+)?)\s*g/i);
    const carbs = find(/(?:carb(?:ohydrate)?s?)[^\d]{0,12}(\d+(?:\.\d+)?)\s*g/i);
    const fat = find(/(?:total\s*)?fat[^\d]{0,12}(\d+(?:\.\d+)?)\s*g/i);
    return {
      calories: Number.isFinite(calories) ? calories : null,
      protein: Number.isFinite(protein) ? protein : null,
      carbs: Number.isFinite(carbs) ? carbs : null,
      fat: Number.isFinite(fat) ? fat : null,
      rawText: text,
    };
  }

  async function ocrLabelImage(fileOrUrl) {
    const Tesseract = await ensureTesseract();
    const result = await Tesseract.recognize(fileOrUrl, "eng", {
      logger: () => {},
    });
    return parseNutritionText(result?.data?.text || "");
  }

  return { startCamera, stop, scanFile, ocrLabelImage, parseNutritionText };
})();
