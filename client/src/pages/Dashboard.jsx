import { useCallback, useEffect, useState } from 'react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import UploadBox from '../components/UploadBox';
import DocumentList from '../components/DocumentList';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [deletingId, setDeletingId] = useState(null);
  const [toast, setToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const showToast = useCallback((message, type = 'error') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const { data } = await apiClient.get('/documents');
      setDocuments(data.documents || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load documents.'));
    } finally {
      setLoadingDocs(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  function handleUploaded(newDoc) {
    setDocuments((prev) => [newDoc, ...prev]);
    showToast(`"${newDoc.fileName}" indexed and ready!`, 'success');
  }

  function handleToggleSelect(docId) {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  }

  function handleSelectAllReady() {
    setSelectedDocIds(documents.filter((d) => d.status === 'ready').map((d) => d._id));
  }

  function handleClearSelection() {
    setSelectedDocIds([]);
  }

  async function handleDelete(docId) {
    setDeletingId(docId);
    try {
      await apiClient.delete(`/documents/${docId}`);
      setDocuments((prev) => prev.filter((d) => d._id !== docId));
      setSelectedDocIds((prev) => prev.filter((id) => id !== docId));
      showToast('Document deleted.', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to delete document.'));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex h-screen flex-col bg-slate-50">
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Toggle documents sidebar"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.75}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
              />
            </svg>
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
              D
            </div>
            <span className="text-base font-semibold text-slate-900">DocuMind</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-sm text-slate-600 sm:inline">
            {user?.name || user?.email}
          </span>
          <button
            type="button"
            onClick={logout}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="relative flex min-h-0 flex-1">
        {/* Mobile Backdrop */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-20 bg-slate-900/30 lg:hidden"
          />
        )}

        {/* Left Sidebar */}
        <aside
          className={`fixed inset-y-14 left-0 z-30 flex w-80 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:inset-auto lg:translate-x-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="border-b border-slate-200 p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Upload Document
            </h2>
            <UploadBox
              onUploaded={handleUploaded}
              onError={(msg) => showToast(msg, 'error')}
            />
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Your Documents ({documents.length})
              </h2>
              <button
                type="button"
                onClick={fetchDocuments}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
              >
                Refresh
              </button>
            </div>
            <DocumentList
              documents={documents}
              loading={loadingDocs}
              selectedDocIds={selectedDocIds}
              onToggleSelect={handleToggleSelect}
              onSelectAllReady={handleSelectAllReady}
              onClearSelection={handleClearSelection}
              onDelete={handleDelete}
              deletingId={deletingId}
            />
          </div>
        </aside>

        {/* Right Panel — Chat area (completed in Phase 5) */}
        <main className="flex min-w-0 flex-1 flex-col bg-slate-50 p-6">
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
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
            <h3 className="text-base font-semibold text-slate-800">
              Chat Window Ready for Phase 5
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {selectedDocIds.length > 0
                ? `${selectedDocIds.length} document(s) currently selected for Q&A.`
                : 'Upload and select PDFs in the sidebar. Streaming Q&A with source citations will be connected in Phase 5.'}
            </p>
          </div>
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            role="status"
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-2 text-xs opacity-70 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
