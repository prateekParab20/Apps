import { useEffect, useRef, useState } from "react";
import * as db from "../lib/db";
import { startBarcodeScan } from "../lib/scan/barcode";
import { ocrBagLabel, type OcrFields } from "../lib/scan/ocr";
import { useStore } from "../lib/store";
import type { PersonalBean } from "../lib/types";

export function Scan() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { refreshLibrary, setActivePersonal, setTab, coffees } = useStore();
  const [streamReady, setStreamReady] = useState(false);
  const [status, setStatus] = useState("Point at the bag label or barcode");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [fields, setFields] = useState<OcrFields | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();

  useEffect(() => {
    let stopBarcode: (() => void) | undefined;
    let stream: MediaStream | undefined;
    const video = videoRef.current;
    if (!video) return;

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        video.srcObject = stream;
        await video.play();
        setStreamReady(true);
        stopBarcode = await startBarcodeScan(video, (text) => {
          setBarcode(text);
          setStatus(`Barcode: ${text}`);
        });
      } catch {
        setStatus("Camera unavailable — you can still add beans in Library.");
      }
    })();

    return () => {
      stopBarcode?.();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function captureAndOcr() {
    const video = videoRef.current;
    if (!video || busy) return;
    setBusy(true);
    setStatus("Reading label…");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No canvas");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      setPhotoDataUrl(canvas.toDataURL("image/jpeg", 0.7));
      const result = await ocrBagLabel(canvas, (s, p) => {
        setStatus(s);
        setProgress(p);
      });
      setFields(result);
      setStatus("Confirm the fields below");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "OCR failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveBean() {
    if (!fields) return;
    const now = new Date().toISOString();
    const match = coffees.find(
      (c) =>
        fields.origin &&
        c.country.toLowerCase() === fields.origin.toLowerCase() &&
        (fields.name.toLowerCase().includes(c.name.toLowerCase()) ||
          c.name.toLowerCase().includes(fields.name.toLowerCase().slice(0, 8))),
    );
    const bean: PersonalBean = {
      id: `bean-${Date.now()}`,
      name: fields.name,
      roaster: fields.roaster,
      origin: fields.origin,
      process: fields.process,
      roastLevel: fields.roastLevel,
      tastingNotes: fields.tastingNotes,
      openedAt: now.slice(0, 10),
      barcode: barcode || undefined,
      photoDataUrl,
      matchedCatalogId: match?.id,
      createdAt: now,
      updatedAt: now,
    };
    await db.saveBean(bean);
    await refreshLibrary();
    setActivePersonal(bean.id);
    setTab("brew");
  }

  return (
    <div>
      <p className="eyebrow">Capture</p>
      <h1 className="page-title">Scan</h1>
      <p className="lede">
        Photograph a bag label (OCR) or scan a barcode — confirm before saving.
      </p>

      {!fields && (
        <>
          <div className="viewfinder" style={{ marginTop: 16 }}>
            <video ref={videoRef} playsInline muted />
            <div className="chrome" />
          </div>
          <p className="muted" style={{ marginTop: 10 }}>
            {status}
            {busy ? ` · ${Math.round(progress * 100)}%` : ""}
          </p>
          <div className="btn-row">
            <button
              type="button"
              className="cta"
              disabled={!streamReady || busy}
              onClick={() => void captureAndOcr()}
            >
              {busy ? "Reading…" : "Capture & read label"}
            </button>
          </div>
        </>
      )}

      {fields && (
        <div className="form">
          <span className="badge">Confirm</span>
          <label>
            Name
            <input
              value={fields.name}
              onChange={(e) => setFields({ ...fields, name: e.target.value })}
            />
          </label>
          <label>
            Roaster
            <input
              value={fields.roaster}
              onChange={(e) => setFields({ ...fields, roaster: e.target.value })}
            />
          </label>
          <label>
            Origin
            <input
              value={fields.origin}
              onChange={(e) => setFields({ ...fields, origin: e.target.value })}
            />
          </label>
          <label>
            Process
            <input
              value={fields.process}
              onChange={(e) => setFields({ ...fields, process: e.target.value })}
            />
          </label>
          <label>
            Roast
            <select
              value={fields.roastLevel}
              onChange={(e) =>
                setFields({
                  ...fields,
                  roastLevel: e.target.value as OcrFields["roastLevel"],
                })
              }
            >
              <option value="light">Light</option>
              <option value="medium">Medium</option>
              <option value="medium-dark">Medium-dark</option>
              <option value="dark">Dark</option>
            </select>
          </label>
          <label>
            Notes
            <textarea
              value={fields.tastingNotes}
              onChange={(e) =>
                setFields({ ...fields, tastingNotes: e.target.value })
              }
            />
          </label>
          {barcode && (
            <p className="muted">Barcode: {barcode}</p>
          )}
          <div className="btn-row cols-2">
            <button type="button" className="cta" onClick={() => void saveBean()}>
              Save & brew
            </button>
            <button
              type="button"
              className="cta secondary"
              onClick={() => {
                setFields(null);
                setStatus("Point at the bag label or barcode");
              }}
            >
              Retake
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
