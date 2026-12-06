import Document from '../models/Document.js';
import Chunk from '../models/Chunk.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { parsePdfByPage } from '../services/parser.service.js';
import { chunkPages } from '../services/chunker.service.js';
import { embedTexts } from '../services/embedding.service.js';

export const uploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Please attach a PDF file under the "file" field.', 400);
  }

  const doc = await Document.create({
    owner: req.user._id,
    fileName: req.file.originalname,
    status: 'processing',
  });

  try {
    const { pages, pageCount } = await parsePdfByPage(req.file.buffer);
    const chunks = chunkPages(pages);

    if (chunks.length === 0) {
      throw new AppError(
        'This PDF appears to be scanned or contains no extractable text. Please upload a text-based PDF.',
        400
      );
    }

    const embeddings = await embedTexts(chunks.map((c) => c.text));
    if (embeddings.length !== chunks.length) {
      throw new AppError('Failed to generate embeddings for all document chunks.', 500);
    }

    const chunkDocs = chunks.map((chunk, index) => ({
      docId: doc._id,
      owner: req.user._id,
      text: chunk.text,
      page: chunk.page,
      chunkIndex: chunk.chunkIndex,
      embedding: embeddings[index],
    }));

    await Chunk.insertMany(chunkDocs);

    doc.pageCount = pageCount;
    doc.chunkCount = chunkDocs.length;
    doc.status = 'ready';
    await doc.save();

    res.status(201).json({ document: doc });
  } catch (err) {
    await Chunk.deleteMany({ docId: doc._id }).catch(() => {});
    doc.status = 'failed';
    await doc.save().catch(() => {});
    throw err;
  }
});

export const listDocuments = asyncHandler(async (req, res) => {
  const documents = await Document.find({ owner: req.user._id })
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({ documents });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  const doc = await Document.findOne({ _id: req.params.id, owner: req.user._id });
  if (!doc) {
    throw new AppError('Document not found.', 404);
  }

  await Chunk.deleteMany({ docId: doc._id, owner: req.user._id });
  await doc.deleteOne();

  res.status(200).json({
    message: 'Document and associated chunks deleted.',
    id: req.params.id,
  });
});
