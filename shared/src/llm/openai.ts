import { DEFAULT_MODELS, LLMError, type LLMProvider, type LLMRequest } from './types';

export class OpenAIProvider implements LLMProvider {
  readonly id = 'openai';
  constructor(private apiKey: string, private model: string) {
    this.model = model || DEFAULT_MODELS.openai;
  }

  async generateJson({ system, user, schema, signal }: LLMRequest): Promise<unknown> {
    let r: Response;
    try {
      r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          response_format: { type: 'json_schema', json_schema: { name: 'draft', strict: true, schema } },
        }),
      });
    } catch {
      throw new LLMError(signal?.aborted ? 'Cancelled' : 'Could not reach the OpenAI API.');
    }
    const body = await r.json().catch(() => null);
    if (r.status === 401) throw new LLMError('OpenAI rejected the API key. Check it in Settings.');
    if (r.status === 429) throw new LLMError('OpenAI rate limit or quota reached.');
    if (!r.ok) throw new LLMError(`OpenAI API error: ${body?.error?.message ?? r.status}`);
    const choice = body?.choices?.[0];
    if (choice?.message?.refusal) throw new LLMError('OpenAI declined to draft this one.');
    if (choice?.finish_reason !== 'stop') throw new LLMError(`OpenAI stopped early (${choice?.finish_reason}).`);
    try {
      return JSON.parse(choice.message.content);
    } catch {
      throw new LLMError('OpenAI returned an unreadable reply. Try again.');
    }
  }
}
