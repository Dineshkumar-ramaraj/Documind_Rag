import mongoose from 'mongoose';
import Chunk from '../models/Chunk.js';
import Document from '../models/Document.js';
import { getLLMConfig } from '../config/llm.js';
import { AppError } from '../middleware/errorHandler.js';

const VECTOR_INDEX_NAME = 'chunk_vector_index';
const DEFAULT_TOP_K = 5;
const DEFAULT_NUM_CANDIDATES = 100;
const DEFAULT_MIN_SCORE = 0.5;
const LOCAL_SEARCH_UNSUPPORTED_CODES = new Set([59, 31082, 40324]);

let loggedFallbackWarning = false;
let loggedPendingIndexWarning = false;
let vectorIndexReady = false;
let searchIndexSupported = true;
let indexCreateAttempted = false;

function isSearchUnsupportedError(err) {
  return (
    LOCAL_SEARCH_UNSUPPORTED_CODES.has(err?.code) ||
    err?.codeName === 'SearchNotEnabled' ||
    err?.codeName === 'CommandNotFound'
  );
}

async function ensureVectorIndexReady() {
  if (vectorIndexReady) return true;
  if (!searchIndexSupported) return false;

  try {
    const indexes = await Chunk.collection
      .listSearchIndexes(VECTOR_INDEX_NAME)
      .toArray();

    if (indexes.length === 0) {
      if (!indexCreateAttempted) {
        indexCreateAttempted = true;
        const { embeddingDimensions } = getLLMConfig();
        await Chunk.collection
          .createSearchIndex({
            name: VECTOR_INDEX_NAME,
            type: 'vectorSearch',
            definition: {
              fields: [
                {
                  type: 'vector',
                  path: 'embedding',
                  numDimensions: embeddingDimensions,
                  similarity: 'cosine',
                },
                { type: 'filter', path: 'owner' },
                { type: 'filter', path: 'docId' },
              ],
            },
          })
          .catch((err) => {
            console.warn(
              `[Retriever] Could not auto-create vector search index "${VECTOR_INDEX_NAME}": ${err.message}`
            );
          });
      }

      if (!loggedPendingIndexWarning) {
        loggedPendingIndexWarning = true;
        console.warn(
          `[Retriever] Vector search index "${VECTOR_INDEX_NAME}" is not ready yet; using local cosine similarity fallback.`
        );
      }
      return false;
    }

    const indexInfo = indexes[0];
    if (indexInfo?.queryable) {
      vectorIndexReady = true;
      return true;
    }

    if (!loggedPendingIndexWarning) {
      loggedPendingIndexWarning = true;
      console.warn(
        `[Retriever] Vector search index "${VECTOR_INDEX_NAME}" status is "${indexInfo?.status || 'PENDING'}" (not queryable yet); using local cosine similarity fallback.`
      );
    }
    return false;
  } catch (err) {
    if (isSearchUnsupportedError(err)) {
      searchIndexSupported = false;
      return false;
    }
    console.warn(
      `[Retriever] Failed to inspect vector search index "${VECTOR_INDEX_NAME}": ${err.message}`
    );
    return false;
  }
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom ? dot / denom : 0;
}

async function localCosineFallback({ filter, queryVector, topK, minScore }) {
  if (!loggedFallbackWarning) {
    loggedFallbackWarning = true;
    console.warn(
      '[Retriever] Atlas $vectorSearch is unavailable on this MongoDB instance; using local cosine similarity fallback.'
    );
  }

  const candidates = await Chunk.find(filter)
    .populate({ path: 'docId', select: 'fileName' })
    .lean();

  return candidates
    .filter((c) => c.docId && c.docId.fileName)
    .map((c) => ({
      _id: c._id,
      docId: c.docId._id,
      text: c.text,
      page: c.page,
      chunkIndex: c.chunkIndex,
      score: cosineSimilarity(queryVector, c.embedding),
      fileName: c.docId.fileName,
    }))
    .filter((item) => item.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Retrieve top-k semantically similar chunks for a user using MongoDB Atlas $vectorSearch,
 * falling back to in-process cosine similarity when Atlas search is unavailable or the
 * vector search index has not finished building yet.
 */
export async function retrieveChunks({
  queryVector,
  ownerId,
  docIds = [],
  topK = DEFAULT_TOP_K,
  minScore = Number(process.env.MIN_SIMILARITY_SCORE ?? DEFAULT_MIN_SCORE),
}) {
  if (!Array.isArray(queryVector) || queryVector.length === 0) {
    throw new AppError('Query embedding vector is required for retrieval.', 400);
  }

  const filter = {
    owner: new mongoose.Types.ObjectId(ownerId),
  };

  if (Array.isArray(docIds) && docIds.length > 0) {
    const validIds = [];
    for (const id of docIds) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError(`Invalid document ID in filter: ${id}`, 400);
      }
      validIds.push(new mongoose.Types.ObjectId(id));
    }
    filter.docId = { $in: validIds };
  }

  const indexReady = await ensureVectorIndexReady();
  if (!indexReady) {
    return localCosineFallback({ filter, queryVector, topK, minScore });
  }

  const pipeline = [
    {
      $vectorSearch: {
        index: VECTOR_INDEX_NAME,
        path: 'embedding',
        queryVector,
        numCandidates: DEFAULT_NUM_CANDIDATES,
        limit: topK,
        filter,
      },
    },
    {
      $addFields: {
        score: { $meta: 'vectorSearchScore' },
      },
    },
    {
      $match: {
        score: { $gte: minScore },
      },
    },
    {
      $lookup: {
        from: Document.collection.name,
        localField: 'docId',
        foreignField: '_id',
        as: 'document',
      },
    },
    {
      $unwind: '$document',
    },
    {
      $project: {
        _id: 1,
        docId: 1,
        text: 1,
        page: 1,
        chunkIndex: 1,
        score: 1,
        fileName: '$document.fileName',
      },
    },
  ];

  try {
    return await Chunk.aggregate(pipeline);
  } catch (err) {
    if (isSearchUnsupportedError(err)) {
      vectorIndexReady = false;
      searchIndexSupported = false;
      return localCosineFallback({ filter, queryVector, topK, minScore });
    }
    throw err;
  }
}
