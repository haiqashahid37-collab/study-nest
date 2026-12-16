import { MCQ, Flashcard, TutorMessage } from '../types';

export const ApiService = {
  // Extract text and summary from uploaded PDF or image
  async extractContent(params: {
    fileData: string;
    mimeType: string;
    fileName: string;
  }): Promise<{ extractedText: string; summary: string; topics: string[] }> {
    const res = await fetch('/api/extract-content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Extraction failed' }));
      throw new Error(err.error || `Error ${res.status}: Extraction failed`);
    }

    return res.json();
  },

  // Generate MCQs with chunking and 2-pass review
  async generateMCQs(params: {
    materialText?: string;
    materialId?: string;
    numQuestions: number;
    level: string;
    examType: string;
    topicFocus?: string;
    fileData?: string;
    mimeType?: string;
    customApiKey?: string;
  }): Promise<MCQ[]> {
    const res = await fetch('/api/generate-mcqs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'MCQ generation failed' }));
      throw new Error(err.error || `Error ${res.status}: MCQ generation failed`);
    }

    const data = await res.json();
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
    customApiKey?: string;
  }): Promise<Flashcard[]> {
    const res = await fetch('/api/generate-flashcards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Flashcard generation failed' }));
      throw new Error(err.error || `Error ${res.status}: Flashcard generation failed`);
    }

    const data = await res.json();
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
