import { Router } from 'express';
import {
  deleteDocument,
  listDocuments,
  uploadDocument,
} from '../controllers/document.controller.js';
import { authenticate } from '../middleware/auth.js';
import { uploadPdf } from '../middleware/upload.js';
import { uploadLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(authenticate);

router.post('/upload', uploadLimiter, uploadPdf.single('file'), uploadDocument);
router.get('/', listDocuments);
router.delete('/:id', deleteDocument);

export default router;
