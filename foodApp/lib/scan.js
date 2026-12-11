/**
 * Barcode scan via html5-qrcode.
 * Prefers the rear camera; falls back to deviceId labels (back/rear/environment).
 * Surfaces the real DOMException when rear open fails.
 */
window.CookbookScan = (() => {
  let html5Qr = null;
  let lastCode = null;
  let lastAt = 0;
  let lastCameraInfo = null;
  let lastRearError = null;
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

  function formatNames() {
    const F = window.Html5QrcodeSupportedFormats;
    if (!F) return [];
    return productBarcodeFormats().map((id) => F[id] || String(id));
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

  /** Human-readable media error for on-screen status. */
  function describeMediaError(err, attemptLabel = "") {
    const name = err?.name || err?.constructor?.name || "Error";
    const msg = err?.message || String(err);
    let hint = "";
    if (name === "OverconstrainedError" || /overconstrained/i.test(msg)) {
      hint = " Constraint too strict for this device.";
    } else if (name === "NotFoundError" || /not found|requested device not found/i.test(msg)) {
      hint = " No rear camera matched.";
    } else if (name === "NotReadableError" || name === "TrackStartError" || /could not start|in use|busy|not readable/i.test(msg)) {
      hint = " Camera busy or blocked by another app — close other camera apps and retry.";
    } else if (name === "NotAllowedError" || /permission|denied|not allowed/i.test(msg)) {
      hint = " Permission denied.";
    } else if (name === "AbortError") {
      hint = " Start aborted (often a race with another getUserMedia).";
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
    // Best-effort: stop any leftover tracks from prior probes.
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
    await new Promise((r) => setTimeout(r, 250));
  }

  async function freshScanner(elementId) {
    await releaseAllVideoTracks();
    clearCachedCameraIds();
    const Html5Qrcode = await ensureHtml5Qrcode();
    html5Qr = new Html5Qrcode(elementId, false);
    return html5Qr;
  }

  /** Confirm the scanner actually attached a live video track. */
  async function assertLiveVideo(elementId) {
    const root = document.getElementById(elementId);
    const video = root?.querySelector("video");
    if (!video) throw new Error("No video element after start (blank feed)");
    // Wait briefly for metadata
    await new Promise((r) => setTimeout(r, 400));
    const stream = video.srcObject;
    const track = stream?.getVideoTracks?.()?.[0];
    if (!track || track.readyState === "ended") {
      throw new Error("Rear video track ended immediately (no feed)");
    }
    if (video.videoWidth === 0 && video.readyState < 2) {
      await new Promise((r) => setTimeout(r, 500));
      if (video.videoWidth === 0) {
        throw new Error("Rear camera opened but video has no frames (blank feed)");
      }
    }
    const settings = track.getSettings?.() || {};
    return {
      facingMode: settings.facingMode || null,
      label: track.label || "",
      width: video.videoWidth,
      height: video.videoHeight,
    };
  }

  /**
   * Probe getUserMedia for rear so we capture the raw DOMException name/message.
   * Stops the stream immediately — only used for diagnostics / selecting constraints.
   */
  async function probeRearGetUserMedia() {
    const probes = [
      { video: { facingMode: { ideal: "environment" } }, label: "gUM ideal environment" },
      { video: { facingMode: "environment" }, label: "gUM environment" },
      { video: { facingMode: { exact: "environment" } }, label: "gUM exact environment" },
    ];
    const results = [];
    for (const p of probes) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ ...p, audio: false });
        const track = stream.getVideoTracks()[0];
        const settings = track?.getSettings?.() || {};
        stream.getTracks().forEach((t) => t.stop());
        await new Promise((r) => setTimeout(r, 200));
        results.push({
          ok: true,
          label: p.label,
          facingMode: settings.facingMode || null,
          trackLabel: track?.label || "",
        });
        // One success is enough for probe; prefer ideal path.
        break;
      } catch (err) {
        results.push({ ok: false, label: p.label, error: describeMediaError(err, p.label) });
      }
    }
    return results;
  }

  async function listRearDeviceCandidates() {
    const Html5Qrcode = await ensureHtml5Qrcode();
    const cams = await Html5Qrcode.getCameras();
    const list = cams || [];
    const rear = list.filter((c) => isRearLabel(c.label));
    return rear.map((c) => ({ id: c.id, label: c.label || "rear" }));
  }

  /**
   * Start rear camera: ideal facingMode first, then environment string,
   * then deviceId for labels matching back/rear/environment.
   * Never uses exact-only as the sole path; records every failure for UI.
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

    // 1) Soft probe — captures exact DOMException without leaving a stream held.
    report("Probing rear camera…");
    const probes = await probeRearGetUserMedia();
    probes.filter((p) => !p.ok).forEach((p) => attemptLog.push(p.error));
    const probeOk = probes.find((p) => p.ok);

    // 2) html5-qrcode starts — ideal before exact (exact often → OverconstrainedError).
    const facingAttempts = [
      { facingMode: { ideal: "environment" }, info: "rear (environment ideal)" },
      { facingMode: "environment", info: "rear (environment)" },
    ];
    // Only try exact if ideal probe succeeded or we haven't proven exact fails.
    const exactFailed = probes.some(
      (p) => !p.ok && /exact environment/i.test(p.label) && /Overconstrained/i.test(p.error || "")
    );
    if (!exactFailed) {
      facingAttempts.push({ facingMode: { exact: "environment" }, info: "rear (environment exact)" });
    }

    for (const attempt of facingAttempts) {
      try {
        report(`Trying ${attempt.info}…`);
        await freshScanner(elementId);
        await html5Qr.start({ facingMode: attempt.facingMode }, config, handler);
        const live = await assertLiveVideo(elementId);
        lastCameraInfo = `${attempt.info}${live.facingMode ? ` · facingMode=${live.facingMode}` : ""}${
          live.label ? ` · ${live.label}` : ""
        }`;
        lastRearError = null;
        return { info: lastCameraInfo, attempts: attemptLog, probe: probeOk || null };
      } catch (err) {
        const line = describeMediaError(err, attempt.info);
        attemptLog.push(line);
        lastRearError = line;
        report(line);
        await releaseAllVideoTracks();
      }
    }

    // 3) deviceId for cameras whose label says back/rear/environment.
    report("Trying rear deviceId from camera labels…");
    // Permission for labels — use generic video so we don't fight the rear cam constraint.
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      s.getTracks().forEach((t) => t.stop());
      await new Promise((r) => setTimeout(r, 300));
    } catch {
      /* continue */
    }

    const rearCams = await listRearDeviceCandidates();
    if (!rearCams.length) {
      attemptLog.push("No camera labels matched back/rear/environment.");
    }
    for (const cam of rearCams) {
      try {
        report(`Trying deviceId “${cam.label}”…`);
        await freshScanner(elementId);
        await html5Qr.start(cam.id, config, handler);
        const live = await assertLiveVideo(elementId);
        lastCameraInfo = `rear deviceId: ${cam.label}${live.facingMode ? ` · facingMode=${live.facingMode}` : ""}`;
        lastRearError = null;
        return { info: lastCameraInfo, attempts: attemptLog, probe: probeOk || null };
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
      const live = await assertLiveVideo(elementId);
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

  async function listCameras() {
    const Html5Qrcode = await ensureHtml5Qrcode();
    // Do NOT request environment here — that races with rear start and causes NotReadableError.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      stream.getTracks().forEach((t) => t.stop());
      await new Promise((r) => setTimeout(r, 200));
    } catch {
      /* labels may stay empty */
    }
    clearCachedCameraIds();
    const cams = await Html5Qrcode.getCameras();
    return (cams || []).map((c, i) => ({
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
    formatNames,
    clearCachedCameraIds,
    describeMediaError,
  };
})();
