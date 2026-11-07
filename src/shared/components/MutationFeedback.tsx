import { Alert } from 'antd';
import { RemoteState } from './RemoteState';
export function MutationFeedback({
  error,
  success,
}: {
  error?: unknown;
  success?: string | false;
}) {
  return error ? (
    <RemoteState error={error} />
  ) : success ? (
    <Alert role="status" type="success" showIcon title={success} />
  ) : null;
}
