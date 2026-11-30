import { Alert } from 'antd';
import { RemoteState } from './RemoteState';
export function MutationFeedback({
  error,
  success,
  errorTitle,
  showErrorDetails,
}: {
  error?: unknown;
  success?: string | false;
  errorTitle?: string;
  showErrorDetails?: boolean;
}) {
  return error ? (
    <RemoteState
      error={error}
      errorTitle={errorTitle}
      showErrorDetails={showErrorDetails}
    />
  ) : success ? (
    <Alert role="status" type="success" showIcon title={success} />
  ) : null;
}
