import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import Document from '../src/models/Document.js';
import User from '../src/models/User.js';
import { generateRagAnswer } from '../src/services/rag.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUESTIONS_PATH = path.join(__dirname, 'questions.json');
const TOP_K = Number(process.env.EVAL_TOP_K || 5);

function containsAllKeywords(text, keywords) {
  if (!Array.isArray(keywords) || keywords.length === 0) {
    return false;
  }
  const normalized = (text || '').toLowerCase();
  return keywords.every((kw) => normalized.includes(String(kw).toLowerCase()));
}

function truncate(str, maxLen = 42) {
  if (!str) return '';
  return str.length <= maxLen ? str : `${str.slice(0, maxLen - 3)}...`;
}

async function resolveOwnerId() {
  const email = process.env.EVAL_USER_EMAIL?.trim().toLowerCase();
  if (!email) return null;

  const user = await User.findOne({ email }).lean();
  if (!user) {
    throw new Error(`EVAL_USER_EMAIL user not found: ${email}`);
  }
  return user._id;
}

async function runEval() {
  if (!process.env.MONGO_URI || !process.env.LLM_API_KEY) {
    throw new Error('MONGO_URI and LLM_API_KEY must be set in server/.env before running eval.');
  }

  const raw = await fs.readFile(QUESTIONS_PATH, 'utf8');
  const questions = JSON.parse(raw);
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('questions.json must contain a non-empty array of evaluation items.');
  }

  await connectDB();

  try {
    const ownerFilterId = await resolveOwnerId();
    const rows = [];
    let evaluatedCount = 0;
    let retrievalHits = 0;
    let answerHits = 0;

    for (let i = 0; i < questions.length; i += 1) {
      const item = questions[i];
      const query = {
        fileName: item.docFileName,
        status: 'ready',
        ...(ownerFilterId ? { owner: ownerFilterId } : {}),
      };

      const doc = await Document.findOne(query).sort({ createdAt: -1 }).lean();
      if (!doc) {
        rows.push({
          '#': i + 1,
          Document: truncate(item.docFileName, 22),
          Question: truncate(item.question, 38),
          [`Hit@${TOP_K}`]: 'SKIP',
          'Answer Match': 'SKIP',
          'Top Score': '-',
          Note: 'Ready document not found',
        });
        continue;
      }

      const { answer, chunks } = await generateRagAnswer({
        question: item.question,
        ownerId: doc.owner,
        docIds: [doc._id],
        topK: TOP_K,
      });

      const combinedContext = chunks.map((c) => c.text).join('\n');
      const isHit = containsAllKeywords(combinedContext, item.expectedAnswerContains);
      const isAnswerMatch = containsAllKeywords(answer, item.expectedAnswerContains);
      const topScore = chunks.length > 0 ? chunks[0].score.toFixed(3) : '0.000';

      evaluatedCount += 1;
      if (isHit) retrievalHits += 1;
      if (isAnswerMatch) answerHits += 1;

      rows.push({
        '#': i + 1,
        Document: truncate(item.docFileName, 22),
        Question: truncate(item.question, 38),
        [`Hit@${TOP_K}`]: isHit ? 'PASS' : 'FAIL',
        'Answer Match': isAnswerMatch ? 'PASS' : 'FAIL',
        'Top Score': topScore,
        Note: `${chunks.length} chunks`,
      });
    }

    console.log('\n=== DocuMind RAG Evaluation Summary ===\n');
    console.table(rows);

    const hitRate =
      evaluatedCount > 0 ? ((retrievalHits / evaluatedCount) * 100).toFixed(1) : '0.0';
    const accuracy =
      evaluatedCount > 0 ? ((answerHits / evaluatedCount) * 100).toFixed(1) : '0.0';

    console.log(`Evaluated Questions : ${evaluatedCount} / ${questions.length}`);
    console.log(`Retrieval Hit@${TOP_K}    : ${retrievalHits}/${evaluatedCount} (${hitRate}%)`);
    console.log(`Answer Accuracy     : ${answerHits}/${evaluatedCount} (${accuracy}%)\n`);

    if (evaluatedCount === 0) {
      console.log(
        'Tip: Upload the PDF(s) referenced in eval/questions.json (or update docFileName to match your uploaded documents) and re-run "npm run eval".'
      );
    }
  } finally {
    await mongoose.disconnect();
  }
}

runEval().catch((err) => {
  console.error('Evaluation failed:', err.message);
  process.exit(1);
});
