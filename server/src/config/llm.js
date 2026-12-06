import OpenAI from 'openai';

const PROVIDERS = {
  gemini: {
    name: 'gemini',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    chatModel: 'gemini-flash-lite-latest',
    embeddingModel: 'gemini-embedding-001',
    embeddingDimensions: 1536,
    normalizeEmbeddings: true,
  },
  openai: {
    name: 'openai',
    baseURL: undefined,
    chatModel: 'gpt-4o-mini',
    embeddingModel: 'text-embedding-3-small',
    embeddingDimensions: 1536,
    normalizeEmbeddings: false,
  },
};

function resolveProviderName() {
  const explicit = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (explicit && PROVIDERS[explicit]) {
    return explicit;
  }
  const key = process.env.LLM_API_KEY?.trim() || '';
  if (key.startsWith('sk-')) {
    return 'openai';
  }
  return 'gemini';
}

export function getLLMConfig() {
  const provider = resolveProviderName();
  const base = PROVIDERS[provider];
  return {
    ...base,
    chatModel: process.env.LLM_CHAT_MODEL?.trim() || base.chatModel,
  };
}

let clientInstance = null;
let clientCacheKey = null;

export function getLLMClient() {
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('LLM_API_KEY is not defined in environment variables.');
  }

  const config = getLLMConfig();
  const cacheKey = `${config.name}:${apiKey.slice(0, 8)}`;

  if (!clientInstance || clientCacheKey !== cacheKey) {
    clientInstance = new OpenAI({
      apiKey,
      ...(config.baseURL ? { baseURL: config.baseURL } : {}),
    });
    clientCacheKey = cacheKey;
  }
  return clientInstance;
}

export async function streamChatCompletion({ systemPrompt, userPrompt, onToken }) {
  const client = getLLMClient();
  const config = getLLMConfig();

  const stream = await client.chat.completions.create({
    model: config.chatModel,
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
  const config = getLLMConfig();

  const response = await client.chat.completions.create({
    model: config.chatModel,
    temperature: 0.2,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  return response.choices?.[0]?.message?.content?.trim() || '';
}
