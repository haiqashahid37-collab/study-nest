import { GoogleGenAI } from '@google/genai';

export interface UploadedFilePart {
  fileData: string;
  mimeType: string;
  fileName?: string;
}

export function getGeminiClient() {
  const rawKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  const apiKey = rawKey.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Retry helper with exponential backoff for transient rate limits / gateway blips
export async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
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

      const delayMs = Math.min(1000 * Math.pow(2, attempt - 1) + Math.random() * 350, 5000);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

// Call Gemini Interactions API with automatic fallback between valid free-tier models on 403/404/429
export async function createInteractionWithFallback(
  gemini: GoogleGenAI,
  params: {
    input: any;
    system_instruction?: string;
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
            ...(params.system_instruction ? { system_instruction: params.system_instruction } : {}),
            generation_config: { thinking_level: thinking },
            store: false,
            ...(params.response_format ? { response_format: params.response_format } : {}),
          }),
        2
      );
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.code;
      const msg = String(err?.message || '');
      const isForbidden =
        status === 403 ||
        status === 'PERMISSION_DENIED' ||
        /403|PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(msg);

      if (isForbidden) {
        // Try direct model generateContent fallback before giving up
        try {
          const directRes = await gemini.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: typeof params.input === 'string' ? params.input : JSON.stringify(params.input),
          });
          if (directRes && directRes.text) {
            return { output_text: directRes.text };
          }
        } catch {}

        throw new Error(
          'API key error (HTTP 403 Permission Denied): Please check your GEMINI_API_KEY in Settings > Secrets or ensure your billing/API key has permissions for Gemini.'
        );
      }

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

// Clean and parse JSON from AI responses (handles ```json fences, wrappers, and truncated arrays)
export function safeParseJson<T>(rawText: string, fallback: T): T {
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

export function extractArray(parsed: any, preferredKeys: string[]): any[] {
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

function normalizeUploadedFiles(body: any): UploadedFilePart[] {
  const list: UploadedFilePart[] = [];
  if (Array.isArray(body?.files)) {
    for (const item of body.files) {
      if (item?.fileData) {
        list.push({
          fileData: item.fileData,
          mimeType: item.mimeType || 'image/jpeg',
          fileName: item.fileName,
        });
      }
    }
  }
  if (list.length === 0 && body?.fileData) {
    list.push({
      fileData: body.fileData,
      mimeType: body.mimeType || 'image/jpeg',
      fileName: body.fileName,
    });
  }
  return list.slice(0, 5);
}

function appendMediaParts(target: any[], files: UploadedFilePart[]) {
  for (const f of files) {
    const cleanBase64 = f.fileData.replace(/^data:[^;]+;base64,/, '');
    if (f.mimeType === 'application/pdf') {
      target.push({ type: 'document', mime_type: 'application/pdf', data: cleanBase64 });
    } else if (f.mimeType && f.mimeType.startsWith('image/')) {
      target.push({ type: 'image', mime_type: f.mimeType, data: cleanBase64 });
    }
  }
}

export async function callClaudeAPI(params: {
  systemPrompt?: string;
  userPrompt: string;
  apiKey: string;
  files?: UploadedFilePart[];
  maxTokens?: number;
}): Promise<string> {
  const { systemPrompt, userPrompt, apiKey, files = [], maxTokens = 4096 } = params;

  const contentArray: any[] = [];
  for (const f of files) {
    const clean = f.fileData.replace(/^data:[^;]+;base64,/, '');
    if (f.mimeType === 'application/pdf') {
      contentArray.push({
        type: 'document',
        source: { type: 'base64', media_type: 'application/pdf', data: clean },
      });
    } else if (f.mimeType && f.mimeType.startsWith('image/')) {
      contentArray.push({
        type: 'image',
        source: { type: 'base64', media_type: f.mimeType, data: clean },
      });
    }
  }

  contentArray.push({ type: 'text', text: userPrompt });

  const payload: any = {
    model: 'claude-3-5-sonnet-20241022',
    max_tokens: maxTokens,
    messages: [{ role: 'user', content: contentArray }],
  };
  if (systemPrompt) payload.system = systemPrompt;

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

export async function processExtractContent(body: any) {
  const files = normalizeUploadedFiles(body);
  if (files.length === 0) {
    return { status: 400, payload: { error: 'No file data provided' } };
  }

  const gemini = getGeminiClient();
  if (!gemini) {
    return {
      status: 500,
      payload: {
        error: 'AI API Key is not configured. Please add GEMINI_API_KEY in your environment variables.',
      },
    };
  }

  const fileLabel =
    files.length > 1
      ? `${files.length} study note pages/images`
      : body?.fileName || files[0].fileName || 'study document';

  const promptText = `Analyze these ${fileLabel}.
1. Extract ALL key study text, core facts, definitions, formulas, and concepts cleanly across every page/image provided.
2. Provide a concise 2-sentence high-level summary.
3. List 3-6 high-yield topics covered.

Return ONLY valid JSON:
{
  "extractedText": "combined clean extracted text across all pages...",
  "summary": "2 sentence overview...",
  "topics": ["Topic 1", "Topic 2"]
}`;

  const inputParts: any[] = [];
  appendMediaParts(inputParts, files);
  inputParts.push({ type: 'text', text: promptText });

  const response = await createInteractionWithFallback(gemini, {
    input: inputParts,
    response_format: { type: 'text', mime_type: 'application/json' },
  });

  const outputText = response.output_text || '{}';
  const parsed = safeParseJson(outputText, {
    extractedText: '',
    summary: 'Extracted study material ready for exam-quality quiz generation.',
    topics: ['General Concepts'],
  });

  return { status: 200, payload: parsed };
}

export async function processGenerateMCQs(body: any) {
  const {
    materialText = '',
    numQuestions = 10,
    level = 'Easy',
    examType = 'General Academic',
    topicFocus = '',
    customApiKey,
    materialId,
  } = body || {};

  const files = normalizeUploadedFiles(body);

  if (!materialText && files.length === 0) {
    return {
      status: 400,
      payload: { error: 'Please provide study material text or upload files/photos.' },
    };
  }

  const rawAnthropicKey = customApiKey || process.env.ANTHROPIC_API_KEY || '';
  const anthropicKey =
    rawAnthropicKey.trim() &&
    !rawAnthropicKey.includes('MY_') &&
    rawAnthropicKey.startsWith('sk-ant-')
      ? rawAnthropicKey.trim()
      : null;
  const gemini = getGeminiClient();

  if (!anthropicKey && !gemini) {
    return {
      status: 500,
      payload: {
        error: 'No valid AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
      },
    };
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

  const totalToGenerate = Math.min(Math.max(Number(numQuestions) || 5, 5), 20);
  const chunkSizes: number[] =
    totalToGenerate <= 10
      ? [totalToGenerate]
      : [Math.ceil(totalToGenerate / 2), Math.floor(totalToGenerate / 2)];

  const generateChunk = async (chunkSize: number, chunkIndex: number): Promise<any[]> => {
    const prompt = `You are a senior exam paper setter. Using ONLY the provided study material${
      files.length > 1 ? ` (across all ${files.length} attached images/pages)` : ''
    }, write ${chunkSize} accurate MCQs at "${level}" difficulty (${levelGuidance}) in "${examType}" style.${
      topicFocus ? ` Focus on: ${topicFocus}.` : ''
    }${
      chunkSizes.length > 1
        ? ` (Part ${chunkIndex + 1}/${chunkSizes.length}: ${
            chunkIndex === 0 ? 'cover first half of concepts' : 'cover remaining distinct concepts'
          }.)`
        : ''
    }

RULES FOR SPEED & PRECISION:
- Match "${level}" difficulty strictly; cover distinct concepts evenly across all pages/text.
- 4 options (A-D), EXACTLY 1 unambiguously correct answer; randomize correct letter; never use "All/None of the above".
- Keep "explanation" crisp (1 short sentence), each "why_others_wrong" entry under 12 words, and "exam_tip" under 12 words.

Return ONLY valid JSON array:
[{"question":"","type":"conceptual","level":"${level === 'Mixed' ? 'Difficult' : level}","options":{"A":"","B":"","C":"","D":""},"correct":"A","explanation":"","why_others_wrong":{"A":"","B":"","C":"","D":""},"exam_tip":"","topic":""}]

STUDY MATERIAL:
${hasRichText ? materialText.slice(0, 20000) : `See ${files.length} attached image/document file(s)`}`;

    const runGeneration = async (): Promise<any[]> => {
      let resultText = '';
      if (anthropicKey) {
        resultText = await withRetry(() =>
          callClaudeAPI({
            userPrompt: prompt,
            apiKey: anthropicKey,
            files: hasRichText ? [] : files,
          })
        );
      } else if (gemini) {
        const inputItems: any[] = [];
        if (!hasRichText && files.length > 0) {
          appendMediaParts(inputItems, files);
        }
        inputItems.push({ type: 'text', text: prompt });

        const interaction = await createInteractionWithFallback(gemini, {
          input: inputItems,
          response_format: { type: 'text', mime_type: 'application/json' },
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
    materialId: materialId || 'temp_material',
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

  return { status: 200, payload: { mcqs: formatted } };
}

export async function processGenerateFlashcards(body: any) {
  const {
    materialText = '',
    count = 10,
    topicFocus = '',
    materialTitle = '',
    customApiKey,
    userId,
    materialId,
  } = body || {};

  const files = normalizeUploadedFiles(body);

  if (!materialText && files.length === 0) {
    return {
      status: 400,
      payload: { error: 'Please provide study material text or upload files/photos.' },
    };
  }

  const rawAnthropicKey = customApiKey || process.env.ANTHROPIC_API_KEY || '';
  const anthropicKey =
    rawAnthropicKey.trim() &&
    !rawAnthropicKey.includes('MY_') &&
    rawAnthropicKey.startsWith('sk-ant-')
      ? rawAnthropicKey.trim()
      : null;
  const gemini = getGeminiClient();

  if (!anthropicKey && !gemini) {
    return {
      status: 500,
      payload: {
        error: 'No valid AI provider configured. Ensure GEMINI_API_KEY is available in Settings > Secrets.',
      },
    };
  }

  const cardCount = Math.min(Math.max(Number(count) || 8, 4), 25);
  const hasRichText = Boolean(materialText && materialText.trim().length >= 40);

  const flashcardPrompt = `You are an expert tutor making flashcards for exam revision. From the provided material${
    files.length > 1 ? ` (across all ${files.length} attached images/pages)` : ''
  }, create ${cardCount} high-yield flashcards.${topicFocus ? ` Focus on: ${topicFocus}.` : ''}

Rules:
- one clear idea per card, distributed evenly across the material
- front is a crisp question, term, or cue
- back is a concise answer plus a short memory trick (1-2 sentences max)
- prioritize definitions, formulas, dates, cause-effect, comparisons, and exceptions
- use only the given material

Return ONLY valid JSON array:
[{"front":"","back":"","topic":"","tag":"definition"}]
Allowed tags: "definition" | "formula" | "date" | "concept" | "comparison" | "exception"

STUDY MATERIAL:
${hasRichText ? materialText.slice(0, 26000) : `See ${files.length} attached image/document file(s)`}`;

  let resultText = '';
  if (anthropicKey) {
    resultText = await withRetry(() =>
      callClaudeAPI({
        userPrompt: flashcardPrompt,
        apiKey: anthropicKey,
        files: hasRichText ? [] : files,
      })
    );
  } else if (gemini) {
    const inputItems: any[] = [];
    if (!hasRichText && files.length > 0) {
      appendMediaParts(inputItems, files);
    }
    inputItems.push({ type: 'text', text: flashcardPrompt });

    const response = await createInteractionWithFallback(gemini, {
      input: inputItems,
      response_format: { type: 'text', mime_type: 'application/json' },
    });
    resultText = response.output_text || '[]';
  }

  const parsedCards = extractArray(safeParseJson<any>(resultText, []), ['flashcards', 'cards']);
  const validTags = ['definition', 'formula', 'date', 'concept', 'comparison', 'exception'];

  const formattedCards = parsedCards.map((card, idx) => ({
    id: 'fc_' + Date.now().toString(36) + '_' + idx,
    userId: userId || 'user_default',
    materialId: materialId || 'temp_material',
    materialTitle: materialTitle || 'Study Material',
    front: card.front || 'Key Term',
    back: card.back || 'Definition and concept explanation.',
    topic: card.topic || topicFocus || 'Core Concepts',
    tag: validTags.includes(card.tag) ? card.tag : 'concept',
    status: 'learning',
    reviewCount: 0,
    createdAt: new Date().toISOString(),
  }));

  return { status: 200, payload: { flashcards: formattedCards } };
}

export function buildTutorPrompt(body: any) {
  const { messages = [], materialText = '', materialTitle = '', contextQuestion } = body || {};

  const baseSystemPrompt = `You are a patient, friendly exam tutor. Answer using only the student's study material provided below. Explain step by step in simple language, use examples and memory tricks, and point out common exam traps. If the question is not covered by the material, say so, then give a brief general answer clearly marked as outside the material. When the student seems confused, ask one short follow-up question to check understanding. Keep answers concise unless asked for detail.`;

  const materialSection = materialText
    ? `\n\nSTUDENT'S STUDY MATERIAL (${materialTitle || 'Selected Document'}):\n${materialText.slice(0, 15000)}`
    : `\n\n(No specific study material selected. Provide general exam tutoring while maintaining friendly, step-by-step guidance).`;

  const fullSystemPrompt = baseSystemPrompt + materialSection;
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

  return { fullSystemPrompt, promptUserContent };
}
