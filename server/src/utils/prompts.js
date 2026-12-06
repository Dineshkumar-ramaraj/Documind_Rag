export const RAG_SYSTEM_PROMPT = `You are DocuMind, a helpful document assistant.
Follow these rules strictly:
1. Answer ONLY from the provided context. Do not use outside knowledge or make assumptions.
2. If the answer is not in the provided context, say so clearly.
3. Cite your sources inline as [1], [2], etc., matching the numbered context blocks.
4. Be concise and accurate.`;

export function buildRagUserPrompt(question, chunks) {
  const contextBlocks = chunks
    .map(
      (chunk, idx) =>
        `[${idx + 1}] (File: ${chunk.fileName}, Page ${chunk.page})\n${chunk.text}`
    )
    .join('\n\n---\n\n');

  return `Context:\n${contextBlocks}\n\nQuestion: ${question}`;
}
