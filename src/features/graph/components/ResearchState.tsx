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
    title: 'A newer graph build is now active',
    description:
      'This conversation is still preserved, but new questions must use the current active graph.',
  },
};

export interface BuildConflictContext {
  previousBuildNumber?: number;
  activeBuildNumber?: number;
  continuing?: boolean;
  onContinue?: () => void;
}

export function ResearchState({
  error,
  pending,
  retry,
  buildConflict,
  children,
}: {
  error?: unknown;
  pending?: boolean;
  retry?: () => void;
  buildConflict?: BuildConflictContext;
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
  const changedBuild = error instanceof ApiError && error.code === 'BUILD_VERSION_CONFLICT';
  const previousBuild = buildConflict?.previousBuildNumber;
  const activeBuild = buildConflict?.activeBuildNumber;
  return (
    <Alert
      className={changedBuild ? 'chat-build-change-alert' : undefined}
      role="alert"
      showIcon
      type={missingBuild ? 'info' : 'warning'}
      title={message.title}
      description={
        <div className={changedBuild ? 'chat-build-change-copy' : undefined}>
          {changedBuild ? (
            <>
              <span>
                {previousBuild
                  ? `This chat is linked to Graph build ${previousBuild}, which is now read-only.`
                  : message.description}
              </span>
              <span>
                {activeBuild
                  ? `Continue with Graph build ${activeBuild} to use its latest evidence.`
                  : 'Continue with the active graph to use the latest evidence.'}
              </span>
            </>
          ) : (
            <p>{message.description}</p>
          )}
          {missingBuild &&
            (project.currentMembership.role === 'OWNER' &&
            canResearch(project, 'GRAPH_BUILD_INITIATE') ? (
              <p>
                <Link to={`/projects/${project.id}/builds`}>Open graph builds</Link>
              </p>
            ) : (
              <p>Ask your Project Owner to prepare an active graph.</p>
            ))}
          {!changedBuild && error instanceof ApiError && error.correlationId && (
            <span className="small">Reference {error.correlationId}</span>
          )}
        </div>
      }
      action={
        changedBuild && buildConflict?.onContinue ? (
          <Button
            type="primary"
            loading={buildConflict.continuing}
            onClick={buildConflict.onContinue}
          >
            {activeBuild ? `Continue with Build ${activeBuild}` : 'Continue with active graph'}
          </Button>
        ) : retry ? (
          <Space>
            <Button onClick={retry}>Try again</Button>
          </Space>
        ) : null
      }
    />
  );
}
