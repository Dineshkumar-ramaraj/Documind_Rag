import { getLLMClient, getLLMConfig } from '../config/llm.js';

const MAX_BATCH_SIZE = 50;

// Truncated Matryoshka embeddings (e.g. Gemini 3072 -> 1536) must be L2-normalized for cosine search
function normalizeVector(vector) {
  let normSq = 0;
  for (let i = 0; i < vector.length; i += 1) {
    normSq += vector[i] * vector[i];
  }
  const norm = Math.sqrt(normSq);
  if (!norm) return vector;
  return vector.map((v) => v / norm);
}

/**
 * Generate embeddings for an array of strings in batches of at most 50 items.
 */
export async function embedTexts(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const client = getLLMClient();
  const config = getLLMConfig();
  const embeddings = [];

  for (let i = 0; i < texts.length; i += MAX_BATCH_SIZE) {
    const batch = texts.slice(i, i + MAX_BATCH_SIZE);
    const response = await client.embeddings.create({
      model: config.embeddingModel,
      input: batch,
      dimensions: config.embeddingDimensions,
    });

    // Ensure embeddings preserve input order
    const sorted = [...response.data].sort((a, b) => a.index - b.index);
    for (const item of sorted) {
      const vec = config.normalizeEmbeddings
        ? normalizeVector(item.embedding)
        : item.embedding;
      embeddings.push(vec);
    }
  }

  return embeddings;
}

export async function embedQuery(text) {
  const [embedding] = await embedTexts([text]);
  return embedding;
}
