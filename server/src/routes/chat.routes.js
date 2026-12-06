import { Router } from 'express';
import {
  askQuestion,
  clearChatHistory,
  getChatHistory,
} from '../controllers/chat.controller.js';
import { authenticate } from '../middleware/auth.js';
import { askLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(authenticate);

router.get('/history', getChatHistory);
router.delete('/history', clearChatHistory);
router.post('/ask', askLimiter, askQuestion);

export default router;
