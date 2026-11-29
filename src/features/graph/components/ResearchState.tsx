import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Space } from 'antd';
import { useProject } from '@/entities/project';
import { canResearch } from '@/entities/project/types';
import { ApiError } from '@/shared/api/client';
import { RemoteState } from '@/shared/components/RemoteState';

const messages: Record<string, { title: string; description: string }> = {
  INVALID_ASSERTION_RESPONSE: {
    title: 'Scientific review data is unavailable',
    description:
      'The service returned incomplete or conflicting assertion data. Try loading the list again. No curation action has been applied.',
  },
  ACTIVE_BUILD_NOT_FOUND: {
    title: 'No active graph yet',
    description: 'A graph build must finish successfully before this research is available.',
  },
  AI_TIMEOUT: {
    title: 'Research request timed out',
    description:
      'The research service did not respond in time. You can try the same request again.',
  },
  AI_SERVICE_UNAVAILABLE: {
    title: 'Research service unavailable',
    description: 'Research could not be completed. Try again when the service is available.',
  },
  BUILD_VERSION_CONFLICT: {
    title: 'The active graph has changed',
    description: 'Refresh this view and run the research again using the current graph.',
  },
};

export function ResearchState({
  error,
  pending,
  retry,
  children,
}: {
  error?: unknown;
  pending?: boolean;
  retry?: () => void;
  children?: ReactNode;
}) {
  const project = useProject();
  const message = error instanceof ApiError ? messages[error.code] : undefined;
  if (pending || !message)
    return (
      <RemoteState pending={pending} error={error} retry={retry}>
        {children}
      </RemoteState>
    );
  const missingBuild = error instanceof ApiError && error.code === 'ACTIVE_BUILD_NOT_FOUND';
  return (
    <Alert
      role="alert"
      showIcon
      type={missingBuild ? 'info' : 'warning'}
      title={message.title}
      description={
        <>
          <p>{message.description}</p>
          {missingBuild &&
            (project.currentMembership.role === 'OWNER' &&
            canResearch(project, 'GRAPH_BUILD_INITIATE') ? (
              <p>
                <Link to={`/projects/${project.id}/builds`}>Open graph builds</Link>
              </p>
            ) : (
              <p>Ask your Project Owner to prepare an active graph.</p>
            ))}
          {error instanceof ApiError && error.correlationId && (
            <span className="small">Reference {error.correlationId}</span>
          )}
        </>
      }
      action={
        retry && (
          <Space>
            <Button onClick={retry}>Try again</Button>
          </Space>
        )
      }
    />
  );
}
