import { useEffect, useRef, useState } from 'react';
import { useStreamChat } from '../hooks/useStreamChat';
import MessageBubble from './MessageBubble';

export default function ChatWindow({ documents, selectedDocIds, onError }) {
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  const readyDocs = documents.filter((d) => d.status === 'ready');
  const hasReadyDocs = readyDocs.length > 0;

  const {
    messages,
    loadingHistory,
    isStreaming,
    sendMessage,
    stopStreaming,
    clearMessages,
  } = useStreamChat({ onError });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function handleSubmit(e) {
    e.preventDefault();
    if (!input.trim() || isStreaming || !hasReadyDocs) return;
    const question = input;
    setInput('');
    sendMessage({ question, docIds: selectedDocIds });
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  return (
    <div className="flex h-full flex-col bg-slate-50">
      {/* Chat Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
        <div>
          <h1 className="text-sm font-semibold text-slate-900">Document Q&amp;A</h1>
          <p className="text-xs text-slate-500">
            {!hasReadyDocs
              ? 'Upload a PDF to begin asking questions'
              : selectedDocIds.length > 0
                ? `Searching ${selectedDocIds.length} selected ${
                    selectedDocIds.length === 1 ? 'document' : 'documents'
                  }`
                : `Searching all ${readyDocs.length} ready ${
                    readyDocs.length === 1 ? 'document' : 'documents'
                  }`}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={clearMessages}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100"
          >
            Clear chat
          </button>
        )}
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
        {loadingHistory ? (
          <div className="flex h-full items-center justify-center">
            <div className="flex items-center gap-2.5 text-sm text-slate-500">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
              <span>Loading chat history...</span>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.75}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
                />
              </svg>
            </div>
            <h2 className="text-base font-semibold text-slate-800">
              {hasReadyDocs
                ? 'Ask anything about your documents'
                : 'No indexed documents yet'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {hasReadyDocs
                ? 'Answers are strictly grounded in your uploaded PDFs and include page-level citations.'
                : 'Upload a PDF using the sidebar on the left. Once indexed, you can ask questions here.'}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Input Bar */}
      <div className="border-t border-slate-200 bg-white px-4 py-3 lg:px-8">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex max-w-3xl items-end gap-2.5"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!hasReadyDocs || isStreaming}
            placeholder={
              hasReadyDocs
                ? 'Ask a question about your PDFs... (Enter to send, Shift+Enter for new line)'
                : 'Upload a PDF first to ask questions...'
            }
            className="max-h-36 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              className="flex h-[44px] shrink-0 items-center justify-center rounded-xl bg-slate-800 px-4 text-sm font-medium text-white transition hover:bg-slate-900"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!hasReadyDocs || !input.trim()}
              className="flex h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>Send</span>
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5"
                />
              </svg>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
