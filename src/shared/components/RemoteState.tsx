import type { ReactNode } from 'react';
import { Alert, Button, Empty, Skeleton } from 'antd';
import { ApiError } from '@/shared/api/client';
export function RemoteState({
  pending,
  error,
  errorTitle,
  showErrorDetails = true,
  retry,
  children,
}: {
  pending?: boolean;
  error?: unknown;
  errorTitle?: string;
  showErrorDetails?: boolean;
  retry?: () => void;
  children?: ReactNode;
}) {
  if (pending)
    return (
      <div role="status" aria-label="Loading data">
        <Skeleton active />
      </div>
    );
  if (error)
    return (
      <Alert
        role="alert"
        showIcon
        type="error"
        title={
          errorTitle ?? (error instanceof ApiError ? error.message : 'Unable to load this view.')
        }
        description={
          showErrorDetails && error instanceof ApiError ? (
            <span>
              {error.code}
              {error.correlationId && <> · Reference {error.correlationId}</>}
            </span>
          ) : undefined
        }
        action={retry && <Button onClick={retry}>Try again</Button>}
      />
    );
  return <>{children}</>;
}
export function Unavailable({ title, detail }: { title: string; detail: string }) {
  return (
    <section className="surface panel">
      <Empty description={title} />
      <p className="muted">{detail}</p>
    </section>
  );
}
