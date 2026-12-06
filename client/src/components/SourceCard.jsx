export default function SourceCard({ source, index }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-left transition hover:border-indigo-200 hover:bg-indigo-50/30">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded bg-indigo-100 px-1.5 text-[11px] font-semibold text-indigo-700">
            [{index + 1}]
          </span>
          <span
            className="truncate text-xs font-semibold text-slate-800"
            title={source.file}
          >
            {source.file}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
          <span className="rounded bg-white px-1.5 py-0.5 font-medium text-slate-600 ring-1 ring-slate-200">
            Page {source.page}
          </span>
          {typeof source.score === 'number' && (
            <span title="Similarity score" className="text-slate-400">
              {Math.round(source.score * 100)}%
            </span>
          )}
        </div>
      </div>

      {source.snippet && (
        <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
          &ldquo;{source.snippet}&rdquo;
        </p>
      )}
    </div>
  );
}
