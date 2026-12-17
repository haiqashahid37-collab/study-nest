import {
  getGeminiClient,
  processExtractContent,
  processGenerateMCQs,
  processGenerateFlashcards,
  buildTutorPrompt,
} from '../../server/aiHandlers.ts';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
    },
  });
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '');

  if (req.method === 'GET' && (path === '/health' || path === '/health/')) {
    return jsonResponse({
      ok: true,
      hasGeminiKey: Boolean(getGeminiClient()),
      platform: 'netlify',
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body' }, 400);
  }

  try {
    if (path === '/extract-content') {
      const result = await processExtractContent(body);
      return jsonResponse(result.payload, result.status);
    }

    if (path === '/generate-mcqs') {
      const result = await processGenerateMCQs(body);
      return jsonResponse(result.payload, result.status);
    }

    if (path === '/generate-flashcards') {
      const result = await processGenerateFlashcards(body);
      return jsonResponse(result.payload, result.status);
    }

    if (path === '/chat-tutor') {
      const rawAnthropicKey = body?.customApiKey || process.env.ANTHROPIC_API_KEY || '';
      const anthropicKey =
        rawAnthropicKey.trim() &&
        !rawAnthropicKey.includes('MY_') &&
        rawAnthropicKey.startsWith('sk-ant-')
          ? rawAnthropicKey.trim()
          : null;
      const gemini = getGeminiClient();

      if (!anthropicKey && !gemini) {
        return jsonResponse(
          { error: 'No valid AI provider configured. Ensure GEMINI_API_KEY is set in Netlify environment variables.' },
          500
        );
      }

      const { fullSystemPrompt, promptUserContent } = buildTutorPrompt(body);
      const encoder = new TextEncoder();

      const stream = new ReadableStream({
        async start(controller) {
          try {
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
                        controller.enqueue(
                          encoder.encode(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`)
                        );
                      }
                    } catch {}
                  }
                }
              }
            } else if (gemini) {
              const geminiStream = await gemini.interactions.create({
                model: 'gemini-3.5-flash-lite',
                input: promptUserContent,
                system_instruction: fullSystemPrompt,
                generation_config: { thinking_level: 'minimal' },
                stream: true,
                store: false,
              });

              for await (const event of geminiStream) {
                if (
                  event.event_type === 'step.delta' &&
                  event.delta?.type === 'text' &&
                  event.delta.text
                ) {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`)
                  );
                }
              }
            }

            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          } catch (err: any) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ error: err?.message || 'Chat stream failed' })}\n\n`)
            );
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      });
    }

    return jsonResponse({ error: 'API endpoint not found' }, 404);
  } catch (err: any) {
    console.error('Netlify API error:', err);
    return jsonResponse({ error: err?.message || 'Internal server error' }, 500);
  }
}
