import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient, {
  API_URL,
  getApiErrorMessage,
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
} from '../api/client';

/**
 * Parse a single SSE event block into { event, data }.
 */
function parseSseBlock(block) {
  let event = 'message';
  const dataLines = [];

  for (const rawLine of block.split(/\r?\n/)) {
    if (rawLine.startsWith('event:')) {
      event = rawLine.slice(6).trim();
    } else if (rawLine.startsWith('data:')) {
      dataLines.push(rawLine.slice(5).trim());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  const rawData = dataLines.join('\n');
  try {
    return { event, data: JSON.parse(rawData) };
  } catch {
    return { event, data: rawData };
  }
}

export function useStreamChat({ onError } = {}) {
  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef(null);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let active = true;

    async function fetchHistory() {
      setLoadingHistory(true);
      try {
        const { data } = await apiClient.get('/chat/history');
        if (active && Array.isArray(data?.messages)) {
          setMessages(
            data.messages.map((msg) => ({
              id: msg._id,
              role: msg.role,
              content: msg.content,
              sources: msg.sources || [],
              streaming: false,
            }))
          );
        }
      } catch (err) {
        if (active) {
          onErrorRef.current?.(getApiErrorMessage(err, 'Failed to load chat history.'));
        }
      } finally {
        if (active) setLoadingHistory(false);
      }
    }

    fetchHistory();
    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false } : m))
    );
  }, []);

  const clearMessages = useCallback(async () => {
    stopStreaming();
    try {
      await apiClient.delete('/chat/history');
      setMessages([]);
    } catch (err) {
      onErrorRef.current?.(getApiErrorMessage(err, 'Failed to clear chat history.'));
    }
  }, [stopStreaming]);

  const sendMessage = useCallback(
    async ({ question, docIds = [] }) => {
      const trimmed = question.trim();
      if (!trimmed || isStreaming) return;

      const userMsgId = `user-${Date.now()}`;
      const assistantMsgId = `assistant-${Date.now() + 1}`;

      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', content: trimmed },
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          sources: [],
          streaming: true,
        },
      ]);

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsStreaming(true);

      const updateAssistant = (updater) => {
        setMessages((prev) =>
          prev.map((msg) => (msg.id === assistantMsgId ? updater(msg) : msg))
        );
      };

      try {
        const token = localStorage.getItem(TOKEN_STORAGE_KEY);
        const response = await fetch(`${API_URL}/api/chat/ask`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ question: trimmed, docIds }),
          signal: controller.signal,
        });

        if (!response.ok) {
          if (response.status === 401) {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
            localStorage.removeItem(USER_STORAGE_KEY);
            window.dispatchEvent(new Event('documind:unauthorized'));
          }
          let errorMessage = `Request failed (${response.status})`;
          try {
            const payload = await response.json();
            if (payload?.error) errorMessage = payload.error;
          } catch {
            // Keep default HTTP error message
          }
          throw new Error(errorMessage);
        }

        if (!response.body) {
          throw new Error('Streaming is not supported by this browser.');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || '';

          for (const frame of frames) {
            if (!frame.trim()) continue;
            const parsed = parseSseBlock(frame);
            if (!parsed) continue;

            if (parsed.event === 'sources') {
              const sources = Array.isArray(parsed.data) ? parsed.data : [];
              updateAssistant((msg) => ({ ...msg, sources }));
            } else if (parsed.event === 'token') {
              const token = parsed.data?.token || '';
              if (token) {
                updateAssistant((msg) => ({
                  ...msg,
                  content: msg.content + token,
                }));
              }
            } else if (parsed.event === 'error') {
              throw new Error(parsed.data?.error || 'Failed to generate answer.');
            } else if (parsed.event === 'done') {
              updateAssistant((msg) => ({ ...msg, streaming: false }));
            }
          }
        }

        if (buffer.trim()) {
          const parsed = parseSseBlock(buffer);
          if (parsed?.event === 'token' && parsed.data?.token) {
            updateAssistant((msg) => ({
              ...msg,
              content: msg.content + parsed.data.token,
            }));
          }
        }

        updateAssistant((msg) => ({ ...msg, streaming: false }));
      } catch (err) {
        if (err.name === 'AbortError') {
          updateAssistant((msg) => ({ ...msg, streaming: false }));
          return;
        }
        const message = err?.message || 'Failed to get response.';
        onErrorRef.current?.(message);
        updateAssistant((msg) => ({
          ...msg,
          content: msg.content || `Error: ${message}`,
          error: true,
          streaming: false,
        }));
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [isStreaming]
  );

  return {
    messages,
    loadingHistory,
    isStreaming,
    sendMessage,
    stopStreaming,
    clearMessages,
  };
}
