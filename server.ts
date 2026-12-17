import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  getGeminiClient,
  processExtractContent,
  processGenerateMCQs,
  processGenerateFlashcards,
  buildTutorPrompt,
} from './server/aiHandlers.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '35mb' }));
app.use(express.urlencoded({ extended: true, limit: '35mb' }));

// Keep long-running JSON responses alive through deployment load balancers/proxies
function startJsonKeepAlive(res: Response) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const timer = setInterval(() => {
    try {
      if (!res.writableEnded) {
        res.write(' ');
      }
    } catch {
      // Ignore write after close
    }
  }, 4000);

  return {
    sendJson(payload: unknown) {
      clearInterval(timer);
      if (!res.writableEnded) {
        res.end(JSON.stringify(payload));
      }
    },
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(getGeminiClient()),
  });
});

app.post('/api/extract-content', async (req: Request, res: Response) => {
  if (!req.body?.fileData && !Array.isArray(req.body?.files)) {
    return res.status(400).json({ error: 'No file data provided' });
  }
  if (!getGeminiClient()) {
    return res.status(500).json({
      error: 'AI API Key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const keepAlive = startJsonKeepAlive(res);
  try {
    const result = await processExtractContent(req.body);
    return keepAlive.sendJson(result.payload);
  } catch (error: any) {
    console.error('Error extracting content:', error);
    return keepAlive.sendJson({ error: error.message || 'Failed to extract content from file' });
  }
});

app.post('/api/generate-mcqs', async (req: Request, res: Response) => {
  const hasFiles = Boolean(req.body?.fileData || (Array.isArray(req.body?.files) && req.body.files.length > 0));
  if (!req.body?.materialText && !hasFiles) {
    return res.status(400).json({ error: 'Please provide study material text or upload files/photos.' });
  }
  const anthropicKey = req.body?.customApiKey || process.env.ANTHROPIC_API_KEY;
  if (!anthropicKey && !getGeminiClient()) {
    return res.status(500).json({
      error: 'No AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
    });
  }

  const keepAlive = startJsonKeepAlive(res);
  try {
    const result = await processGenerateMCQs(req.body);
    return keepAlive.sendJson(result.payload);
  } catch (error: any) {
    console.error('Error generating MCQs:', error);
    return keepAlive.sendJson({ error: error.message || 'MCQ generation failed' });
  }
});

app.post('/api/generate-flashcards', async (req: Request, res: Response) => {
  const hasFiles = Boolean(req.body?.fileData || (Array.isArray(req.body?.files) && req.body.files.length > 0));
  if (!req.body?.materialText && !hasFiles) {
    return res.status(400).json({ error: 'Please provide study material text or upload files/photos.' });
  }
  const anthropicKey = req.body?.customApiKey || process.env.ANTHROPIC_API_KEY;
  if (!anthropicKey && !getGeminiClient()) {
    return res.status(500).json({
      error: 'No AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
    });
  }

  const keepAlive = startJsonKeepAlive(res);
  try {
    const result = await processGenerateFlashcards(req.body);
    return keepAlive.sendJson(result.payload);
  } catch (error: any) {
    console.error('Error generating flashcards:', error);
    return keepAlive.sendJson({ error: error.message || 'Flashcard generation failed' });
  }
});

app.post('/api/chat-tutor', async (req: Request, res: Response) => {
  try {
    const rawAnthropicKey = req.body?.customApiKey || process.env.ANTHROPIC_API_KEY || '';
    const anthropicKey =
      rawAnthropicKey.trim() &&
      !rawAnthropicKey.includes('MY_') &&
      rawAnthropicKey.startsWith('sk-ant-')
        ? rawAnthropicKey.trim()
        : null;
    const gemini = getGeminiClient();

    if (!anthropicKey && !gemini) {
      return res.status(500).json({
        error: 'No valid AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
      });
    }

    const { fullSystemPrompt, promptUserContent } = buildTutorPrompt(req.body);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (anthropicKey) {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 1500,
          system: fullSystemPrompt,
          stream: true,
          messages: [{ role: 'user', content: promptUserContent }],
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Anthropic stream error: ${response.statusText}`);
      }

      const reader = response.body.getReader();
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
            const jsonStr = line.slice(6).trim();
            if (jsonStr === '[DONE]') continue;
            try {
              const event = JSON.parse(jsonStr);
              if (
                event.type === 'content_block_delta' &&
                event.delta?.type === 'text_delta' &&
                event.delta.text
              ) {
                res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
              }
            } catch {}
          }
        }
      }
    } else if (gemini) {
      const stream = await gemini.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: promptUserContent,
        system_instruction: fullSystemPrompt,
        generation_config: { thinking_level: 'minimal' },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
        }
      }
    }

    res.write('data: [DONE]\n\n');
    res.end();
  } catch (error: any) {
    console.error('Error in chat tutor stream:', error);
    if (!res.headersSent) {
      return res.status(500).json({ error: error.message || 'Chat stream failed' });
    }
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  }
});

app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyNest server running on port ${PORT}`);
  });
  server.requestTimeout = 180000;
  server.headersTimeout = 65000;
}

startServer();
