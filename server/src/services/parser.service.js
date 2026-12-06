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

  try {
    data = await pdfParse(buffer, {
      pagerender: async (pageData) => {
        const pageText = await renderPageText(pageData);
        const pageNumber = pageData.pageNumber || pages.length + 1;
        pages.push({ page: pageNumber, text: pageText });
        return pageText;
      },
    });
  } catch {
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
