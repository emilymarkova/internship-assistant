export type LLMProviderId = 'anthropic' | 'openai';

export interface LLMSettings {
  provider: LLMProviderId;
  apiKey: string;
  /** Empty = the provider's default. */
  model: string;
}

export interface LLMRequest {
  system: string;
  user: string;
  /** JSON Schema the reply must satisfy. */
  schema: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface LLMProvider {
  readonly id: LLMProviderId;
  /** Returns the parsed JSON object, or throws LLMError with a message fit to show the user. */
  generateJson(req: LLMRequest): Promise<unknown>;
}

export class LLMError extends Error {}

export const DEFAULT_MODELS: Record<LLMProviderId, string> = { anthropic: 'claude-opus-5-6', openai: 'gpt-5' };
export const defaultLLMSettings = (): LLMSettings => ({ provider: 'anthropic', apiKey: '', model: '' });
