import { AnthropicProvider } from './anthropic';
import { OpenAIProvider } from './openai';
import type { LLMProvider, LLMSettings } from './types';

/** Add a provider: implement LLMProvider, extend LLMProviderId, add a case here. */
export function createLLM(s: LLMSettings): LLMProvider | null {
  if (!s.apiKey.trim()) return null;
  switch (s.provider) {
    case 'anthropic': return new AnthropicProvider(s.apiKey.trim(), s.model.trim());
    case 'openai': return new OpenAIProvider(s.apiKey.trim(), s.model.trim());
  }
}
