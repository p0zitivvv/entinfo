import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { DocumentItem, User } from '../types';

interface DocumentsPageProps {
  user: User | null;
}

export const DocumentsPage: React.FC<DocumentsPageProps> = ({ user }) => {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [docKind, setDocKind] = useState<'textbook' | 'specification' | 'supplement'>('textbook');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadDocs = async () => {
    try {
      const res = await apiRequest<{ documents: DocumentItem[] }>('/documents');
      setDocs(res.documents);
      if (selectedDoc) {
        const updated = res.documents.find((d) => d.id === selectedDoc.id);
        if (updated) setSelectedDoc(updated);
      } else if (res.documents.length > 0) {
        setSelectedDoc(res.documents[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки списка документов');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocs();
    const timer = setInterval(() => {
      void loadDocs();
    }, 6000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError('');
    setMessage('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('doc_kind', docKind);
      for (const f of Array.from(files)) {
        fd.append('files', f);
      }
      const res = await apiRequest<{ uploaded: Array<{ filename: string; status: string; duplicate?: boolean }> }>(
        '/documents/upload',
        { method: 'POST', body: fd }
      );
      const dupCount = res.uploaded.filter((u) => u.duplicate).length;
      const newCount = res.uploaded.length - dupCount;
      setMessage(
        `Загружено файлов: ${newCount}${dupCount > 0 ? ` (пропущено дубликатов: ${dupCount})` : ''}. Обработка запущена в фоне.`
      );
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const reprocess = async (id: string) => {
    setError('');
    await apiRequest(`/documents/${id}/reprocess`, { method: 'POST' });
    setMessage('Повторная обработка запущена.');
    await loadDocs();
  };

  const remove = async (id: string) => {
    if (!confirm('Удалить документ и все извлечённые фрагменты?')) return;
    await apiRequest(`/documents/${id}`, { method: 'DELETE' });
    setSelectedDoc(null);
    await loadDocs();
  };

  const formatBytes = (b: number) => `${(b / (1024 * 1024)).toFixed(1)} МБ`;

  const statusBadge = (status: DocumentItem['status']) => {
    const map: Record<string, { label: string; cls: string }> = {
      completed: { label: 'Обработан', cls: 'bg-success-soft text-success' },
      needs_review: { label: 'Нужен OCR/просмотр', cls: 'bg-warning-soft text-warning' },
      processing: { label: 'Обрабатывается...', cls: 'bg-primary-soft text-primary' },
      uploaded: { label: 'В очереди', cls: 'bg-surface-2 text-muted' },
      failed: { label: 'Ошибка', cls: 'bg-danger-soft text-danger' },
    };
    const item = map[status] || map.uploaded;
    return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${item.cls}`}>{item.label}</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-ink">Учебники и анализ документов</h1>
          <p className="text-sm text-muted">
            Поддержка PDF, DOCX, PPTX, TXT и изображений (JPG/PNG). Автоматическое извлечение текста, формул, таблиц и сопоставление со спецификацией ЕНТ.
          </p>
        </div>
      </div>

      {user?.role === 'admin' && (
        <div className="card p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={docKind}
              onChange={(e) => setDocKind(e.target.value as typeof docKind)}
              className="input-field w-auto text-xs"
            >
              <option value="textbook">Учебник / пособие</option>
              <option value="specification">Спецификация ЕНТ</option>
              <option value="supplement">Дополнительный источник</option>
            </select>

            <label className="btn-primary cursor-pointer text-xs">
              <Upload className="h-4 w-4" />
              {uploading ? 'Загрузка...' : 'Загрузить файлы (пакетно)'}
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.txt,.jpg,.jpeg,.png,.webp"
                onChange={handleUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
          </div>
          {message && <div className="text-xs text-success">{message}</div>}
          {error && <div className="text-xs text-danger">{error}</div>}
        </div>
      )}

      {loading && <div className="text-sm text-muted">Загрузка списка документов...</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="space-y-2.5 lg:col-span-1">
          {docs.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => setSelectedDoc(doc)}
              className={`w-full card p-4 text-left space-y-2 transition-colors ${
                selectedDoc?.id === doc.id ? 'border-primary ring-1 ring-primary/20' : 'hover:border-primary/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-sm font-semibold text-ink truncate">{doc.title}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                <span>
                  {doc.file_type.toUpperCase()} • {formatBytes(doc.file_size)} • {doc.page_count} стр.
                </span>
                {statusBadge(doc.status)}
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2">
          {selectedDoc ? (
            <div className="card p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-ink">{selectedDoc.title}</h2>
                  <div className="text-xs text-muted">
                    Файл: {selectedDoc.filename} • Страниц: {selectedDoc.page_count} • Фрагментов:{' '}
                    {selectedDoc.analysis_report?.total_chunks || 0}
                  </div>
                </div>
                {user?.role === 'admin' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void reprocess(selectedDoc.id)}
                      className="btn-secondary py-1.5 px-2.5 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Повторить
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(selectedDoc.id)}
                      className="btn-secondary py-1.5 px-2.5 text-xs text-danger hover:bg-danger-soft"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {selectedDoc.error_message && (
                <div className="rounded-lg bg-danger-soft p-3 text-xs text-danger">
                  {selectedDoc.error_message}
                </div>
              )}

              {/* Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg bg-surface-2 p-3">
                  <div className="text-[11px] text-muted">Символов текста</div>
                  <div className="text-base font-bold text-ink">
                    {((selectedDoc.analysis_report?.total_chars || 0) / 1000).toFixed(0)} тыс.
                  </div>
                </div>
                <div className="rounded-lg bg-surface-2 p-3">
                  <div className="text-[11px] text-muted">Стр. с таблицами</div>
                  <div className="text-base font-bold text-ink">
                    {selectedDoc.analysis_report?.table_pages || 0}
                  </div>
                </div>
                <div className="rounded-lg bg-surface-2 p-3">
                  <div className="text-[11px] text-muted">Стр. с формулами</div>
                  <div className="text-base font-bold text-ink">
                    {selectedDoc.analysis_report?.formula_pages || 0}
                  </div>
                </div>
                <div className="rounded-lg bg-surface-2 p-3">
                  <div className="text-[11px] text-muted">Нужен OCR</div>
                  <div
                    className={`text-base font-bold ${
                      selectedDoc.ocr_pages_count > 0 ? 'text-warning' : 'text-success'
                    }`}
                  >
                    {selectedDoc.ocr_pages_count} стр.
                  </div>
                </div>
              </div>

              {/* Spec Mapping Visual Report */}
              {selectedDoc.analysis_report?.spec_mapping && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-ink">
                    Сопоставление со спецификацией ЕНТ
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {selectedDoc.analysis_report.spec_mapping.map((item) => (
                      <div
                        key={item.slug}
                        className="rounded-lg border border-line p-3 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-ink truncate">{item.title}</div>
                          <div className="text-[11px] text-muted">
                            Совпадений: {item.keyword_hits}/{item.total_keywords}
                            {item.sample_pages?.length > 0 && ` • стр. ${item.sample_pages.slice(0, 4).join(', ')}`}
                          </div>
                        </div>
                        {item.covered ? (
                          <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-warning shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* OCR Warning */}
              {selectedDoc.ocr_pages_count > 0 && (
                <div className="rounded-lg border border-warning/30 bg-warning-soft p-3 text-xs text-warning">
                  Страницы, требующие повторной OCR-проверки:{' '}
                  {(selectedDoc.analysis_report?.ocr_pages || []).join(', ')}
                </div>
              )}

              {/* Duplicate Topics */}
              {selectedDoc.analysis_report?.duplicate_topics &&
                selectedDoc.analysis_report.duplicate_topics.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-ink">Повторяющиеся заголовки/темы</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDoc.analysis_report.duplicate_topics.slice(0, 8).map((d, i) => (
                        <span key={i} className="rounded-md bg-surface-2 px-2.5 py-1 text-[11px] text-muted">
                          {d.heading} (стр. {d.pages.slice(0, 4).join(', ')})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          ) : (
            <div className="card p-8 text-center text-sm text-muted">
              Выберите документ слева, чтобы посмотреть подробный отчёт об анализе.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
