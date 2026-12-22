import Anthropic from '@anthropic-ai/sdk';
import { DEFAULT_MODELS, LLMError, type LLMProvider, type LLMRequest } from './types';

/** Models that accept the server-side `fallbacks` parameter. */
const SUPPORTS_FALLBACKS = /^claude-(opus-5(-5|-6)?|sonnet-5-(5|6)|fable-5-(1|2))$/;

export class AnthropicProvider implements LLMProvider {
  readonly id = 'anthropic';
  private client: Anthropic;
  private model: string;

  constructor(apiKey: string, model: string) {
    // The key is the user's own, typed in by them and kept on their device; there is no
    // server in this project to hold it. Never ship a key in the bundle.
    this.client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
    this.model = model || DEFAULT_MODELS.anthropic;
  }

  async generateJson({ system, user, schema, signal }: LLMRequest): Promise<unknown> {
    let msg: Anthropic.Beta.BetaMessage;
    try {
      msg = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 16000,
        system,
        messages: [{ role: 'user', content: user }],
        output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
        // If a safety classifier declines, the API retries on a suitable model in the same call.
        ...(SUPPORTS_FALLBACKS.test(this.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      }, { signal });
    } catch (e) {
      if (e instanceof Anthropic.APIUserAbortError) throw new LLMError('Cancelled');
      if (e instanceof Anthropic.AuthenticationError) throw new LLMError('Claude rejected the API key. Check it in Settings.');
      if (e instanceof Anthropic.PermissionDeniedError) throw new LLMError('This API key cannot use that model.');
      if (e instanceof Anthropic.NotFoundError) throw new LLMError(`Claude does not recognize the model "${this.model}".`);
      if (e instanceof Anthropic.RateLimitError) throw new LLMError('Claude rate limit reached. Try again in a minute.');
      if (e instanceof Anthropic.APIConnectionError) throw new LLMError('Could not reach the Claude API.');
      if (e instanceof Anthropic.APIError) throw new LLMError(`Claude API error: ${e.message}`);
      throw e;
    }
    if (msg.stop_reason === 'refusal') throw new LLMError('Claude declined to draft this one.');
    if (msg.stop_reason !== 'end_turn') throw new LLMError(`Claude stopped early (${msg.stop_reason}). Try again.`);
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    try {
      return JSON.parse(text);
    } catch {
      throw new LLMError('Claude returned an unreadable reply. Try again.');
    }
  }
}
