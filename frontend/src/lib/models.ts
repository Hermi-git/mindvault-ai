import type { ModelProvider } from '@/services/api';

/** "gemini-3.5-flash-lite" is read as "Gemini 3.5 Flash Lite". */
export function modelName(id: string): string {
  return id
    .replace(/^gpt-/, 'GPT\u2011')
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/** The model of a "provider:model" choice. */
export const modelOf = (choice: string) => choice.slice(choice.indexOf(':') + 1);

const optionsOf = ({ id, models }: ModelProvider) => models.map((model) => `${id}:${model}`);

/**
 * The chosen model while it can still be used, otherwise the default: the
 * person's own key first, then what the workspace offers.
 */
export function usableModel(
  providers: ModelProvider[] | undefined,
  chosen: string | null,
): string | null {
  if (!providers) return chosen;
  const options = providers.flatMap(optionsOf);
  if (chosen && options.includes(chosen)) return chosen;
  return providers.filter((p) => p.key_last_four).flatMap(optionsOf)[0] ?? options[0] ?? null;
}
