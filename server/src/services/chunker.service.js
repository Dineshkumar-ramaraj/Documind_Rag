const CHARS_PER_TOKEN = 4;
const DEFAULT_CHUNK_TOKENS = 500;
const DEFAULT_OVERLAP_TOKENS = 50;

/**
 * Find the best natural split point at or before `maxEnd` within [minEnd, maxEnd].
 * Preference order: paragraph break -> line break -> sentence end -> whitespace -> hard cut.
 */
function findSplitIndex(text, start, maxEnd) {
  if (maxEnd >= text.length) {
    return text.length;
  }

  const minEnd = start + Math.floor((maxEnd - start) * 0.5);
  const window = text.slice(minEnd, maxEnd);

  const paragraphOffset = window.lastIndexOf('\n\n');
  if (paragraphOffset !== -1) {
    return minEnd + paragraphOffset + 2;
  }

  const lineOffset = window.lastIndexOf('\n');
  if (lineOffset !== -1) {
    return minEnd + lineOffset + 1;
  }

  const sentenceMatches = [...window.matchAll(/[.!?]\s+/g)];
  if (sentenceMatches.length > 0) {
    const lastMatch = sentenceMatches[sentenceMatches.length - 1];
    return minEnd + lastMatch.index + lastMatch[0].length;
  }

  const spaceOffset = window.lastIndexOf(' ');
  if (spaceOffset !== -1) {
    return minEnd + spaceOffset + 1;
  }

  return maxEnd;
}

/**
 * Advance overlap start to the next word boundary so chunks don't begin mid-word.
 */
function alignOverlapStart(text, rawStart, minAllowedStart) {
  if (rawStart <= minAllowedStart) {
    return minAllowedStart;
  }
  const spaceIdx = text.indexOf(' ', rawStart);
  if (spaceIdx !== -1 && spaceIdx - rawStart < 40) {
    return spaceIdx + 1;
  }
  return rawStart;
}

function normalizePageText(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Split per-page text into ~500-token chunks (~2000 chars) with ~50-token overlap (~200 chars),
 * preserving page numbers and assigning sequential chunkIndex values.
 */
export function chunkPages(
  pages,
  { chunkTokens = DEFAULT_CHUNK_TOKENS, overlapTokens = DEFAULT_OVERLAP_TOKENS } = {}
) {
  const maxChars = chunkTokens * CHARS_PER_TOKEN;
  const overlapChars = overlapTokens * CHARS_PER_TOKEN;
  const chunks = [];
  let chunkIndex = 0;

  for (const { page, text } of pages) {
    const cleaned = normalizePageText(text || '');
    if (!cleaned) {
      continue;
    }

    let start = 0;
    while (start < cleaned.length) {
      const targetEnd = Math.min(start + maxChars, cleaned.length);
      const end = findSplitIndex(cleaned, start, targetEnd);
      const chunkText = cleaned.slice(start, end).trim();

      if (chunkText) {
        chunks.push({
          text: chunkText,
          page,
          chunkIndex,
        });
        chunkIndex += 1;
      }

      if (end >= cleaned.length) {
        break;
      }

      const rawNextStart = end - overlapChars;
      const nextStart = alignOverlapStart(cleaned, rawNextStart, start + 1);
      // Guarantee forward progress even if overlap exceeds chunk length
      start = nextStart > start && nextStart < end ? nextStart : end;
    }
  }

  return chunks;
}
