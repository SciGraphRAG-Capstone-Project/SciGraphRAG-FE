import { Component, Suspense, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Button, Result, Skeleton, Space } from 'antd';
import { useRouteReady } from './route-focus';

function RouteReady() {
  useRouteReady();
  return null;
}

function RouteFailure() {
  const { pathname } = useLocation();
  useRouteReady(true);
  return (
    <div role="alert">
      <Result
        status="error"
        title="This page could not be opened"
        subTitle="Reload the page to try again. Your other screens are still available."
        extra={
          <Space wrap>
            <Button type="primary" onClick={() => window.location.reload()}>
              Reload page
            </Button>
            {pathname !== '/workspace' && <Link to="/workspace">Back to workspace</Link>}
          </Space>
        }
      />
    </div>
  );
}

class PageErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <RouteFailure /> : this.props.children;
  }
}

export function RouteContent() {
  const { pathname } = useLocation();
  return (
    <PageErrorBoundary key={pathname}>
      <Suspense
        fallback={
          <div className="surface route-loading" role="status" aria-label="Loading screen">
            <Skeleton active paragraph={{ rows: 7 }} />
          </div>
        }
      >
        <RouteReady />
        <Outlet />
      </Suspense>
    </PageErrorBoundary>
  );
}
