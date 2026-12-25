'use client';

import { useMutation } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorNotice } from '@/components/ui/feedback';
import { Field } from '@/components/ui/field';
import { useAuth } from '@/hooks/useAuth';
import { authApi, errorMessage } from '@/services/api';

export function TwoStepSetup({ enabled }: { enabled: boolean }) {
  const { retry: reloadProfile } = useAuth();
  const [code, setCode] = useState('');
  const enroll = useMutation({ mutationFn: authApi.enrollMfa });
  const enable = useMutation({
    mutationFn: () => authApi.enableMfa(code),
    onSuccess: () => reloadProfile(),
  });

  if (enabled) {
    return <p>On. Signing in asks for a code from your authenticator app.</p>;
  }
  if (!enroll.data) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-muted-foreground">
          Ask for a code from an authenticator app each time you sign in, as well as your
          password.
        </p>
        {enroll.isError && <ErrorNotice message={errorMessage(enroll.error)} />}
        <Button variant="outline" disabled={enroll.isPending} onClick={() => enroll.mutate()}>
          Set it up
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      <div className="self-start rounded-lg border bg-white p-3">
        <QRCodeSVG
          value={enroll.data.provisioning_uri}
          size={168}
          title="QR code for your authenticator app"
        />
      </div>
      <form
        className="flex min-w-0 flex-1 flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          enable.mutate();
        }}
      >
        <p>
          Scan this with your authenticator app, or type this key into it:{' '}
          <code className="font-mono text-sm break-all">{enroll.data.secret}</code>
        </p>
        <Field
          label="The 6-digit code it shows"
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          title="The 6 digits shown in your app"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
        />
        {enable.isError && <ErrorNotice message={errorMessage(enable.error)} />}
        <Button type="submit" className="self-start" disabled={enable.isPending}>
          Turn it on
        </Button>
      </form>
    </div>
  );
}
