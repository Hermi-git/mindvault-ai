'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmButton } from '@/components/ui/confirm';
import { ErrorNotice, Loading } from '@/components/ui/feedback';
import { Field } from '@/components/ui/field';
import { modelsQuery, useModels } from '@/hooks/useModels';
import { modelName } from '@/lib/models';
import { errorMessage, modelApi, type ModelProvider } from '@/services/api';
import { useUiStore } from '@/stores/uiStore';

/** Where each provider hands out keys. */
const KEY_PAGES: Record<string, { site: string; href: string }> = {
  gemini: { site: 'Google AI Studio', href: 'https://aistudio.google.com/apikey' },
  openai: { site: 'OpenAI', href: 'https://platform.openai.com/api-keys' },
};

/** Every provider, with a place to add or remove the person's own key. */
export function ModelKeys() {
  const { data, error, isPending, refetch } = useModels();
  if (isPending) return <Loading label="Looking for models…" />;
  if (!data)
    return <ErrorNotice message={errorMessage(error)} onRetry={() => void refetch()} />;
  return (
    <div className="flex flex-col gap-5">
      <ul className="divide-y">
        {data.providers
          .filter(({ id }) => KEY_PAGES[id])
          .map((provider) => (
            <li key={provider.id} className="py-5 first:pt-0 last:pb-0">
              {provider.key_last_four ? (
                <OwnKey provider={provider} />
              ) : (
                <AddKey provider={provider} />
              )}
            </li>
          ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Your keys are stored encrypted, used only for your questions and never shown again. The
        provider you choose receives your question and the passages it is answered from.
      </p>
    </div>
  );
}

function OwnKey({ provider: { id, name, models, key_last_four, problem } }: Props) {
  const queryClient = useQueryClient();
  const toast = useUiStore((state) => state.toast);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-base font-semibold">{name}</h3>
        <p className="text-sm text-muted-foreground">
          Your key ending in <span className="font-mono">{key_last_four}</span>
          {models.length > 0 &&
            ` opens ${models.length} ${models.length === 1 ? 'model' : 'models'}`}
        </p>
        {problem && <p className="mt-1 text-sm text-destructive">{problem}</p>}
      </div>
      <ConfirmButton
        variant="outline"
        title={`Remove your ${name} key?`}
        text="MindVault forgets it. To use it again you have to paste it again."
        confirm="Remove key"
        onConfirm={async () => {
          await modelApi.removeKey(id);
          await queryClient.invalidateQueries({ queryKey: modelsQuery.queryKey });
          toast(`Your ${name} key was removed`);
        }}
      >
        Remove
      </ConfirmButton>
    </div>
  );
}

function AddKey({ provider: { id, name, models } }: Props) {
  const queryClient = useQueryClient();
  const { toast, set } = useUiStore();
  const [key, setKey] = useState('');
  const { site, href } = KEY_PAGES[id];
  const save = useMutation({
    mutationFn: async () => {
      await modelApi.saveKey(id, key.trim());
      await queryClient.invalidateQueries({ queryKey: modelsQuery.queryKey });
      return queryClient.ensureQueryData(modelsQuery);
    },
    onSuccess: ({ providers }) => {
      // Someone who adds a key means to use it.
      const first = providers.find((p) => p.id === id)?.models[0];
      if (first) set({ model: `${id}:${first}` });
      toast(first ? `${modelName(first)} answers from now on` : `Your ${name} key was added`);
    },
  });

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div>
        <h3 className="text-base font-semibold">{name}</h3>
        <p className="text-sm text-muted-foreground">
          {models.length > 0
            ? `${models.map(modelName).join(', ')} is ready to use. Your own key opens every ${name} model.`
            : `Add your key to use ${name}.`}{' '}
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-secondary-foreground underline underline-offset-4"
          >
            Get a key from {site}
            <ExternalLink size={13} aria-hidden />
          </a>
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Field
          label={`${name} API key`}
          type="password"
          // Password managers would offer the MindVault password here.
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          spellCheck={false}
          value={key}
          onChange={(event) => setKey(event.target.value)}
          className="min-w-52 flex-1"
        />
        <Button
          type="submit"
          variant="secondary"
          size="lg"
          disabled={key.trim().length < 16 || save.isPending}
        >
          {save.isPending ? 'Checking…' : 'Add key'}
        </Button>
      </div>
      {save.isError && <ErrorNotice message={errorMessage(save.error)} />}
    </form>
  );
}

interface Props {
  provider: ModelProvider;
}
