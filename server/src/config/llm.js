import OpenAI from 'openai';

export const LLM_CONFIG = {
  chatModel: 'gpt-4o-mini',
  embeddingModel: 'text-embedding-3-small',
  embeddingDimensions: 1536,
};

let clientInstance = null;

export function getLLMClient() {
  if (!clientInstance) {
    const apiKey = process.env.LLM_API_KEY;
    if (!apiKey) {
      throw new Error('LLM_API_KEY is not defined in environment variables.');
    }
    clientInstance = new OpenAI({ apiKey });
  }
  return clientInstance;
}

export async function streamChatCompletion({ systemPrompt, userPrompt, onToken }) {
  const client = getLLMClient();
  const stream = await client.chat.completions.create({
    model: LLM_CONFIG.chatModel,
    temperature: 0.2,
    stream: true,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  let fullText = '';
  for await (const part of stream) {
    const token = part.choices?.[0]?.delta?.content;
    if (token) {
      fullText += token;
      if (onToken) {
        onToken(token);
      }
    }
  }
  return fullText;
}

export async function generateChatCompletion({ systemPrompt, userPrompt }) {
  const client = getLLMClient();
  const response = await client.chat.completions.create({
    model: LLM_CONFIG.chatModel,
    temperature: 0.2,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  return response.choices?.[0]?.message?.content?.trim() || '';
}
