import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Increase payload limit for PDF and image base64 uploads
app.use(express.json({ limit: '35mb' }));
app.use(express.urlencoded({ extended: true, limit: '35mb' }));

// Helper to initialize GoogleGenAI safely
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Clean and parse JSON from AI responses (handles ```json fences and object wrappers)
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
      endIdx = clean.lastIndexOf(']') + 1;
    } else if (firstBrace !== -1) {
      startIdx = firstBrace;
      endIdx = clean.lastIndexOf('}') + 1;
    }

    if (startIdx >= 0 && endIdx > startIdx) {
      clean = clean.slice(startIdx, endIdx);
    }

    return JSON.parse(clean);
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

// Extract text and topic summary from uploaded PDF or Image
app.post('/api/extract-content', async (req: Request, res: Response) => {
  try {
    const { fileData, mimeType, fileName } = req.body;

    if (!fileData) {
      return res.status(400).json({ error: 'No file data provided' });
    }

    const cleanBase64 = fileData.replace(/^data:[^;]+;base64,/, '');
    const gemini = getGeminiClient();

    if (!gemini) {
      return res.status(500).json({
        error: 'AI API Key is not configured. Please check your environment variables.',
      });
    }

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

    // Document or image part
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

    const response = await gemini.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: inputParts,
      generation_config: { thinking_level: 'minimal' },
      store: false,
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

    return res.json(parsed);
  } catch (error: any) {
    console.error('Error extracting content:', error);
    return res.status(500).json({
      error: error.message || 'Failed to extract content from file',
    });
  }
});

// MCQ Generator with 2-Pass Review & Chunking
app.post('/api/generate-mcqs', async (req: Request, res: Response) => {
  try {
    const {
      materialText,
      numQuestions = 10,
      level = 'Easy',
      examType = 'General Academic',
      topicFocus = '',
      fileData,
      mimeType,
      customApiKey,
    } = req.body;

    if (!materialText && !fileData) {
      return res.status(400).json({ error: 'Please provide study material text or upload a file.' });
    }

    const anthropicKey = customApiKey || process.env.ANTHROPIC_API_KEY;
    const gemini = getGeminiClient();

    if (!anthropicKey && !gemini) {
      return res.status(500).json({
        error: 'No AI provider configured. Ensure GEMINI_API_KEY is available.',
      });
    }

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

    // Chunking: split into parallel batches of up to 5 questions each for fast, reliable JSON generation
    const totalToGenerate = Math.min(Math.max(Number(numQuestions) || 5, 5), 20);
    const chunkSizes: number[] = [];
    let remaining = totalToGenerate;
    while (remaining > 0) {
      const chunk = Math.min(remaining, 5);
      chunkSizes.push(chunk);
      remaining -= chunk;
    }

    const generateChunk = async (chunkSize: number, chunkIndex: number): Promise<any[]> => {
      // --- PASS 1: MCQ Generation ---
      const pass1Prompt = `You are a senior exam paper setter with 15+ years of experience writing questions for competitive and academic exams. Using ONLY the study material provided, generate ${chunkSize} MCQs at "${level}" difficulty (${levelGuidance}) in the style of "${examType}".${
        topicFocus ? ` Focus specifically on: ${topicFocus}.` : ''
      }${chunkSizes.length > 1 ? ` (Batch ${chunkIndex + 1} of ${chunkSizes.length} — cover distinct concepts from other batches.)` : ''}

QUALITY RULES:
- Match "${level}" difficulty strictly: ${levelGuidance}
- Prioritize understanding, application, analysis, and exceptions over copying sentences verbatim.
- Cover distinct concepts evenly; never invent facts outside the material.
- Mix question types appropriately: conceptual, scenario/application, statement-based ("I and II only"), assertion-reason, NOT/EXCEPT, numerical/formula-based.
- 4 options (A-D), exactly 1 correct. Plausible distractors of similar length/style; no "All/None of the above". Randomize correct answer position.
- Keep "explanation" crisp (1-2 sentences), each "why_others_wrong" entry to 1 short sentence, and "exam_tip" to 1 line.

Return ONLY a valid JSON array matching this exact structure:
[{"question":"","type":"conceptual","level":"${level === 'Mixed' ? 'Difficult' : level}","options":{"A":"","B":"","C":"","D":""},"correct":"A","explanation":"","why_others_wrong":{"A":"","B":"","C":"","D":""},"exam_tip":"","topic":""}]

STUDY MATERIAL:
${hasRichText ? materialText.slice(0, 20000) : 'See attached document/image'}`;

      const runPass1 = async (): Promise<any[]> => {
        let pass1ResultText = '';

        if (anthropicKey) {
          pass1ResultText = await callClaudeAPI({
            userPrompt: pass1Prompt,
            apiKey: anthropicKey,
            fileBase64: hasRichText ? undefined : fileData,
            mimeType,
          });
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
          inputItems.push({ type: 'text', text: pass1Prompt });

          const interaction = await gemini.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: inputItems,
            generation_config: { thinking_level: 'minimal' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
            },
          });
          pass1ResultText = interaction.output_text || '[]';
        }

        return extractArray(safeParseJson<any>(pass1ResultText, []), ['mcqs', 'questions']);
      };

      let pass1MCQs = await runPass1();
      if (pass1MCQs.length === 0) {
        // Safe retry once on malformed JSON
        pass1MCQs = await runPass1();
      }
      if (pass1MCQs.length === 0) return [];

      // --- PASS 2: Fast Surgical Exam Review ---
      const pass2Prompt = `You are a strict exam reviewer auditing ${pass1MCQs.length} MCQs against the study material for ${level}.
Check each question (index 0 to ${pass1MCQs.length - 1}) for: factual accuracy, ambiguity, weak distractors, difficulty match for ${level}, and ensuring exactly one correct answer.
Return ONLY JSON: {"corrections": [...]} containing ONLY items that needed fixing or replacement (if all pass, return {"corrections": []}). Each correction item must have "index" (0-based integer) plus the fixed question object fields.

MCQs:
${JSON.stringify(pass1MCQs)}

MATERIAL:
${materialText ? materialText.slice(0, 15000) : 'See attached document/image'}`;

      try {
        let pass2ResultText = '';
        if (anthropicKey) {
          pass2ResultText = await callClaudeAPI({
            userPrompt: pass2Prompt,
            apiKey: anthropicKey,
          });
        } else if (gemini) {
          const reviewInteraction = await gemini.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: pass2Prompt,
            generation_config: { thinking_level: 'minimal' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
            },
          });
          pass2ResultText = reviewInteraction.output_text || '{"corrections":[]}';
        }

        const parsedReview = safeParseJson<any>(pass2ResultText, { corrections: [] });
        const merged = [...pass1MCQs];
        if (Array.isArray(parsedReview?.corrections)) {
          for (const fix of parsedReview.corrections) {
            if (typeof fix.index === 'number' && fix.index >= 0 && fix.index < merged.length) {
              const { index: _idx, ...rest } = fix;
              merged[fix.index] = { ...merged[fix.index], ...rest };
            }
          }
        }
        return merged;
      } catch (reviewErr) {
        console.warn('Second pass review skipped on error, retaining pass 1 output', reviewErr);
        return pass1MCQs;
      }
    };

    // Run all chunks in parallel for maximum speed
    const chunkResults = await Promise.all(
      chunkSizes.map((size, idx) => generateChunk(size, idx))
    );
    const allGeneratedMCQs = chunkResults.flat();

    // Assign IDs and standardize fields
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

    return res.json({ mcqs: formatted });
  } catch (error: any) {
    console.error('Error generating MCQs:', error);
    return res.status(500).json({ error: error.message || 'MCQ generation failed' });
  }
});

// Flashcard Generator
app.post('/api/generate-flashcards', async (req: Request, res: Response) => {
  try {
    const {
      materialText,
      count = 10,
      topicFocus = '',
      materialTitle = '',
      customApiKey,
      fileData,
      mimeType,
    } = req.body;

    if (!materialText && !fileData) {
      return res.status(400).json({ error: 'Please provide study material text or upload a file.' });
    }

    const anthropicKey = customApiKey || process.env.ANTHROPIC_API_KEY;
    const gemini = getGeminiClient();

    if (!anthropicKey && !gemini) {
      return res.status(500).json({
        error: 'No AI provider configured. Ensure GEMINI_API_KEY is available.',
      });
    }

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
      resultText = await callClaudeAPI({
        userPrompt: flashcardPrompt,
        apiKey: anthropicKey,
        fileBase64: hasRichText ? undefined : fileData,
        mimeType,
      });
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

      const response = await gemini.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: inputItems,
        generation_config: { thinking_level: 'minimal' },
        store: false,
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

    return res.json({ flashcards: formattedCards });
  } catch (error: any) {
    console.error('Error generating flashcards:', error);
    return res.status(500).json({ error: error.message || 'Flashcard generation failed' });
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
        error: 'No AI provider configured. Ensure GEMINI_API_KEY is available.',
      });
    }

    // Strict system prompt as specified in prompt section 6
    const baseSystemPrompt = `You are a patient, friendly exam tutor. Answer using only the student's study material provided below. Explain step by step in simple language, use examples and memory tricks, and point out common exam traps. If the question is not covered by the material, say so, then give a brief general answer clearly marked as outside the material. When the student seems confused, ask one short follow-up question to check understanding. Keep answers concise unless asked for detail.`;

    const materialSection = materialText
      ? `\n\nSTUDENT'S STUDY MATERIAL (${materialTitle || 'Selected Document'}):\n${materialText.slice(0, 15000)}`
      : `\n\n(No specific study material selected. Provide general exam tutoring while maintaining friendly, step-by-step guidance).`;

    const fullSystemPrompt = baseSystemPrompt + materialSection;

    // Set headers for unbuffered Server-Sent Events (SSE) streaming
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    // Build conversation context: last 10 messages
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
      // Stream with Claude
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
      // Stream with Gemini Interactions API with minimal thinking for instant first token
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
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`StudyNest server running on port ${PORT}`);
  });
}

startServer();
