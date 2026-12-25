'use client';

import { Check, KeyRound } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import {
  Menu,
  MenuChoice,
  MenuChoices,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from '@/components/ui/menu';
import { useModels } from '@/hooks/useModels';
import { modelName } from '@/lib/models';
import { useUiStore } from '@/stores/uiStore';

interface ModelMenuProps {
  value: string | null;
  onPick: (choice: string) => void;
  /** The button that opens the menu. */
  children: React.ReactNode;
}

export function ModelMenu({ value, onPick, children }: ModelMenuProps) {
  const { data } = useModels();
  const setUi = useUiStore((state) => state.set);
  return (
    <Menu>
      <MenuTrigger asChild>{children}</MenuTrigger>
      <MenuContent align="start" className="flex max-h-[min(26rem,60dvh)] w-72 flex-col p-0">
        <MenuChoices
          value={value ?? ''}
          onValueChange={onPick}
          className="min-h-0 flex-1 overflow-y-auto p-1.5"
        >
          {data?.providers.map(({ id, name, models, key_last_four, problem }) => (
            <DropdownMenu.Group key={id} aria-label={name}>
              <p
                aria-hidden
                className="flex justify-between gap-3 px-2.5 pt-2 pb-1 text-xs font-medium text-muted-foreground"
              >
                {name}
                {key_last_four && <span className="font-normal">Your key</span>}
              </p>
              {models.map((model) => (
                <MenuChoice key={model} value={`${id}:${model}`}>
                  <span className="min-w-0 flex-1 truncate">{modelName(model)}</span>
                  {value === `${id}:${model}` && <Check aria-hidden />}
                </MenuChoice>
              ))}
              {problem && <p className="px-2.5 py-1 text-xs text-destructive">{problem}</p>}
              {!models.length && !problem && (
                <p className="px-2.5 py-1 text-muted-foreground">Needs your own key</p>
              )}
            </DropdownMenu.Group>
          ))}
        </MenuChoices>
        <div className="border-t p-1.5">
          <MenuItem onSelect={() => setUi({ panel: 'keys' })}>
            <KeyRound aria-hidden />
            Use your own key
          </MenuItem>
        </div>
      </MenuContent>
    </Menu>
  );
}
