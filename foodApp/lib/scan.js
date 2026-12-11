/**
 * Barcode scan via html5-qrcode.
 * Auto-start uses facingMode "environment" only (no deviceId).
 * Manual camera picker lists devices when the browser ignores facingMode.
 */
window.CookbookScan = (() => {
  let html5Qr = null;
  let lastCode = null;
  let lastAt = 0;
  let lastCameraInfo = null;
  let onCodeHandler = null;
  const CAMERA_CACHE_KEYS = [
    "html5qrcode_camera_id",
    "html5-qrcode-camera-id",
    "Html5QrcodeCameraId",
    "selectedCameraId",
  ];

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

  /** Drop any previously persisted camera device IDs so start() cannot reuse front cam. */
  function clearCachedCameraIds() {
    try {
      CAMERA_CACHE_KEYS.forEach((k) => {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      });
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && /html5.?qr|camera.?id|selectedCamera/i.test(k)) localStorage.removeItem(k);
      }
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && /html5.?qr|camera.?id|selectedCamera/i.test(k)) sessionStorage.removeItem(k);
      }
    } catch {
      /* private mode */
    }
  }

  function productBarcodeFormats() {
    const F = window.Html5QrcodeSupportedFormats;
    if (!F) return undefined;
    // Grocery barcodes: EAN-13, UPC-A, Code-128 (+ close relatives).
    return [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128].filter((x) => x != null);
  }

  function formatNames() {
    const F = window.Html5QrcodeSupportedFormats;
    if (!F) return [];
    return productBarcodeFormats().map((id) => F[id] || String(id));
  }

  function scanConfig() {
    const formats = productBarcodeFormats();
    const config = {
      fps: 10,
      // Wide box so 1D barcodes fit inside the scan region.
      qrbox: (viewfinderWidth, viewfinderHeight) => {
        const w = Math.floor(Math.min(viewfinderWidth * 0.94, 480));
        const h = Math.floor(Math.min(viewfinderHeight * 0.4, Math.max(140, w * 0.42)));
        return { width: Math.max(240, w), height: Math.max(120, h) };
      },
      aspectRatio: 1.777778,
      disableFlip: false,
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
    };
    if (formats?.length) config.formatsToSupport = formats;
    return config;
  }

  function makeSuccessHandler(onCode) {
    return (decoded) => {
      const code = String(decoded || "").replace(/\s/g, "");
      if (!code) return;
      const now = Date.now();
      if (code === lastCode && now - lastAt < 2500) return;
      lastCode = code;
      lastAt = now;
      onCode(code);
    };
  }

  async function freshScanner(elementId) {
    await stop();
    clearCachedCameraIds();
    const Html5Qrcode = await ensureHtml5Qrcode();
    html5Qr = new Html5Qrcode(elementId, false);
    return html5Qr;
  }

  /**
   * Auto-start: facingMode environment only — never pass a deviceId.
   * Returns camera info string for status UI.
   */
  async function startCamera(elementId, onCode) {
    clearCachedCameraIds();
    lastCode = null;
    lastAt = 0;
    onCodeHandler = onCode;
    const handler = makeSuccessHandler(onCode);
    const config = scanConfig();

    const facingAttempts = [
      { facingMode: { exact: "environment" }, info: "rear (environment exact)" },
      { facingMode: "environment", info: "rear (environment)" },
      { facingMode: { ideal: "environment" }, info: "rear (environment ideal)" },
    ];

    let lastErr = null;
    for (const attempt of facingAttempts) {
      try {
        await freshScanner(elementId);
        // Camera arg is ONLY facingMode — no deviceId.
        await html5Qr.start({ facingMode: attempt.facingMode }, config, handler);
        lastCameraInfo = attempt.info;
        return lastCameraInfo;
      } catch (err) {
        lastErr = err;
      }
    }

    lastCameraInfo = null;
    throw lastErr || new Error("Rear camera (environment) unavailable — pick a camera below");
  }

  /** Start a specific device from the manual picker. */
  async function startCameraById(elementId, deviceId, onCode, label = "") {
    if (!deviceId) throw new Error("No camera selected");
    clearCachedCameraIds();
    lastCode = null;
    lastAt = 0;
    onCodeHandler = onCode || onCodeHandler;
    const handler = makeSuccessHandler(onCodeHandler);
    await freshScanner(elementId);
    await html5Qr.start(deviceId, scanConfig(), handler);
    lastCameraInfo = label ? `manual: ${label}` : `manual: ${deviceId.slice(0, 8)}…`;
    return lastCameraInfo;
  }

  async function listCameras() {
    const Html5Qrcode = await ensureHtml5Qrcode();
    // Permission nudge so labels are populated (not empty "camera 1").
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        /* labels may stay empty */
      }
    }
    clearCachedCameraIds();
    const cams = await Html5Qrcode.getCameras();
    return (cams || []).map((c, i) => ({
      id: c.id,
      label: c.label || `Camera ${i + 1}`,
    }));
  }

  function getCameraInfo() {
    return lastCameraInfo;
  }

  async function stop() {
    if (!html5Qr) return;
    try {
      const state = html5Qr.getState?.();
      if (state === 2 || html5Qr.isScanning) await html5Qr.stop();
      await html5Qr.clear();
    } catch {
      /* already stopped */
    }
    html5Qr = null;
  }

  async function scanFile(file) {
    const Html5Qrcode = await ensureHtml5Qrcode();
    const tmp = new Html5Qrcode("qr-file-helper", false);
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

  return {
    startCamera,
    startCameraById,
    listCameras,
    stop,
    scanFile,
    ocrLabelImage,
    parseNutritionText,
    getCameraInfo,
    formatNames,
    clearCachedCameraIds,
  };
})();
