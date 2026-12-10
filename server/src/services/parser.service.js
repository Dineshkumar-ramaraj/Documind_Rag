import { createRequire } from 'node:module';
import { AppError } from '../middleware/errorHandler.js';

const require = createRequire(import.meta.url);
// Import lib directly to bypass pdf-parse/index.js debug self-test when module.parent is unset
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

const MIN_EXTRACTABLE_CHARS = 10;

async function renderPageText(pageData) {
  const textContent = await pageData.getTextContent({
    normalizeWhitespace: false,
    disableCombineTextItems: false,
  });

  let lastY;
  let text = '';
  for (const item of textContent.items) {
    if (lastY === item.transform[5] || lastY === undefined) {
      text += item.str;
    } else {
      text += '\n' + item.str;
    }
    lastY = item.transform[5];
  }
  return text;
}

/**
 * Extract text per page from a PDF buffer.
 * Returns { pageCount, pages: [{ page, text }] }.
 */
export async function parsePdfByPage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Uploaded PDF file is empty.', 400);
  }

  const pages = [];
  let data;
  // Copy into an isolated Uint8Array (byteOffset === 0, exact ArrayBuffer length)
  // because pdf-parse's bundled pdf.js reads `bytes.buffer` without `byteOffset`,
  // which pulls unrelated bytes from Node's shared 8 KB Buffer pool on small/sliced buffers.
  const pdfBytes = new Uint8Array(buffer);

  try {
    data = await pdfParse(pdfBytes, {
      pagerender: async (pageData) => {
        const pageText = await renderPageText(pageData);
        const pageNumber = pageData.pageNumber || pages.length + 1;
        pages.push({ page: pageNumber, text: pageText });
        return pageText;
      },
    });
  } catch (err) {
    console.error('[PDF Parse Error]', {
      name: err?.name,
      message: err?.message,
      details: err?.details,
      byteLength: buffer.byteLength,
      byteOffset: buffer.byteOffset,
      headerHex: buffer.subarray(0, 8).toString('hex'),
    });
    if (err?.name === 'PasswordException') {
      throw new AppError(
        'This PDF is password-protected or encrypted. Please upload an unencrypted PDF document.',
        400
      );
    }
    throw new AppError(
      'Unable to read PDF. Ensure the file is a valid, unencrypted PDF document.',
      400
    );
  }

  const totalTextLength = pages.reduce(
    (sum, p) => sum + p.text.replace(/\s+/g, '').length,
    0
  );

  if (!data.numpages || totalTextLength < MIN_EXTRACTABLE_CHARS) {
    throw new AppError(
      'This PDF appears to be scanned or contains no extractable text. Please upload a text-based PDF.',
      400
    );
  }

  return {
    pageCount: data.numpages,
    pages,
  };
}
