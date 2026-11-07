import { useRef } from 'react';
import { useMutation } from '@tanstack/react-query';
// A failed/uncertain attempt keeps its key for the same payload. Double submits share one request.
export function useCommand<I, O>(
  run: (input: I, key: string) => Promise<O>,
  success?: (output: O, input: I) => void | Promise<void>,
) {
  const attempt = useRef<{ fingerprint: string; key: string; pending?: Promise<O> } | null>(null);
  return useMutation({
    mutationFn: (input: I) => {
      const fingerprint = JSON.stringify(input);
      if (!attempt.current || attempt.current.fingerprint !== fingerprint)
        attempt.current = { fingerprint, key: crypto.randomUUID() };
      const current = attempt.current;
      current.pending ??= run(input, current.key).finally(() => {
        current.pending = undefined;
      });
      return current.pending;
    },
    onSuccess: async (output, input) => {
      attempt.current = null;
      await success?.(output, input);
    },
  });
}
