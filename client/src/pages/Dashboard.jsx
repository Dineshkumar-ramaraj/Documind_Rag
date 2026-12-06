import { useCallback, useEffect, useState } from 'react';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import UploadBox from '../components/UploadBox';
import DocumentList from '../components/DocumentList';
import ChatWindow from '../components/ChatWindow';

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

  const handleError = useCallback((msg) => showToast(msg, 'error'), [showToast]);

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
              onError={handleError}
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

        {/* Right Panel — Streaming Chat Window */}
        <main className="flex min-w-0 flex-1 flex-col">
          <ChatWindow
            documents={documents}
            selectedDocIds={selectedDocIds}
            onError={handleError}
          />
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
