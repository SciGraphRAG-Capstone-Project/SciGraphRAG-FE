import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, Button, Empty, Space } from 'antd';
import { usePreviewProjects } from '@/entities/project';
import { PreviewPage } from '@/shared/components/PreviewPage';
import { routeTitle } from '../router/route-metadata';
import { useRouteReady } from '../router/route-focus';

function EmptyProjectPreview() {
  const { activeProject, selectProject } = usePreviewProjects();
  const { pathname } = useLocation();
  useRouteReady();
  return (
    <PreviewPage
      title={routeTitle(pathname)}
      description={`${activeProject.name} · Your selected project`}
    >
      <section className="surface panel">
        <Empty description="No prepared research examples in this project" />
        <p className="muted">
          The connected graph, source passages, and review examples belong to the Connected
          literature sample project.
        </p>
        <Space wrap>
          <Button type="primary" onClick={() => selectProject('literature')}>
            Open Connected literature sample
          </Button>
          <Link to="/corpora">Organize this project’s collections</Link>
        </Space>
      </section>
    </PreviewPage>
  );
}

export function ProjectPreviewContent({ children }: { children: ReactNode }) {
  const { activeProject } = usePreviewProjects();
  const { pathname } = useLocation();
  const hasScientificFixture =
    /^\/(workspace|papers|graph|saved|curation|communities|discovery|exports|reviews)(\/|$)/.test(
      pathname,
    );
  return activeProject.id !== 'literature' && hasScientificFixture && pathname !== '/papers' ? (
    <EmptyProjectPreview />
  ) : (
    <>
      {activeProject.status === 'Archived' &&
        (hasScientificFixture || /^\/(builds|jobs|corpora)(\/|$)/.test(pathname)) && (
          <Alert
            showIcon
            type="warning"
            title="Archived project · read-only"
            description="Inspect research, evidence, and history. New activity is disabled for this project."
            style={{ marginBottom: 24 }}
          />
        )}
      {children}
    </>
  );
}
