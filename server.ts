import express from 'express';
import type { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Increase payload limit for PDF and image base64 uploads
app.use(express.json({ limit: '35mb' }));
app.use(express.urlencoded({ extended: true, limit: '35mb' }));

// Helper to initialize GoogleGenAI safely
function getGeminiClient() {
  const rawKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  const apiKey = rawKey.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Retry helper with exponential backoff for transient rate limits / gateway blips
async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.code;
      const msg = String(err?.message || '');
      const isRetryable =
        status === 429 ||
        status === 503 ||
        status === 502 ||
        status === 500 ||
        /429|503|502|ECONNRESET|ETIMEDOUT|fetch failed|rate limit/i.test(msg);

      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }

      const delayMs = Math.min(1200 * Math.pow(2, attempt - 1) + Math.random() * 400, 6000);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

// Call Gemini Interactions API with automatic fallback between valid free-tier models on 404/429
async function createInteractionWithFallback(
  gemini: GoogleGenAI,
  params: {
    input: any;
    response_format?: { type: 'text'; mime_type: 'application/json' };
  }
) {
  const candidates: Array<{ model: string; thinking: 'minimal' | 'low' }> = [
    { model: 'gemini-3.5-flash-lite', thinking: 'minimal' },
    { model: 'gemini-4-hydrogen', thinking: 'low' },
  ];

  let lastError: any;
  for (let i = 0; i < candidates.length; i++) {
    const { model, thinking } = candidates[i];
    try {
      return await withRetry(
        () =>
          gemini.interactions.create({
            model,
            input: params.input,
            generation_config: { thinking_level: thinking },
            store: false,
            ...(params.response_format ? { response_format: params.response_format } : {}),
          }),
        i === 0 ? 2 : 2
      );
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.code;
      const msg = String(err?.message || '');
      const shouldTryFallback =
        status === 404 ||
        status === 429 ||
        /404|NOT_FOUND|429|rate limit|RESOURCE_EXHAUSTED/i.test(msg);
      if (!shouldTryFallback || i === candidates.length - 1) {
        throw err;
      }
    }
  }
  throw lastError;
}

// Keep long-running JSON responses alive through deployment load balancers/proxies
// by periodically flushing leading RFC-8259 whitespace (ignored by JSON.parse).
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
    stop() {
      clearInterval(timer);
    },
  };
}

// Clean and parse JSON from AI responses (handles ```json fences, wrappers, and truncated arrays)
function safeParseJson<T>(rawText: string, fallback: T): T {
  try {
    let clean = rawText.trim();
    if (clean.startsWith('```json')) {
      clean = clean.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    } else if (clean.startsWith('```')) {
      clean = clean.replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
    }

    const firstBracket = clean.indexOf('[');
    const firstBrace = clean.indexOf('{');
    let startIdx = 0;
    let endIdx = clean.length;

    if (firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)) {
      startIdx = firstBracket;
      const lastBracket = clean.lastIndexOf(']');
      endIdx = lastBracket > firstBracket ? lastBracket + 1 : clean.length;
    } else if (firstBrace !== -1) {
      startIdx = firstBrace;
      const lastBrace = clean.lastIndexOf('}');
      endIdx = lastBrace > firstBrace ? lastBrace + 1 : clean.length;
    }

    if (startIdx >= 0 && endIdx > startIdx) {
      clean = clean.slice(startIdx, endIdx);
    }

    try {
      return JSON.parse(clean);
    } catch {
      // Attempt salvage if an array was truncated mid-way
      if (clean.startsWith('[')) {
        const lastCompleteObj = clean.lastIndexOf('},');
        if (lastCompleteObj > 1) {
          return JSON.parse(clean.slice(0, lastCompleteObj + 1) + ']');
        }
        const lastSingleObj = clean.lastIndexOf('}');
        if (lastSingleObj > 1) {
          return JSON.parse(clean.slice(0, lastSingleObj + 1) + ']');
        }
      }
      throw new Error('Unparseable JSON response');
    }
  } catch (err) {
    console.warn('JSON parse failed on AI text:', err, rawText.slice(0, 200));
    return fallback;
  }
}

function extractArray(parsed: any, preferredKeys: string[]): any[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    for (const key of preferredKeys) {
      if (Array.isArray(parsed[key])) return parsed[key];
    }
    for (const val of Object.values(parsed)) {
      if (Array.isArray(val)) return val;
    }
  }
  return [];
}

// Call Claude API if user configured ANTHROPIC_API_KEY
async function callClaudeAPI(params: {
  systemPrompt?: string;
  userPrompt: string;
  apiKey: string;
  fileBase64?: string;
  mimeType?: string;
  maxTokens?: number;
}): Promise<string> {
  const { systemPrompt, userPrompt, apiKey, fileBase64, mimeType, maxTokens = 4096 } = params;

  const contentArray: any[] = [];

  if (fileBase64 && mimeType) {
    if (mimeType === 'application/pdf') {
      contentArray.push({
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: fileBase64.replace(/^data:[^;]+;base64,/, ''),
        },
      });
    } else if (mimeType.startsWith('image/')) {
      contentArray.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: mimeType,
          data: fileBase64.replace(/^data:[^;]+;base64,/, ''),
        },
      });
    }
  }

  contentArray.push({
    type: 'text',
    text: userPrompt,
  });

  const payload: any = {
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: maxTokens,
    messages: [
      {
        role: 'user',
        content: contentArray,
      },
    ],
  };

  if (systemPrompt) {
    payload.system = systemPrompt;
  }

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const textBlock = data.content?.find((c: any) => c.type === 'text');
  return textBlock ? textBlock.text : '';
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(getGeminiClient()),
  });
});

// Extract text and topic summary from uploaded PDF or Image
app.post('/api/extract-content', async (req: Request, res: Response) => {
  const { fileData, mimeType, fileName } = req.body || {};

  if (!fileData) {
    return res.status(400).json({ error: 'No file data provided' });
  }

  const gemini = getGeminiClient();
  if (!gemini) {
    return res.status(500).json({
      error: 'AI API Key is not configured. Please check your GEMINI_API_KEY in Settings > Secrets.',
    });
  }

  const keepAlive = startJsonKeepAlive(res);

  try {
    const cleanBase64 = fileData.replace(/^data:[^;]+;base64,/, '');

    const promptText = `Analyze this ${fileName || 'study document'}.
1. Extract ALL key study text, core facts, definitions, formulas, and arguments clearly.
2. Provide a 2-3 sentence high-level summary.
3. List 3-6 high-yield topics covered in this material.

Format your response as strict JSON:
{
  "extractedText": "full clean extracted text...",
  "summary": "2-3 sentence overview...",
  "topics": ["Topic 1", "Topic 2", "Topic 3"]
}`;

    const inputParts: any[] = [];
    if (mimeType === 'application/pdf') {
      inputParts.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: cleanBase64,
      });
    } else if (mimeType && mimeType.startsWith('image/')) {
      inputParts.push({
        type: 'image',
        mime_type: mimeType,
        data: cleanBase64,
      });
    }

    inputParts.push({
      type: 'text',
      text: promptText,
    });

    const response = await createInteractionWithFallback(gemini, {
      input: inputParts,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
    });

    const outputText = response.output_text || '{}';
    const parsed = safeParseJson(outputText, {
      extractedText: '',
      summary: 'Extracted study material ready for exam-quality quiz generation.',
      topics: ['General Concepts'],
    });

    return keepAlive.sendJson(parsed);
  } catch (error: any) {
    console.error('Error extracting content:', error);
    return keepAlive.sendJson({
      error: error.message || 'Failed to extract content from file',
    });
  }
});

// Fast, high-accuracy MCQ Generator with resilient chunking and keep-alive
app.post('/api/generate-mcqs', async (req: Request, res: Response) => {
  const {
    materialText,
    numQuestions = 10,
    level = 'Easy',
    examType = 'General Academic',
    topicFocus = '',
    fileData,
    mimeType,
    customApiKey,
  } = req.body || {};

  if (!materialText && !fileData) {
    return res.status(400).json({ error: 'Please provide study material text or upload a file.' });
  }

  const anthropicKey = customApiKey || process.env.ANTHROPIC_API_KEY;
  const gemini = getGeminiClient();

  if (!anthropicKey && !gemini) {
    return res.status(500).json({
      error: 'No AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
    });
  }

  const keepAlive = startJsonKeepAlive(res);

  try {
    const levelGuidanceMap: Record<string, string> = {
      Easy: 'Direct recall of definitions, core facts, and foundational ideas.',
      'Level 1': 'Direct recall of definitions, core facts, and foundational ideas.',
      Difficult: 'Conceptual understanding ("Why/How"), comparing ideas, and cause-and-effect.',
      'Level 2': 'Conceptual understanding ("Why/How"), comparing ideas, and cause-and-effect.',
      Hard: 'Multi-step reasoning, exceptions, NOT/EXCEPT, statement combinations ("I and II only"), and close distractors.',
      'Level 3': 'Multi-step reasoning, exceptions, NOT/EXCEPT, statement combinations ("I and II only"), and close distractors.',
      'Scenario Based': 'Realistic case studies, practical/experimental scenarios, and applying principles to new situations.',
      'Level 4': 'Realistic case studies, practical/experimental scenarios, and applying principles to new situations.',
      Mixed: 'Balanced mix across Easy, Difficult, Hard, and Scenario Based tiers.',
    };
    const levelGuidance = levelGuidanceMap[level] || levelGuidanceMap.Difficult;
    const hasRichText = Boolean(materialText && materialText.trim().length >= 40);

    // Smart batching: up to 10 questions per single fast call (max 2 batches for 15-20 Qs)
    const totalToGenerate = Math.min(Math.max(Number(numQuestions) || 5, 5), 20);
    const chunkSizes: number[] =
      totalToGenerate <= 10
        ? [totalToGenerate]
        : [Math.ceil(totalToGenerate / 2), Math.floor(totalToGenerate / 2)];

    const generateChunk = async (chunkSize: number, chunkIndex: number): Promise<any[]> => {
      const prompt = `You are a senior exam paper setter and strict academic reviewer. Using ONLY the study material provided, write AND self-verify ${chunkSize} exam-grade MCQs at "${level}" difficulty (${levelGuidance}) in the style of "${examType}".${
        topicFocus ? ` Focus specifically on: ${topicFocus}.` : ''
      }${
        chunkSizes.length > 1
          ? ` (Part ${chunkIndex + 1} of ${chunkSizes.length}: ${
              chunkIndex === 0
                ? 'focus on the first half / core concepts'
                : 'focus on distinct remaining concepts, applications, and edge cases'
            }.)`
          : ''
      }

STRICT QUALITY & SELF-VERIFICATION RULES:
- Match "${level}" difficulty strictly: ${levelGuidance}
- Ensure every fact, answer key, and explanation is 100% accurate against the study material with zero ambiguity.
- Cover distinct concepts evenly; mix conceptual, scenario/application, statement-based, and exception questions as appropriate.
- 4 options (A-D), EXACTLY 1 unambiguously correct answer. Plausible distractors of similar length/style; never use "All/None of the above". Randomize correct answer letter across A/B/C/D.
- Keep "explanation" crisp (1-2 sentences), each "why_others_wrong" entry to 1 short sentence, and "exam_tip" to 1 line.

Return ONLY a valid JSON array matching this exact schema:
[{"question":"","type":"conceptual","level":"${level === 'Mixed' ? 'Difficult' : level}","options":{"A":"","B":"","C":"","D":""},"correct":"A","explanation":"","why_others_wrong":{"A":"","B":"","C":"","D":""},"exam_tip":"","topic":""}]

STUDY MATERIAL:
${hasRichText ? materialText.slice(0, 22000) : 'See attached document/image'}`;

      const runGeneration = async (): Promise<any[]> => {
        let resultText = '';

        if (anthropicKey) {
          resultText = await withRetry(() =>
            callClaudeAPI({
              userPrompt: prompt,
              apiKey: anthropicKey,
              fileBase64: hasRichText ? undefined : fileData,
              mimeType,
            })
          );
        } else if (gemini) {
          const inputItems: any[] = [];
          if (!hasRichText && fileData && mimeType) {
            const cleanBase64 = fileData.replace(/^data:[^;]+;base64,/, '');
            if (mimeType === 'application/pdf') {
              inputItems.push({ type: 'document', mime_type: 'application/pdf', data: cleanBase64 });
            } else if (mimeType.startsWith('image/')) {
              inputItems.push({ type: 'image', mime_type: mimeType, data: cleanBase64 });
            }
          }
          inputItems.push({ type: 'text', text: prompt });

          const interaction = await createInteractionWithFallback(gemini, {
            input: inputItems,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
            },
          });
          resultText = interaction.output_text || '[]';
        }

        return extractArray(safeParseJson<any>(resultText, []), ['mcqs', 'questions']);
      };

      let items = await runGeneration();
      if (items.length === 0) {
        items = await runGeneration();
      }
      return items;
    };

    const settled = await Promise.allSettled(
      chunkSizes.map((size, idx) => generateChunk(size, idx))
    );

    const allGeneratedMCQs: any[] = [];
    let firstChunkError: any = null;
    for (const result of settled) {
      if (result.status === 'fulfilled') {
        allGeneratedMCQs.push(...result.value);
      } else if (!firstChunkError) {
        firstChunkError = result.reason;
      }
    }

    if (allGeneratedMCQs.length === 0 && firstChunkError) {
      throw firstChunkError;
    }

    const formatted = allGeneratedMCQs.map((item, idx) => ({
      id: 'mcq_' + Date.now().toString(36) + '_' + idx,
      materialId: req.body.materialId || 'temp_material',
      question: item.question || `Question ${idx + 1}`,
      type: item.type || 'conceptual',
      level: item.level || level,
      options: {
        A: item.options?.A || 'Option A',
        B: item.options?.B || 'Option B',
        C: item.options?.C || 'Option C',
        D: item.options?.D || 'Option D',
      },
      correct: ['A', 'B', 'C', 'D'].includes(item.correct) ? item.correct : 'A',
      explanation: item.explanation || 'Detailed explanation provided by StudyNest.',
      why_others_wrong: {
        A: item.why_others_wrong?.A || 'Not the optimal choice based on the material.',
        B: item.why_others_wrong?.B || 'Not the optimal choice based on the material.',
        C: item.why_others_wrong?.C || 'Not the optimal choice based on the material.',
        D: item.why_others_wrong?.D || 'Not the optimal choice based on the material.',
      },
      exam_tip: item.exam_tip || 'Focus on understanding the underlying mechanism.',
      topic: item.topic || topicFocus || 'General',
      createdAt: new Date().toISOString(),
    }));

    return keepAlive.sendJson({ mcqs: formatted });
  } catch (error: any) {
    console.error('Error generating MCQs:', error);
    return keepAlive.sendJson({
      error: error.message || 'MCQ generation failed',
    });
  }
});

// Flashcard Generator
app.post('/api/generate-flashcards', async (req: Request, res: Response) => {
  const {
    materialText,
    count = 10,
    topicFocus = '',
    materialTitle = '',
    customApiKey,
    fileData,
    mimeType,
  } = req.body || {};

  if (!materialText && !fileData) {
    return res.status(400).json({ error: 'Please provide study material text or upload a file.' });
  }

  const anthropicKey = customApiKey || process.env.ANTHROPIC_API_KEY;
  const gemini = getGeminiClient();

  if (!anthropicKey && !gemini) {
    return res.status(500).json({
      error: 'No AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
    });
  }

  const keepAlive = startJsonKeepAlive(res);

  try {
    const cardCount = Math.min(Math.max(Number(count) || 8, 4), 25);
    const hasRichText = Boolean(materialText && materialText.trim().length >= 40);

    const flashcardPrompt = `You are an expert tutor making flashcards for exam revision. From the material, create ${cardCount} high-quality flashcards.${
      topicFocus ? ` Focus on: ${topicFocus}.` : ''
    }

Rules:
- one idea per card
- front is a clear question, term, or cue (not a vague prompt)
- back is a concise answer plus a short explanation or memory trick
- prioritize definitions, formulas, dates, cause-effect, comparisons, exceptions, and commonly confused concepts
- skip trivial or filler facts
- use only the given material

Return ONLY valid JSON:
[
  {
    "front": "Clear question, term, or cue...",
    "back": "Concise answer plus memory trick or short rationale...",
    "topic": "Specific Topic",
    "tag": "definition"
  }
]
Allowed tags: "definition" | "formula" | "date" | "concept" | "comparison" | "exception"

STUDY MATERIAL:
${hasRichText ? materialText.slice(0, 30000) : 'See attached file'}`;

    let resultText = '';

    if (anthropicKey) {
      resultText = await withRetry(() =>
        callClaudeAPI({
          userPrompt: flashcardPrompt,
          apiKey: anthropicKey,
          fileBase64: hasRichText ? undefined : fileData,
          mimeType,
        })
      );
    } else if (gemini) {
      const inputItems: any[] = [];
      if (!hasRichText && fileData && mimeType) {
        const cleanBase64 = fileData.replace(/^data:[^;]+;base64,/, '');
        if (mimeType === 'application/pdf') {
          inputItems.push({ type: 'document', mime_type: 'application/pdf', data: cleanBase64 });
        } else if (mimeType.startsWith('image/')) {
          inputItems.push({ type: 'image', mime_type: mimeType, data: cleanBase64 });
        }
      }
      inputItems.push({ type: 'text', text: flashcardPrompt });

      const response = await createInteractionWithFallback(gemini, {
        input: inputItems,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });
      resultText = response.output_text || '[]';
    }

    const parsedCards = extractArray(safeParseJson<any>(resultText, []), ['flashcards', 'cards']);
    const validTags = ['definition', 'formula', 'date', 'concept', 'comparison', 'exception'];

    const formattedCards = parsedCards.map((card, idx) => ({
      id: 'fc_' + Date.now().toString(36) + '_' + idx,
      userId: req.body.userId || 'user_default',
      materialId: req.body.materialId || 'temp_material',
      materialTitle: materialTitle || 'Study Material',
      front: card.front || 'Key Term',
      back: card.back || 'Definition and concept explanation.',
      topic: card.topic || topicFocus || 'Core Concepts',
      tag: validTags.includes(card.tag) ? card.tag : 'concept',
      status: 'learning',
      reviewCount: 0,
      createdAt: new Date().toISOString(),
    }));

    return keepAlive.sendJson({ flashcards: formattedCards });
  } catch (error: any) {
    console.error('Error generating flashcards:', error);
    return keepAlive.sendJson({
      error: error.message || 'Flashcard generation failed',
    });
  }
});

// AI Tutor Chat with Streaming
app.post('/api/chat-tutor', async (req: Request, res: Response) => {
  try {
    const {
      messages = [],
      materialText = '',
      materialTitle = '',
      contextQuestion,
      customApiKey,
    } = req.body;

    const anthropicKey = customApiKey || process.env.ANTHROPIC_API_KEY;
    const gemini = getGeminiClient();

    if (!anthropicKey && !gemini) {
      return res.status(500).json({
        error: 'No AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
      });
    }

    const baseSystemPrompt = `You are a patient, friendly exam tutor. Answer using only the student's study material provided below. Explain step by step in simple language, use examples and memory tricks, and point out common exam traps. If the question is not covered by the material, say so, then give a brief general answer clearly marked as outside the material. When the student seems confused, ask one short follow-up question to check understanding. Keep answers concise unless asked for detail.`;

    const materialSection = materialText
      ? `\n\nSTUDENT'S STUDY MATERIAL (${materialTitle || 'Selected Document'}):\n${materialText.slice(0, 15000)}`
      : `\n\n(No specific study material selected. Provide general exam tutoring while maintaining friendly, step-by-step guidance).`;

    const fullSystemPrompt = baseSystemPrompt + materialSection;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const recentMessages = messages.slice(-10);

    let promptUserContent = '';
    if (contextQuestion) {
      promptUserContent += `[CONTEXT QUESTION BEING REVIEWED]\nQuestion: ${contextQuestion.question}\nStudent Answer: ${contextQuestion.userAnswer || 'None'}\nCorrect Answer: ${contextQuestion.correctAnswer}\nExplanation: ${contextQuestion.explanation || ''}\n\n`;
    }

    if (recentMessages.length > 0) {
      const historyStr = recentMessages
        .map((m: any) => `${m.sender === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
        .join('\n');
      promptUserContent += `Conversation History:\n${historyStr}\n\nTutor:`;
    } else {
      promptUserContent += `Hello Tutor! I would like your guidance on this material.`;
    }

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

// Return clear JSON 404 for unknown API routes instead of HTML index fallback
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// In development, hook Vite middleware; in production serve static dist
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
