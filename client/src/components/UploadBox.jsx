import { useRef, useState } from 'react';
import apiClient, { getApiErrorMessage } from '../api/client';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export default function UploadBox({ onUploaded, onError }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');

  function validateFile(file) {
    if (!file) return 'No file selected.';
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return 'Only PDF files are supported.';
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return 'File exceeds the 10 MB limit.';
    }
    return null;
  }

  async function handleFile(file) {
    const validationError = validateFile(file);
    if (validationError) {
      onError?.(validationError);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    setSelectedFileName(file.name);

    try {
      const { data } = await apiClient.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onUploaded?.(data.document);
    } catch (err) {
      onError?.(getApiErrorMessage(err, 'Failed to upload PDF.'));
    } finally {
      setUploading(false);
      setSelectedFileName('');
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />

      <div
        role="button"
        tabIndex={0}
        onClick={() => !uploading && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !uploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
          dragging
            ? 'border-indigo-500 bg-indigo-50/70'
            : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-slate-50'
        } ${uploading ? 'cursor-wait opacity-80' : ''}`}
      >
        {uploading ? (
          <>
            <div className="mb-2 h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            <p className="text-sm font-medium text-slate-800">
              Indexing <span className="truncate">{selectedFileName}</span>...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Extracting text & generating embeddings
            </p>
          </>
        ) : (
          <>
            <svg
              className="mb-2 h-8 w-8 text-indigo-500"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z"
              />
            </svg>
            <p className="text-sm font-medium text-slate-700">
              Drop a PDF here or <span className="text-indigo-600">browse</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">PDF only, up to 10 MB</p>
          </>
        )}
      </div>
    </div>
  );
}
