const STATUS_STYLES = {
  ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  processing: 'bg-amber-50 text-amber-700 border-amber-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
};

export default function DocumentList({
  documents,
  loading,
  selectedDocIds,
  onToggleSelect,
  onSelectAllReady,
  onClearSelection,
  onDelete,
  deletingId,
}) {
  const readyDocs = documents.filter((d) => d.status === 'ready');

  if (loading) {
    return (
      <div className="space-y-2.5 py-2">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-100"
          />
        ))}
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center">
        <p className="text-sm font-medium text-slate-700">No documents yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Upload a PDF above to start asking questions.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          {selectedDocIds.length > 0
            ? `${selectedDocIds.length} selected for Q&A`
            : `Searching all ready docs (${readyDocs.length})`}
        </span>
        {readyDocs.length > 0 && (
          <div className="flex gap-2">
            {selectedDocIds.length < readyDocs.length && (
              <button
                type="button"
                onClick={onSelectAllReady}
                className="font-medium text-indigo-600 hover:text-indigo-500"
              >
                Select all
              </button>
            )}
            {selectedDocIds.length > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="font-medium text-slate-600 hover:text-slate-800"
              >
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      <ul className="space-y-2">
        {documents.map((doc) => {
          const isReady = doc.status === 'ready';
          const isSelected = selectedDocIds.includes(doc._id);
          const isDeleting = deletingId === doc._id;

          return (
            <li
              key={doc._id}
              className={`group flex items-start gap-2.5 rounded-xl border p-3 transition ${
                isSelected
                  ? 'border-indigo-300 bg-indigo-50/40'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <input
                type="checkbox"
                checked={isSelected}
                disabled={!isReady || isDeleting}
                onChange={() => onToggleSelect(doc._id)}
                title={
                  isReady
                    ? 'Include this document in chat scope'
                    : 'Only ready documents can be selected'
                }
                className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
              />

              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm font-medium text-slate-800"
                  title={doc.fileName}
                >
                  {doc.fileName}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                      STATUS_STYLES[doc.status] || STATUS_STYLES.processing
                    }`}
                  >
                    {doc.status}
                  </span>
                  {isReady && (
                    <span>
                      {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {doc.chunkCount} chunks
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={isDeleting}
                onClick={() => onDelete(doc._id)}
                title="Delete document"
                aria-label={`Delete ${doc.fileName}`}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
                ) : (
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={1.75}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                    />
                  </svg>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
