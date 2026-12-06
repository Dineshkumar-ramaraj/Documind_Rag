import { embedQuery } from './embedding.service.js';
import { retrieveChunks } from './retriever.service.js';
import { generateChatCompletion, streamChatCompletion } from '../config/llm.js';
import { buildRagUserPrompt, RAG_SYSTEM_PROMPT } from '../utils/prompts.js';

export const NO_RESULTS_MESSAGE = "I couldn't find this in your documents.";
const SNIPPET_MAX_CHARS = 220;

function formatSnippet(text) {
  const normalized = (text || '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= SNIPPET_MAX_CHARS) {
    return normalized;
  }
  return `${normalized.slice(0, SNIPPET_MAX_CHARS).trimEnd()}...`;
}

export function formatSources(chunks) {
  return chunks.map((chunk) => ({
    file: chunk.fileName,
    page: chunk.page,
    snippet: formatSnippet(chunk.text),
    score: Number(chunk.score.toFixed(4)),
  }));
}

export async function retrieveRelevantChunks({
  question,
  ownerId,
  docIds = [],
  topK = 5,
  minScore,
}) {
  const queryVector = await embedQuery(question);
  return retrieveChunks({
    queryVector,
    ownerId,
    docIds,
    topK,
    minScore,
  });
}

export async function streamRagAnswer({
  question,
  ownerId,
  docIds = [],
  topK = 5,
  onSources,
  onToken,
}) {
  const chunks = await retrieveRelevantChunks({
    question,
    ownerId,
    docIds,
    topK,
  });

  const sources = formatSources(chunks);
  if (onSources) {
    onSources(sources);
  }

  if (chunks.length === 0) {
    if (onToken) {
      onToken(NO_RESULTS_MESSAGE);
    }
    return { answer: NO_RESULTS_MESSAGE, sources };
  }

  const userPrompt = buildRagUserPrompt(question, chunks);
  const answer = await streamChatCompletion({
    systemPrompt: RAG_SYSTEM_PROMPT,
    userPrompt,
    onToken,
  });

  return { answer, sources };
}

export async function generateRagAnswer({
  question,
  ownerId,
  docIds = [],
  topK = 5,
}) {
  const chunks = await retrieveRelevantChunks({
    question,
    ownerId,
    docIds,
    topK,
  });

  const sources = formatSources(chunks);

  if (chunks.length === 0) {
    return { answer: NO_RESULTS_MESSAGE, chunks, sources };
  }

  const userPrompt = buildRagUserPrompt(question, chunks);
  const answer = await generateChatCompletion({
    systemPrompt: RAG_SYSTEM_PROMPT,
    userPrompt,
  });

  return { answer, chunks, sources };
}
