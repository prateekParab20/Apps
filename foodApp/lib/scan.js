/**
 * Barcode scan via html5-qrcode.
 * Prefers rear camera; never opens a second getUserMedia while the scanner is live
 * (that was killing the feed right after start).
 */
window.CookbookScan = (() => {
  let html5Qr = null;
  let lastCode = null;
  let lastAt = 0;
  let lastCameraInfo = null;
  let lastRearError = null;
  let onCodeHandler = null;
  let scanningActive = false;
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
    return [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128].filter((x) => x != null);
  }

  function scanConfig() {
    const formats = productBarcodeFormats();
    const config = {
      fps: 10,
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

  function describeMediaError(err, attemptLabel = "") {
    const name = err?.name || err?.constructor?.name || "Error";
    const msg = err?.message || String(err);
    let hint = "";
    if (name === "OverconstrainedError" || /overconstrained/i.test(msg)) {
      hint = " Constraint too strict for this device.";
    } else if (name === "NotFoundError" || /not found|requested device not found/i.test(msg)) {
      hint = " No rear camera matched.";
    } else if (
      name === "NotReadableError" ||
      name === "TrackStartError" ||
      /could not start|in use|busy|not readable/i.test(msg)
    ) {
      hint = " Camera busy or blocked — close other camera apps and retry.";
    } else if (name === "NotAllowedError" || /permission|denied|not allowed/i.test(msg)) {
      hint = " Permission denied.";
    } else if (name === "AbortError") {
      hint = " Start aborted (often another getUserMedia raced it).";
    }
    const prefix = attemptLabel ? `[${attemptLabel}] ` : "";
    return `${prefix}${name}: ${msg}${hint}`;
  }

  function isRearLabel(label) {
    const s = String(label || "").toLowerCase();
    if (!s) return false;
    if (/(front|user|face|selfie)/i.test(s)) return false;
    return /(back|rear|environment|world|facing back|facing:.*back)/i.test(s);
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

  async function releaseAllVideoTracks() {
    scanningActive = false;
    try {
      if (html5Qr) {
        const state = html5Qr.getState?.();
        if (state === 2 || html5Qr.isScanning) await html5Qr.stop();
        await html5Qr.clear();
      }
    } catch {
      /* ignore */
    }
    html5Qr = null;
    await new Promise((r) => setTimeout(r, 300));
  }

  async function freshScanner(elementId) {
    await releaseAllVideoTracks();
    clearCachedCameraIds();
    const Html5Qrcode = await ensureHtml5Qrcode();
    html5Qr = new Html5Qrcode(elementId, false);
    return html5Qr;
  }

  /** Soft check — do not tear down a live track for slow metadata. */
  async function noteLiveVideo(elementId) {
    const root = document.getElementById(elementId);
    const video = root?.querySelector("video");
    if (!video) return { facingMode: null, label: "", width: 0, height: 0 };
    await new Promise((r) => setTimeout(r, 300));
    const track = video.srcObject?.getVideoTracks?.()?.[0];
    const settings = track?.getSettings?.() || {};
    return {
      facingMode: settings.facingMode || null,
      label: track?.label || "",
      width: video.videoWidth || 0,
      height: video.videoHeight || 0,
      trackState: track?.readyState || "missing",
    };
  }

  async function listRearDeviceCandidates() {
    const Html5Qrcode = await ensureHtml5Qrcode();
    const cams = (await Html5Qrcode.getCameras()) || [];
    return cams.filter((c) => isRearLabel(c.label)).map((c) => ({ id: c.id, label: c.label || "rear" }));
  }

  /**
   * Start rear camera. No pre-probe getUserMedia (that opened+stopped rear and
   * left it flaky). No second getUserMedia after success.
   */
  async function startCamera(elementId, onCode, onProgress) {
    clearCachedCameraIds();
    lastCode = null;
    lastAt = 0;
    lastRearError = null;
    onCodeHandler = onCode;
    const handler = makeSuccessHandler(onCode);
    const config = scanConfig();
    const attemptLog = [];
    const report = (msg) => {
      if (typeof onProgress === "function") onProgress(msg);
    };

    await releaseAllVideoTracks();

    const facingAttempts = [
      { facingMode: { ideal: "environment" }, info: "rear (environment ideal)" },
      { facingMode: "environment", info: "rear (environment)" },
    ];

    for (const attempt of facingAttempts) {
      try {
        report(`Trying ${attempt.info}…`);
        await freshScanner(elementId);
        await html5Qr.start({ facingMode: attempt.facingMode }, config, handler);
        scanningActive = true;
        const live = await noteLiveVideo(elementId);
        if (live.trackState === "ended" || live.trackState === "missing") {
          throw new Error("Video track ended immediately (no feed)");
        }
        lastCameraInfo = `${attempt.info}${live.facingMode ? ` · facingMode=${live.facingMode}` : ""}${
          live.label ? ` · ${live.label}` : ""
        }`;
        lastRearError = null;
        return { info: lastCameraInfo, attempts: attemptLog };
      } catch (err) {
        const line = describeMediaError(err, attempt.info);
        attemptLog.push(line);
        lastRearError = line;
        report(line);
        await releaseAllVideoTracks();
      }
    }

    // deviceId for back/rear/environment labels — enumerate only, no extra gUM.
    report("Trying rear deviceId from camera labels…");
    let rearCams = [];
    try {
      rearCams = await listRearDeviceCandidates();
    } catch (err) {
      attemptLog.push(describeMediaError(err, "list cameras"));
    }
    if (!rearCams.length) {
      attemptLog.push("No camera labels matched back/rear/environment.");
    }

    for (const cam of rearCams) {
      try {
        report(`Trying deviceId “${cam.label}”…`);
        await freshScanner(elementId);
        await html5Qr.start(cam.id, config, handler);
        scanningActive = true;
        const live = await noteLiveVideo(elementId);
        if (live.trackState === "ended" || live.trackState === "missing") {
          throw new Error("Video track ended immediately (no feed)");
        }
        lastCameraInfo = `rear deviceId: ${cam.label}${live.facingMode ? ` · facingMode=${live.facingMode}` : ""}`;
        lastRearError = null;
        return { info: lastCameraInfo, attempts: attemptLog };
      } catch (err) {
        const line = describeMediaError(err, `deviceId ${cam.label}`);
        attemptLog.push(line);
        lastRearError = line;
        report(line);
        await releaseAllVideoTracks();
      }
    }

    const summary =
      attemptLog.join(" · ") ||
      "Rear camera failed with unknown error — pick a camera from the list.";
    lastRearError = summary;
    const err = new Error(summary);
    err.attempts = attemptLog;
    throw err;
  }

  async function startCameraById(elementId, deviceId, onCode, label = "") {
    if (!deviceId) throw new Error("No camera selected");
    clearCachedCameraIds();
    lastCode = null;
    lastAt = 0;
    onCodeHandler = onCode || onCodeHandler;
    const handler = makeSuccessHandler(onCodeHandler);
    await freshScanner(elementId);
    try {
      await html5Qr.start(deviceId, scanConfig(), handler);
      scanningActive = true;
      const live = await noteLiveVideo(elementId);
      lastCameraInfo = label
        ? `manual: ${label}${live.facingMode ? ` · facingMode=${live.facingMode}` : ""}`
        : `manual: ${deviceId.slice(0, 8)}…`;
      lastRearError = null;
      return lastCameraInfo;
    } catch (err) {
      const line = describeMediaError(err, label || "manual");
      lastRearError = line;
      throw new Error(line);
    }
  }

  /**
   * List cameras. While the scanner is live, NEVER call getUserMedia — that
   * steals the device and stops the preview. Use enumerateDevices / getCameras only.
   */
  async function listCameras({ permitGetUserMedia = false } = {}) {
    const Html5Qrcode = await ensureHtml5Qrcode();
    const canNudge = permitGetUserMedia && !scanningActive && !html5Qr;
    if (canNudge) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        stream.getTracks().forEach((t) => t.stop());
        await new Promise((r) => setTimeout(r, 250));
      } catch {
        /* labels may stay empty */
      }
    }
    clearCachedCameraIds();
    const cams = (await Html5Qrcode.getCameras()) || [];
    return cams.map((c, i) => ({
      id: c.id,
      label: c.label || `Camera ${i + 1}`,
      rear: isRearLabel(c.label),
    }));
  }

  function getCameraInfo() {
    return lastCameraInfo;
  }

  function getLastRearError() {
    return lastRearError;
  }

  function isScanning() {
    return scanningActive;
  }

  async function stop() {
    await releaseAllVideoTracks();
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
    getLastRearError,
    isScanning,
    clearCachedCameraIds,
    describeMediaError,
  };
})();
