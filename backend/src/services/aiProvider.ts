import { config } from '../config.js';
import { db, newId, nowIso } from '../db.js';

export interface AiCompletionResult {
  text: string;
  provider: string;
  model: string;
  tokensUsed: number;
  usedFallback: boolean;
}

export interface AiProvider {
  name: string;
  isConfigured(): boolean;
  generateText(prompt: string, systemInstruction?: string): Promise<AiCompletionResult>;
  generateJson<T>(prompt: string, systemInstruction?: string): Promise<{ data: T; meta: AiCompletionResult }>;
}

class GeminiProvider implements AiProvider {
  name = 'gemini';

  isConfigured(): boolean {
    return config.hasAiKey;
  }

  async generateText(prompt: string, systemInstruction?: string): Promise<AiCompletionResult> {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY не задан. Добавьте ключ в файл .env для генерации через Gemini API.');
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 4096,
      },
    };
    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction }] };
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
    };

    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    const tokensUsed = json.usageMetadata?.totalTokenCount || Math.ceil((prompt.length + text.length) / 4);

    return {
      text,
      provider: 'gemini',
      model: config.geminiModel,
      tokensUsed,
      usedFallback: false,
    };
  }

  async generateJson<T>(prompt: string, systemInstruction?: string): Promise<{ data: T; meta: AiCompletionResult }> {
    const strictPrompt = `${prompt}\n\nВерни ТОЛЬКО валидный JSON без markdown-обёрток (\`\`\`json).`;
    const meta = await this.generateText(strictPrompt, systemInstruction);
    const cleaned = meta.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const data = JSON.parse(cleaned) as T;
    return { data, meta };
  }
}

export const aiProvider: AiProvider = new GeminiProvider();

export function logAiJob(params: {
  jobType: string;
  status: 'completed' | 'failed';
  targetType?: string;
  targetId?: string;
  provider: string;
  model?: string;
  tokensUsed?: number;
  result?: unknown;
  errorMessage?: string;
  userId?: string;
}): string {
  const id = newId();
  db.prepare(
    `INSERT INTO ai_jobs (
      id, job_type, status, target_type, target_id, provider, model, tokens_used, result, error_message, created_by, created_at, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.jobType,
    params.status,
    params.targetType || null,
    params.targetId || null,
    params.provider,
    params.model || null,
    params.tokensUsed || 0,
    params.result ? JSON.stringify(params.result) : null,
    params.errorMessage || null,
    params.userId || null,
    nowIso(),
    nowIso()
  );
  return id;
}

export function getAiStatus(): { configured: boolean; provider: string; model: string } {
  return {
    configured: aiProvider.isConfigured(),
    provider: aiProvider.isConfigured() ? 'gemini' : 'local-textbook',
    model: aiProvider.isConfigured() ? config.geminiModel : 'deterministic-rag',
  };
}
