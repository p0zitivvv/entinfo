import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { config } from '../config.js';
import { db, newId, nowIso } from '../db.js';

interface ExtractedPage {
  page_number: number;
  raw_text: string;
  char_count: number;
  has_images: boolean;
  has_tables: boolean;
  has_formulas: boolean;
  needs_ocr: boolean;
  detected_headings: string[];
  terms: { term: string; definition: string; page: number }[];
  chunks: string[];
}

interface ProcessorOutput {
  file_type: string;
  metadata: Record<string, unknown>;
  analysis_report: Record<string, unknown> & {
    page_count: number;
    ocr_pages_count: number;
    sample_terms?: { term: string; definition: string; page: number }[];
  };
  pages: ExtractedPage[];
}

export function processDocumentAsync(documentId: string): void {
  setImmediate(() => {
    void runDocumentProcessing(documentId);
  });
}

export async function runDocumentProcessing(documentId: string): Promise<{ ok: boolean; error?: string }> {
  const doc = db
    .prepare('SELECT id, title, storage_path, file_type, filename FROM documents WHERE id = ?')
    .get(documentId) as
    | { id: string; title: string; storage_path: string; file_type: string; filename: string }
    | undefined;

  if (!doc) {
    return { ok: false, error: 'Документ не найден' };
  }

  const jobId = newId();
  db.prepare(
    `INSERT INTO ai_jobs (id, job_type, status, target_type, target_id, provider, created_at)
     VALUES (?, 'document_parse', 'running', 'document', ?, 'pymupdf-local', ?)`
  ).run(jobId, documentId, nowIso());

  db.prepare(`UPDATE documents SET status = 'processing', error_message = NULL, updated_at = ? WHERE id = ?`).run(
    nowIso(),
    documentId
  );

  const tempOut = path.join(os.tmpdir(), `infoent-doc-${documentId}.json`);
  const scriptPath = path.join(config.rootDir, 'backend', 'scripts', 'process_document.py');

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        config.pythonBin,
        [scriptPath, doc.storage_path, '--type', doc.file_type, '--output', tempOut],
        { cwd: config.rootDir }
      );
      let stderr = '';
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk);
      });
      child.on('error', (err) => reject(err));
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(stderr.trim() || `Python exited with code ${code}`));
      });
    });

    const raw = fs.readFileSync(tempOut, 'utf-8');
    const parsed = JSON.parse(raw) as ProcessorOutput;

    // Replace previous extracted pages/chunks for idempotent reprocessing
    db.prepare('DELETE FROM document_pages WHERE document_id = ?').run(documentId);
    db.prepare('DELETE FROM document_chunks WHERE document_id = ?').run(documentId);

    const insertPage = db.prepare(`
      INSERT INTO document_pages (
        id, document_id, page_number, raw_text, char_count,
        has_images, has_tables, has_formulas, needs_ocr, detected_headings, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertChunk = db.prepare(`
      INSERT INTO document_chunks (
        id, document_id, page_number, chunk_index, heading, content, token_estimate, metadata, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertTerm = db.prepare(`
      INSERT INTO glossary_terms (id, topic_id, term_ru, definition_ru, source_ref, created_at)
      VALUES (?, NULL, ?, ?, ?, ?)
    `);

    const ts = nowIso();
    let globalChunkIdx = 0;

    for (const p of parsed.pages) {
      insertPage.run(
        newId(),
        documentId,
        p.page_number,
        p.raw_text,
        p.char_count,
        p.has_images ? 1 : 0,
        p.has_tables ? 1 : 0,
        p.has_formulas ? 1 : 0,
        p.needs_ocr ? 1 : 0,
        JSON.stringify(p.detected_headings || []),
        ts
      );

      const mainHeading = p.detected_headings?.[0] || null;
      for (const chunkText of p.chunks || []) {
        insertChunk.run(
          newId(),
          documentId,
          p.page_number,
          globalChunkIdx++,
          mainHeading,
          chunkText,
          Math.ceil(chunkText.length / 4),
          JSON.stringify({ has_formulas: p.has_formulas, has_tables: p.has_tables }),
          ts
        );
      }

      for (const term of p.terms || []) {
        const exists = db
          .prepare('SELECT id FROM glossary_terms WHERE lower(term_ru) = lower(?)')
          .get(term.term);
        if (!exists) {
          insertTerm.run(newId(), term.term, term.definition, `${doc.title}, стр. ${p.page_number}`, ts);
        }
      }
    }

    const hasOcrWarnings = (parsed.analysis_report.ocr_pages_count || 0) > 0;
    const finalStatus = hasOcrWarnings ? 'needs_review' : 'completed';

    db.prepare(
      `UPDATE documents
       SET status = ?, page_count = ?, ocr_pages_count = ?, metadata = ?, analysis_report = ?, error_message = NULL, updated_at = ?
       WHERE id = ?`
    ).run(
      finalStatus,
      parsed.analysis_report.page_count || parsed.pages.length,
      parsed.analysis_report.ocr_pages_count || 0,
      JSON.stringify(parsed.metadata || {}),
      JSON.stringify(parsed.analysis_report || {}),
      nowIso(),
      documentId
    );

    db.prepare(
      `UPDATE ai_jobs SET status = 'completed', result = ?, completed_at = ? WHERE id = ?`
    ).run(
      JSON.stringify({
        pages: parsed.analysis_report.page_count,
        chunks: globalChunkIdx,
        ocr_pages: parsed.analysis_report.ocr_pages_count,
      }),
      nowIso(),
      jobId
    );

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    db.prepare(`UPDATE documents SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?`).run(
      message,
      nowIso(),
      documentId
    );
    db.prepare(
      `UPDATE ai_jobs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`
    ).run(message, nowIso(), jobId);
    return { ok: false, error: message };
  } finally {
    if (fs.existsSync(tempOut)) {
      fs.unlinkSync(tempOut);
    }
  }
}
