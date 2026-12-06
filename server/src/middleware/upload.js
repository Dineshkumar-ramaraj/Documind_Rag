import multer from 'multer';
import { AppError } from './errorHandler.js';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfExt = file.originalname?.toLowerCase().endsWith('.pdf');

  if (!isPdfMime || !isPdfExt) {
    return cb(new AppError('Only PDF files are allowed.', 400), false);
  }
  cb(null, true);
}

export const uploadPdf = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});
