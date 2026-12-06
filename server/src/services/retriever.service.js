import mongoose from 'mongoose';
import Chunk from '../models/Chunk.js';
import Document from '../models/Document.js';
import { AppError } from '../middleware/errorHandler.js';

const VECTOR_INDEX_NAME = 'chunk_vector_index';
const DEFAULT_TOP_K = 5;
const DEFAULT_NUM_CANDIDATES = 100;
const DEFAULT_MIN_SCORE = 0.5;

/**
 * Retrieve top-k semantically similar chunks for a user using MongoDB Atlas $vectorSearch.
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

  const results = await Chunk.aggregate(pipeline);
  return results;
}
