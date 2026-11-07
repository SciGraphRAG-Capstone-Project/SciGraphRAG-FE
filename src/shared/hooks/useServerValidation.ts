import { useEffect } from 'react';
import type { FormInstance } from 'antd';
import { ApiError } from '@/shared/api/client';
// Only declared form fields may receive server validation errors. React renders reasons as text.
export function useServerValidation(
  form: Pick<FormInstance, 'setFields'>,
  error: unknown,
  fields: readonly string[],
) {
  const names = fields.join('|');
  useEffect(() => {
    if (!(error instanceof ApiError) || error.status !== 422) return;
    const allowed = new Set(names.split('|'));
    form.setFields(
      error.details
        .filter((item) => allowed.has(item.field))
        .map((item) => ({ name: item.field, errors: [item.reason] })),
    );
  }, [form, error, names]);
}
