export interface OcrFields {
  rawText: string;
  name: string;
  roaster: string;
  origin: string;
  process: string;
  tastingNotes: string;
  roastLevel: "light" | "medium" | "medium-dark" | "dark";
}

function guessRoast(text: string): OcrFields["roastLevel"] {
  const t = text.toLowerCase();
  if (/light\s*roast|nordic|filter\s*roast/.test(t)) return "light";
  if (/dark\s*roast|french|italian\s*roast|espresso\s*dark/.test(t)) return "dark";
  if (/medium[\s-]*dark|full\s*city/.test(t)) return "medium-dark";
  return "medium";
}

function guessProcess(text: string): string {
  const t = text.toLowerCase();
  if (/natural|dry\s*process/.test(t)) return "Natural / Dry";
  if (/honey/.test(t)) return "Honey";
  if (/washed|wet\s*process/.test(t)) return "Washed / Wet";
  if (/anaerobic/.test(t)) return "Anaerobic";
  return "";
}

function firstLiney(text: string): string[] {
  return text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2 && !/^[0-9.\s]+$/.test(l));
}

/** OCR a bag photo and heuristically parse coffee label fields. */
export async function ocrBagLabel(
  image: HTMLCanvasElement | HTMLImageElement | File | Blob | string,
  onProgress?: (status: string, progress: number) => void,
): Promise<OcrFields> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      if (m.status && onProgress) {
        onProgress(m.status, m.progress ?? 0);
      }
    },
  });
  try {
    const { data } = await worker.recognize(image);
    const rawText = data.text || "";
    const lines = firstLiney(rawText);
    const name = lines[0]?.slice(0, 80) || "Scanned coffee";
    const roaster = lines[1]?.slice(0, 80) || "";
    const originMatch = rawText.match(
      /\b(Ethiopia|Kenya|Colombia|Brazil|Guatemala|Costa Rica|Rwanda|Burundi|Yemen|Peru|Honduras|El Salvador|Panama|Mexico|Indonesia|India|Uganda)\b/i,
    );
    return {
      rawText,
      name,
      roaster,
      origin: originMatch?.[1] || "",
      process: guessProcess(rawText),
      tastingNotes: lines.slice(2, 5).join(" · ").slice(0, 200),
      roastLevel: guessRoast(rawText),
    };
  } finally {
    await worker.terminate();
  }
}
