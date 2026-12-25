'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowUp,
  AtSign,
  Check,
  Cpu,
  FileText,
  KeyRound,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { ModelMenu } from '@/components/features/models/ModelMenu';
import { Button } from '@/components/ui/button';
import { Menu, MenuChoice, MenuChoices, MenuContent, MenuTrigger } from '@/components/ui/menu';
import { useModels } from '@/hooks/useModels';
import { modelName, modelOf } from '@/lib/models';
import { documentApi, type VaultDocument } from '@/services/api';
import { useUiStore, type Style } from '@/stores/uiStore';

export const STYLES: Record<Style, { label: string; hint: string }> = {
  balanced: { label: 'Balanced', hint: 'As long as it needs to be' },
  brief: { label: 'Brief', hint: 'One or two sentences' },
  detailed: { label: 'Detailed', hint: 'Every relevant passage, with exceptions' },
  steps: { label: 'Steps', hint: 'A numbered list, in order' },
};
const MAX_SCOPE = 20;

interface ComposerProps {
  label: string;
  autoFocus?: boolean;
  onAsk: (question: string) => void;
  /** Given while an answer is being written. */
  onStop?: () => void;
}

export function Composer({ label, autoFocus, onAsk, onStop }: ComposerProps) {
  const { scope, style, set } = useUiStore();
  const { data: models, model } = useModels();
  const [text, setText] = useState('');
  const [mention, setMention] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const question = text.trim();

  const found = useQuery({
    queryKey: ['documents', 'mention', mention],
    queryFn: () =>
      documentApi.list({ status: 'ready', title: mention || undefined, page_size: 6 }),
    enabled: mention !== null,
    placeholderData: keepPreviousData,
  });
  const choices = (found.data?.items ?? []).filter((d) => !scope.some((s) => s.id === d.id));
  const choosing = mention !== null && scope.length < MAX_SCOPE;

  /** "@pol" just before the cursor asks for files whose name has "pol". */
  const readMention = (area: HTMLTextAreaElement) => {
    const before = area.value.slice(0, area.selectionStart);
    setMention(before.match(/(?:^|\s)@([^@\n]{0,40})$/)?.[1] ?? null);
    setActive(0);
  };

  const choose = (document: VaultDocument) => {
    const at = box.current?.selectionStart ?? text.length;
    set({ scope: [...scope, { id: document.id, title: document.title }] });
    setText(text.slice(0, at).replace(/@[^@\n]*$/, '') + text.slice(at));
    setMention(null);
    box.current?.focus();
  };

  const send = () => {
    if (!question || onStop) return;
    onAsk(question);
    setText('');
    setMention(null);
  };

  return (
    <form
      className="relative rounded-xl border border-input bg-card transition-colors duration-200 focus-within:border-primary"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {choosing && (
        <div
          id={listId}
          role="listbox"
          aria-label="Files to answer from"
          className="absolute inset-x-0 bottom-full z-20 mb-2 rounded-xl border bg-card p-1.5 text-sm shadow-[0_4px_12px_rgba(0,0,0,0.1)]"
        >
          <p aria-hidden className="px-2.5 py-1 text-xs font-medium text-muted-foreground">
            Answer only from
          </p>
          {choices.map((document, index) => (
            <div
              key={document.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onPointerMove={() => setActive(index)}
              // Before the text box loses focus.
              onPointerDown={(event) => {
                event.preventDefault();
                choose(document);
              }}
              className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 aria-selected:bg-secondary pointer-coarse:min-h-11"
            >
              <FileText size={15} aria-hidden className="shrink-0 text-muted-foreground" />
              <span className="truncate">{document.title}</span>
            </div>
          ))}
          {!choices.length && (
            <p className="px-2.5 py-2 text-muted-foreground">
              {found.isPending ? 'Looking…' : 'No ready file has that name.'}
            </p>
          )}
        </div>
      )}

      {scope.length > 0 && (
        <ul aria-label="Answering only from" className="flex flex-wrap gap-1.5 px-3 pt-3">
          {scope.map((document) => (
            <li
              key={document.id}
              className="flex h-7 max-w-full items-center gap-1.5 rounded-full bg-peach pr-1 pl-3 text-sm"
            >
              <span className="truncate">{document.title}</span>
              <button
                type="button"
                aria-label={`Stop limiting to ${document.title}`}
                onClick={() => set({ scope: scope.filter((d) => d.id !== document.id) })}
                className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-black/10"
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <textarea
        ref={box}
        data-composer
        aria-label={label}
        aria-expanded={choosing}
        aria-controls={choosing ? listId : undefined}
        aria-activedescendant={choosing && choices.length ? `${listId}-${active}` : undefined}
        role="combobox"
        placeholder={label}
        rows={1}
        maxLength={10000}
        autoFocus={autoFocus}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          readMention(event.target);
        }}
        onClick={(event) => readMention(event.currentTarget)}
        onBlur={() => setMention(null)}
        onKeyDown={(event) => {
          if (choosing && choices.length) {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (step) {
              event.preventDefault();
              setActive((active + step + choices.length) % choices.length);
              return;
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
              event.preventDefault();
              choose(choices[active]);
              return;
            }
          }
          if (event.key === 'Escape') setMention(null);
          // Enter sends, unless it is choosing a suggestion in an input method.
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send();
          }
        }}
        className="block field-sizing-content max-h-48 min-h-13 w-full resize-none bg-transparent px-4 pt-3.5 pb-1.5 text-base leading-6 outline-none placeholder:text-muted-foreground"
      />

      <div className="flex items-center gap-1 p-2">
        <Button
          type="button"
          variant="ghost"
          className="text-muted-foreground"
          onClick={() => {
            const area = box.current;
            if (!area) return;
            const spaced = !text || /\s$/.test(text) ? '@' : ' @';
            setText(text + spaced);
            setMention('');
            setActive(0);
            area.focus();
          }}
        >
          <AtSign aria-hidden />
          Files
        </Button>
        <Menu>
          <MenuTrigger asChild>
            <Button type="button" variant="ghost" className="text-muted-foreground">
              <SlidersHorizontal aria-hidden />
              <span className="sr-only">Answer style: </span>
              <span className="max-sm:sr-only">{STYLES[style].label}</span>
            </Button>
          </MenuTrigger>
          <MenuContent align="start">
            <MenuChoices
              value={style}
              onValueChange={(value) => set({ style: value as Style })}
            >
              {Object.entries(STYLES).map(([value, { label: name, hint }]) => (
                <MenuChoice key={value} value={value}>
                  <span className="flex-1">
                    <span className="block font-medium">{name}</span>
                    <span className="block text-xs text-muted-foreground">{hint}</span>
                  </span>
                  {value === style && <Check aria-hidden />}
                </MenuChoice>
              ))}
            </MenuChoices>
          </MenuContent>
        </Menu>
        {models && !model ? (
          <Button
            type="button"
            variant="ghost"
            className="text-secondary-foreground"
            onClick={() => set({ panel: 'keys' })}
          >
            <KeyRound aria-hidden />
            Add an AI key
          </Button>
        ) : (
          <ModelMenu value={model} onPick={(choice) => set({ model: choice })}>
            <Button
              type="button"
              variant="ghost"
              className="min-w-0 shrink text-muted-foreground"
            >
              <Cpu aria-hidden />
              <span className="sr-only">Model: </span>
              <span className="truncate">{model ? modelName(modelOf(model)) : 'Model'}</span>
            </Button>
          </ModelMenu>
        )}
        {onStop ? (
          <Button type="button" variant="outline" className="ml-auto" onClick={onStop}>
            <Square aria-hidden fill="currentColor" className="size-3!" />
            Stop
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            className="ml-auto"
            aria-label="Ask"
            disabled={!question}
          >
            <ArrowUp />
          </Button>
        )}
      </div>
    </form>
  );
}
