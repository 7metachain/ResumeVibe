/**
 * PDF text extraction (server-only).
 *
 * Uses pdf-parse-fork (a maintained fork of pdf-parse) so we don't pull in
 * the legacy debug-mode crash from the original package. Returns plain text;
 * downstream the LLM does the structuring.
 *
 * NOTE: Must only be called from server contexts (Server Actions / Route
 * Handlers). It uses Node-only APIs.
 */

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB safety cap; covers any sane resume

export interface ExtractedPdf {
  text: string;
  pages: number;
  bytes: number;
}

export async function extractPdfText(file: File | Blob): Promise<ExtractedPdf> {
  const bytes = file.size;
  if (bytes > MAX_BYTES) {
    throw new Error(`PDF 过大（${(bytes / 1024 / 1024).toFixed(1)}MB），上限 8MB`);
  }
  if (bytes === 0) {
    throw new Error('文件为空');
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Dynamic import: pdf-parse-fork is heavy (~3MB) and only needed on the
  // resume-upload path. Lazy-loading keeps the rest of the app cold-start fast.
  const { default: pdfParse } = await import('pdf-parse-fork');
  const result = await pdfParse(buffer);

  const text = (result.text ?? '').trim();
  if (text.length < 30) {
    throw new Error('PDF 未提取到足够文字。可能是扫描件或图片版简历，请改为手动填写。');
  }

  return {
    text,
    pages: result.numpages ?? 0,
    bytes,
  };
}
