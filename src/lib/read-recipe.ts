import { checkRecipe, referenceIds, type Detection, type ScanResult } from "./recipe-scan";

// Bound decoded pixels and worker lifetime on mobile. Use the source before
// compression for the first read. An already saved recipe can be scanned too.
async function imagePixels(source: Blob | string, signal: AbortSignal) {
  let blob = source;
  if (typeof blob === "string") {
    const response = await fetch(blob, { signal, mode: "same-origin", redirect: "error", cache: "no-store" });
    if (!response.ok || response.headers.get("Content-Type") !== "image/webp") throw Error();
    blob = await response.blob();
  }
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  try {
    signal.throwIfAborted();
    const { width, height } = bitmap;
    const scale = Math.min(1, 2688 / Math.max(width, height), Math.sqrt(3600000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}

export async function readRecipe(source: Blob | string, deckClass: string, signal: AbortSignal): Promise<ScanResult> {
  const pixels = await imagePixels(source, signal);
  signal.throwIfAborted();
  const worker = new Worker(new URL("./recipe-scan.worker.ts", import.meta.url));
  try {
    const result = await new Promise<Detection>((resolve, reject) => {
      const abort = () => reject(Error("cancelled"));
      signal.addEventListener("abort", abort, { once: true });
      worker.onmessage = (event: MessageEvent<Detection | null>) => event.data ? resolve(event.data) : reject(Error("scan failed"));
      worker.onerror = worker.onmessageerror = () => reject(Error("scan failed"));
      worker.postMessage({ pixels, ids: referenceIds }, [pixels.data.buffer]);
    });
    return checkRecipe(result.source, result.cards, deckClass, result.missing);
  } finally {
    worker.terminate();
  }
}
