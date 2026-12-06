import SourceCard from './SourceCard';

export default function MessageBubble({ message }) {
  const isUser = message.role === 'user';
  const hasSources = !isUser && Array.isArray(message.sources) && message.sources.length > 0;

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white shadow-sm sm:max-w-[75%]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="w-full max-w-[92%] space-y-2.5 sm:max-w-[85%]">
        <div
          className={`rounded-2xl rounded-bl-sm border px-4 py-3 text-sm leading-relaxed shadow-sm ${
            message.error
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          {message.content ? (
            <p className="whitespace-pre-wrap break-words">
              {message.content}
              {message.streaming && (
                <span className="ml-1 inline-block h-4 w-1.5 animate-pulse bg-indigo-500 align-middle" />
              )}
            </p>
          ) : (
            <div className="flex items-center gap-2 text-slate-400">
              <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400" />
              <span
                className="h-2 w-2 animate-bounce rounded-full bg-indigo-400"
                style={{ animationDelay: '0.15s' }}
              />
              <span
                className="h-2 w-2 animate-bounce rounded-full bg-indigo-400"
                style={{ animationDelay: '0.3s' }}
              />
              <span className="ml-1 text-xs">Searching documents...</span>
            </div>
          )}
        </div>

        {hasSources && (
          <div className="space-y-1.5 pl-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Sources ({message.sources.length})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {message.sources.map((source, idx) => (
                <SourceCard
                  key={`${source.file}-${source.page}-${idx}`}
                  source={source}
                  index={idx}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
