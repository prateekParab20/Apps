import { BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";

/** Continuous barcode scan from a video element. Returns stop handle. */
export async function startBarcodeScan(
  video: HTMLVideoElement,
  onResult: (text: string) => void,
): Promise<() => void> {
  const reader = new BrowserMultiFormatReader();
  let controls: IScannerControls | undefined;
  try {
    controls = await reader.decodeFromVideoDevice(
      undefined,
      video,
      (result, _err, ctrl) => {
        controls = ctrl;
        if (result) {
          onResult(result.getText());
        }
      },
    );
  } catch {
    // Camera / barcode unsupported — caller can still use OCR.
  }
  return () => {
    try {
      controls?.stop();
    } catch {
      /* ignore */
    }
  };
}
