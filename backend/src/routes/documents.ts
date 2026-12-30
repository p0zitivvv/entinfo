import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { db, newId, nowIso, safeJsonParse } from '../db.js';
import { requireAdmin } from '../auth.js';
import { processDocumentAsync } from '../services/docProcessor.js';

const router = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${newId()}${ext}`);
  },
});

const ALLOWED_EXTS = new Set(['.pdf', '.docx', '.pptx', '.txt', '.jpg', '.jpeg', '.png', '.webp']);

const upload = multer({
  storage,
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      cb(new Error(`Неподдерживаемый формат файла: ${ext}. Разрешены PDF, DOCX, PPTX, TXT, JPG, PNG.`));
      return;
    }
    cb(null, true);
  },
});

function detectFileType(filename: string): 'pdf' | 'docx' | 'pptx' | 'txt' | 'image' {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.pdf') return 'pdf';
  if (ext === '.docx') return 'docx';
  if (ext === '.pptx') return 'pptx';
  if (ext === '.txt') return 'txt';
  return 'image';
}

router.get('/', (_req, res) => {
  const docs = db
    .prepare(
      `SELECT id, title, filename, file_type, doc_kind, file_size, page_count, status,
              ocr_pages_count, metadata, analysis_report, error_message, created_at, updated_at
       FROM documents
       ORDER BY created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    documents: docs.map((d) => ({
      ...d,
      metadata: safeJsonParse(d.metadata, {}),
      analysis_report: safeJsonParse(d.analysis_report, {}),
    })),
  });
});

router.get('/:id', (req, res) => {
  const doc = db
    .prepare(
      `SELECT id, title, filename, file_type, doc_kind, file_size, page_count, status,
              ocr_pages_count, metadata, analysis_report, error_message, created_at, updated_at
       FROM documents
       WHERE id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Документ не найден' });
    return;
  }

  const pageNum = Number(req.query.page || 1);
  const limit = Math.min(Number(req.query.limit || 20), 50);
  const offset = (Math.max(1, pageNum) - 1) * limit;

  const pages = db
    .prepare(
      `SELECT page_number, char_count, has_images, has_tables, has_formulas, needs_ocr, detected_headings,
              substr(raw_text, 1, 600) as preview
       FROM document_pages
       WHERE document_id = ?
       ORDER BY page_number ASC
       LIMIT ? OFFSET ?`
    )
    .all(req.params.id, limit, offset) as Array<Record<string, unknown>>;

  res.json({
    document: {
      ...doc,
      metadata: safeJsonParse(doc.metadata, {}),
      analysis_report: safeJsonParse(doc.analysis_report, {}),
    },
    pages: pages.map((p) => ({
      ...p,
      detected_headings: safeJsonParse(p.detected_headings, []),
    })),
  });
});

router.post('/upload', requireAdmin, upload.array('files', 10), (req, res) => {
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    res.status(400).json({ error: 'Файлы не выбраны' });
    return;
  }

  const docKind = ['textbook', 'specification', 'supplement'].includes(String(req.body.doc_kind))
    ? String(req.body.doc_kind)
    : 'textbook';
  const customTitle = String(req.body.title || '').trim();

  const results: Array<{ id?: string; filename: string; status: string; duplicate?: boolean }> = [];

  for (const file of files) {
    const buf = fs.readFileSync(file.path);
    const hash = crypto.createHash('sha256').update(buf).digest('hex');

    const existing = db.prepare('SELECT id, title FROM documents WHERE content_hash = ?').get(hash) as
      | { id: string; title: string }
      | undefined;

    if (existing) {
      fs.unlinkSync(file.path);
      results.push({ id: existing.id, filename: file.originalname, status: 'duplicate', duplicate: true });
      continue;
    }

    const id = newId();
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const title = files.length === 1 && customTitle ? customTitle : path.basename(originalName, path.extname(originalName));
    const ts = nowIso();

    db.prepare(
      `INSERT INTO documents (
        id, uploaded_by, title, filename, file_type, doc_kind, file_size, storage_path, content_hash, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'uploaded', ?, ?)`
    ).run(
      id,
      req.user!.id,
      title,
      originalName,
      detectFileType(originalName),
      docKind,
      file.size,
      file.path,
      hash,
      ts,
      ts
    );

    processDocumentAsync(id);
    results.push({ id, filename: originalName, status: 'processing' });
  }

  res.status(201).json({ uploaded: results });
});

router.post('/:id/reprocess', requireAdmin, (req, res) => {
  const docId = String(req.params.id);
  const doc = db.prepare('SELECT id FROM documents WHERE id = ?').get(docId);
  if (!doc) {
    res.status(404).json({ error: 'Документ не найден' });
    return;
  }
  processDocumentAsync(docId);
  res.json({ ok: true, status: 'processing' });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const doc = db.prepare('SELECT id, storage_path FROM documents WHERE id = ?').get(String(req.params.id)) as
    | { id: string; storage_path: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Документ не найден' });
    return;
  }

  // Only delete files inside uploadsDir (never delete workspace root source PDFs!)
  if (doc.storage_path.startsWith(config.uploadsDir) && fs.existsSync(doc.storage_path)) {
    fs.unlinkSync(doc.storage_path);
  }

  db.prepare('DELETE FROM documents WHERE id = ?').run(doc.id);
  res.json({ ok: true });
});

export default router;
