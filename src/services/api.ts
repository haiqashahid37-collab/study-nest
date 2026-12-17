import { MCQ, Flashcard, TutorMessage } from '../types';

export interface ApiFileInput {
  fileData: string;
  mimeType: string;
  fileName?: string;
}

async function parseJsonResponse(res: Response, fallbackMessage: string): Promise<any> {
  const rawText = await res.text();
  let data: any = null;
  try {
    data = rawText.trim() ? JSON.parse(rawText) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (res.status === 404 && !data?.error) {
      try {
        const healthRes = await fetch('/api/health');
        const healthText = await healthRes.text();
        const healthJson = healthText.trim() ? JSON.parse(healthText) : null;
        if (!healthRes.ok || !healthJson?.ok) {
          throw new Error(
            'Backend API server is not running on this deployment (HTTP 404). Make sure Netlify functions or the full-stack Node server is deployed with GEMINI_API_KEY configured.'
          );
        }
      } catch (healthErr: any) {
        if (healthErr?.message?.includes('Backend API server is not running')) {
          throw healthErr;
        }
        throw new Error(
          'Backend API server is unreachable on this deployment (HTTP 404). Make sure Netlify functions or the full-stack Node server is deployed with GEMINI_API_KEY configured.'
        );
      }
    }
    throw new Error(data?.error || `${fallbackMessage} (HTTP ${res.status})`);
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  if (!data) {
    throw new Error(`${fallbackMessage}: empty server response`);
  }

  return data;
}

export const ApiService = {
  // Extract text and summary from uploaded PDF or 1-5 images
  async extractContent(params: {
    fileData?: string;
    mimeType?: string;
    fileName?: string;
    files?: ApiFileInput[];
  }): Promise<{ extractedText: string; summary: string; topics: string[] }> {
    const res = await fetch('/api/extract-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    return parseJsonResponse(res, 'Extraction failed');
  },

  // Generate MCQs with resilient batching
  async generateMCQs(params: {
    materialText?: string;
    materialId?: string;
    numQuestions: number;
    level: string;
    examType: string;
    topicFocus?: string;
    fileData?: string;
    mimeType?: string;
    files?: ApiFileInput[];
    customApiKey?: string;
  }): Promise<MCQ[]> {
    const res = await fetch('/api/generate-mcqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await parseJsonResponse(res, 'MCQ generation failed');
    return data.mcqs || [];
  },

  // Generate Flashcards
  async generateFlashcards(params: {
    materialText?: string;
    materialId?: string;
    materialTitle?: string;
    count: number;
    topicFocus?: string;
    fileData?: string;
    mimeType?: string;
    files?: ApiFileInput[];
    customApiKey?: string;
  }): Promise<Flashcard[]> {
    const res = await fetch('/api/generate-flashcards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = await parseJsonResponse(res, 'Flashcard generation failed');
    return data.flashcards || [];
  },

  // Stream chat tutor responses
  async streamChatTutor(
    params: {
      messages: TutorMessage[];
      materialText?: string;
      materialTitle?: string;
      contextQuestion?: any;
      customApiKey?: string;
    },
    onChunk: (chunk: string) => void,
    onError: (err: string) => void
  ): Promise<void> {
    try {
      const res = await fetch('/api/chat-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Chat stream failed' }));
        onError(err.error || `Error ${res.status}`);
        return;
      }

      if (!res.body) {
        onError('No readable stream received');
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6).trim();
            if (dataStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(dataStr);
              if (parsed.error) {
                onError(parsed.error);
                return;
              }
              if (parsed.text) {
                onChunk(parsed.text);
              }
            } catch {
              // Ignore non-json chunks
            }
          }
        }
      }
    } catch (err: any) {
      console.error('Chat tutor stream exception:', err);
      onError(err.message || 'Network stream error');
    }
  },
};
