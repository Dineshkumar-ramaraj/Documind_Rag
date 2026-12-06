import mongoose from 'mongoose';
import ChatMessage from '../models/ChatMessage.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { streamRagAnswer } from '../services/rag.service.js';

const MAX_QUESTION_LENGTH = 2000;
const HISTORY_LIMIT = 100;

function sendSseEvent(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export const getChatHistory = asyncHandler(async (req, res) => {
  const messages = await ChatMessage.find({ owner: req.user._id })
    .sort({ createdAt: 1 })
    .limit(HISTORY_LIMIT)
    .lean();

  res.status(200).json({ messages });
});

export const clearChatHistory = asyncHandler(async (req, res) => {
  await ChatMessage.deleteMany({ owner: req.user._id });
  res.status(200).json({ message: 'Chat history cleared.' });
});

export const askQuestion = asyncHandler(async (req, res) => {
  const { question, docIds } = req.body || {};

  if (!question || typeof question !== 'string' || !question.trim()) {
    throw new AppError('Question is required.', 400);
  }

  const trimmedQuestion = question.trim();
  if (trimmedQuestion.length > MAX_QUESTION_LENGTH) {
    throw new AppError(
      `Question cannot exceed ${MAX_QUESTION_LENGTH} characters.`,
      400
    );
  }

  if (docIds !== undefined) {
    if (!Array.isArray(docIds)) {
      throw new AppError('docIds must be an array of document IDs.', 400);
    }
    for (const id of docIds) {
      if (typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(`Invalid document ID: ${id}`, 400);
      }
    }
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  try {
    const result = await streamRagAnswer({
      question: trimmedQuestion,
      ownerId: req.user._id,
      docIds: docIds || [],
      onSources: (sources) => {
        if (!clientClosed) {
          sendSseEvent(res, 'sources', sources);
        }
      },
      onToken: (token) => {
        if (!clientClosed) {
          sendSseEvent(res, 'token', { token });
        }
      },
    });

    const userTimestamp = new Date();
    const assistantTimestamp = new Date(userTimestamp.getTime() + 1);
    await ChatMessage.insertMany([
      {
        owner: req.user._id,
        role: 'user',
        content: trimmedQuestion,
        sources: [],
        createdAt: userTimestamp,
      },
      {
        owner: req.user._id,
        role: 'assistant',
        content: result.answer,
        sources: result.sources,
        createdAt: assistantTimestamp,
      },
    ]);

    if (!clientClosed) {
      sendSseEvent(res, 'done', { done: true });
      res.end();
    }
  } catch (err) {
    console.error(`[Chat Stream Error] ${err.message}`);
    if (!clientClosed) {
      sendSseEvent(res, 'error', {
        error: err.isOperational ? err.message : 'Failed to generate answer.',
      });
      res.end();
    }
  }
});
