import { rasterizePdfPage, type PdfDocument } from "../lib/pdfRaster";

export async function preparePrintPages<T>(documentPdf: PdfDocument, signal: AbortSignal, print: () => Promise<T>) {
  const root = document.createElement("div");
  root.id = "check-print-document";
  const urls: string[] = [];
  try {
    for (let number = 1; number <= documentPdf.numPages; number++) {
      const blob = await rasterizePdfPage(documentPdf, number, 4.166666667, signal);
      signal.throwIfAborted();
      const image = document.createElement("img");
      image.alt = `Page ${number}`;
      image.src = URL.createObjectURL(blob);
      urls.push(image.src);
      root.append(image);
    }
    document.body.append(root);
    await Promise.all(Array.from(root.querySelectorAll("img"), img => img.decode()));
    signal.throwIfAborted();
    return await print();
  } finally {
    root.remove();
    urls.forEach(url => URL.revokeObjectURL(url));
  }
}
