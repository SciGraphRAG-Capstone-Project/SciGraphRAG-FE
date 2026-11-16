import { Alert } from 'antd';
import { RemoteState } from './RemoteState';
export function MutationFeedback({
  error,
  success,
  errorTitle,
}: {
  error?: unknown;
  success?: string | false;
  errorTitle?: string;
}) {
  return error ? (
    <RemoteState error={error} errorTitle={errorTitle} />
  ) : success ? (
    <Alert role="status" type="success" showIcon title={success} />
  ) : null;
}
