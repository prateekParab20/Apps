/**
 * Barcode scan via html5-qrcode + optional Tesseract OCR for nutrition labels.
 * Defaults to the rear (environment) camera and enables common 1D product formats.
 */
window.CookbookScan = (() => {
  let html5Qr = null;
  let lastCode = null;
  let lastAt = 0;
  let lastCameraInfo = null;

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

  function productBarcodeFormats() {
    const F = window.Html5QrcodeSupportedFormats;
    if (!F) return undefined;
    return [
      F.EAN_13,
      F.EAN_8,
      F.UPC_A,
      F.UPC_E,
      F.CODE_128,
      F.CODE_39,
      F.ITF,
      F.CODABAR,
      F.QR_CODE,
    ].filter((x) => x != null);
  }

  function scanConfig({ withVideoSize = true } = {}) {
    const formats = productBarcodeFormats();
    const config = {
      fps: 12,
      // Wide box for 1D grocery barcodes; scales with viewfinder.
      qrbox: (viewfinderWidth, viewfinderHeight) => {
        const w = Math.floor(Math.min(viewfinderWidth * 0.92, 420));
        const h = Math.floor(Math.min(viewfinderHeight * 0.35, Math.max(120, w * 0.38)));
        return { width: Math.max(220, w), height: Math.max(100, h) };
      },
      aspectRatio: 1.777778,
      disableFlip: false,
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
    };
    if (formats?.length) config.formatsToSupport = formats;
    // Higher res helps 1D barcode decode; omit facingMode here so it
    // doesn't fight the cameraIdOrConfig passed to start().
    if (withVideoSize) {
      config.videoConstraints = {
        width: { min: 640, ideal: 1280, max: 1920 },
        height: { min: 480, ideal: 720, max: 1080 },
      };
    }
    return config;
  }

  function isFrontCameraLabel(label) {
    return /(front|user|face|selfie|facing\s*front)/i.test(String(label || ""));
  }

  function isRearCameraLabel(label) {
    const s = String(label || "").toLowerCase();
    if (!s || isFrontCameraLabel(s)) return false;
    return /(back|rear|environment|world|facing\s*back|facing\s*rear|external)/i.test(s);
  }

  function pickRearCameraId(cameras) {
    const list = Array.isArray(cameras) ? cameras : [];
    const rear = list.find((c) => isRearCameraLabel(c.label));
    if (rear?.id) return { id: rear.id, label: rear.label || "rear" };
    const nonFront = list.find((c) => c.label && !isFrontCameraLabel(c.label));
    if (nonFront?.id) return { id: nonFront.id, label: nonFront.label || "camera" };
    // Prefer last device when labels are empty — many phones list front first.
    if (list.length > 1 && list[list.length - 1]?.id) {
      return { id: list[list.length - 1].id, label: list[list.length - 1].label || "camera-1" };
    }
    return list[0]?.id ? { id: list[0].id, label: list[0].label || "camera-0" } : null;
  }

  async function freshScanner(elementId) {
    await stop();
    const Html5Qrcode = await ensureHtml5Qrcode();
    html5Qr = new Html5Qrcode(elementId, /* verbose */ false);
    return html5Qr;
  }

  async function startCamera(elementId, onCode) {
    lastCode = null;
    lastAt = 0;
    lastCameraInfo = null;
    const handler = (decoded) => {
      const code = String(decoded || "").replace(/\s/g, "");
      if (!code) return;
      const now = Date.now();
      if (code === lastCode && now - lastAt < 2500) return;
      lastCode = code;
      lastAt = now;
      onCode(code);
    };

    const attempts = [
      {
        camera: { facingMode: { exact: "environment" } },
        info: "rear (environment exact)",
        config: scanConfig(),
      },
      {
        camera: { facingMode: "environment" },
        info: "rear (environment)",
        config: scanConfig(),
      },
      {
        camera: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        info: "rear (environment + HD)",
        config: scanConfig({ withVideoSize: false }),
      },
    ];

    let lastErr = null;
    for (const attempt of attempts) {
      try {
        await freshScanner(elementId);
        await html5Qr.start(attempt.camera, attempt.config, handler);
        lastCameraInfo = attempt.info;
        return lastCameraInfo;
      } catch (err) {
        lastErr = err;
      }
    }

    // Device-id path for desktop / WebViews that ignore facingMode.
    const Html5Qrcode = await ensureHtml5Qrcode();
    const cameras = await Html5Qrcode.getCameras();
    const picked = pickRearCameraId(cameras);
    if (!picked) {
      throw lastErr || new Error("No camera available");
    }
    await freshScanner(elementId);
    await html5Qr.start(picked.id, scanConfig(), handler);
    lastCameraInfo = `device: ${picked.label}`;
    return lastCameraInfo;
  }

  function getCameraInfo() {
    return lastCameraInfo;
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
    stop,
    scanFile,
    ocrLabelImage,
    parseNutritionText,
    getCameraInfo,
    pickRearCameraId,
    isRearCameraLabel,
  };
})();
