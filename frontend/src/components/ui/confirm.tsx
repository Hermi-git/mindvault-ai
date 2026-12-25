'use client';

import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type ComponentProps } from 'react';
import { errorMessage } from '@/services/api';
import { Button } from './button';
import { ErrorNotice } from './feedback';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  text: string;
  /** What the confirming button says, for example "Delete document". */
  confirm: string;
  onConfirm: () => Promise<unknown>;
}

type ConfirmButtonProps = ComponentProps<typeof Button> &
  Omit<ConfirmDialogProps, 'open' | 'onClose'>;

/** A button that asks before doing something that can't be undone. */
export function ConfirmButton({
  title,
  text,
  confirm,
  onConfirm,
  ...button
}: ConfirmButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" {...button} onClick={() => setOpen(true)} />
      <ConfirmDialog
        {...{ open, title, text, confirm, onConfirm }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  text,
  confirm,
  onConfirm,
}: ConfirmDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const action = useMutation({ mutationFn: onConfirm, onSuccess: onClose });
  const { reset } = action;

  useEffect(() => {
    if (open) {
      reset();
      dialog.current?.showModal();
    } else {
      dialog.current?.close();
    }
  }, [open, reset]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border bg-card p-6 text-base text-foreground backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4 text-left whitespace-normal">
        <h2 id={titleId} className="text-[22px] leading-tight break-words">
          {title}
        </h2>
        <p className="text-muted-foreground">{text}</p>
        {action.isError && <ErrorNotice message={errorMessage(action.error)} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={action.isPending} onClick={() => action.mutate()}>
            {confirm}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
