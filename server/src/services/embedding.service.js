import { getLLMClient, LLM_CONFIG } from '../config/llm.js';

const MAX_BATCH_SIZE = 50;

/**
 * Generate embeddings for an array of strings in batches of at most 50 items.
 */
export async function embedTexts(texts) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const client = getLLMClient();
  const embeddings = [];

  for (let i = 0; i < texts.length; i += MAX_BATCH_SIZE) {
    const batch = texts.slice(i, i + MAX_BATCH_SIZE);
    const response = await client.embeddings.create({
      model: LLM_CONFIG.embeddingModel,
      input: batch,
    });

    // Ensure embeddings preserve input order
    const sorted = [...response.data].sort((a, b) => a.index - b.index);
    for (const item of sorted) {
      embeddings.push(item.embedding);
    }
  }

  return embeddings;
}

export async function embedQuery(text) {
  const [embedding] = await embedTexts([text]);
  return embedding;
}
