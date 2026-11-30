import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from 'antd';
import { ApartmentOutlined, AuditOutlined, TeamOutlined } from '@ant-design/icons';
import { flattenDomains } from '@/shared/api/types';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
import { adminApi, adminKeys } from '../api';

export function AdminDashboard() {
  const users = useQuery({
    queryKey: ['admin', 'users', 'overview'],
    queryFn: () => adminApi.users(),
  });
  const domains = useQuery({
    queryKey: [...adminKeys.domains, 'overview'],
    queryFn: adminApi.domains,
  });
  const audit = useQuery({
    queryKey: [...adminKeys.audit, 'overview'],
    queryFn: () => adminApi.audit(),
  });
  const allDomains = flattenDomains(domains.data ?? []);
  return (
    <div className="page-stack admin-dashboard">
      <PageHeading
        title="System dashboard"
        description="A live overview of accounts, research domains and recent administrative activity."
        actions={
          <Button
            onClick={() => {
              void Promise.all([users.refetch(), domains.refetch(), audit.refetch()]);
            }}
            loading={users.isFetching || domains.isFetching || audit.isFetching}
          >
            Refresh overview
          </Button>
        }
      />
      <div className="admin-dashboard-grid">
        <section className="surface admin-dashboard-card">
          <TeamOutlined aria-hidden="true" />
          <h2>Accounts</h2>
          <RemoteState
            pending={users.isPending}
            error={users.error}
            retry={() => void users.refetch()}
          >
            <strong className="admin-dashboard-stat">{users.data?.page.totalElements ?? 0}</strong>
            <span className="muted">current accounts</span>
          </RemoteState>
          <Link to="/admin/users">Manage accounts</Link>
        </section>
        <section className="surface admin-dashboard-card">
          <ApartmentOutlined aria-hidden="true" />
          <h2>Research domains</h2>
          <RemoteState
            pending={domains.isPending}
            error={domains.error}
            retry={() => void domains.refetch()}
          >
            <strong className="admin-dashboard-stat">{allDomains.length}</strong>
            <span className="muted">
              {allDomains.filter((domain) => domain.status === 'ACTIVE').length} active
            </span>
          </RemoteState>
          <Link to="/admin/domains">Open domain catalog</Link>
        </section>
        <section className="surface admin-dashboard-card">
          <AuditOutlined aria-hidden="true" />
          <h2>Audit events</h2>
          <RemoteState
            pending={audit.isPending}
            error={audit.error}
            retry={() => void audit.refetch()}
          >
            <strong className="admin-dashboard-stat">{audit.data?.totalElements ?? 0}</strong>
            <span className="muted">recorded events</span>
          </RemoteState>
          <Link to="/admin/audit">View audit log</Link>
        </section>
      </div>
      <section className="surface panel">
        <div className="section-heading">
          <div>
            <h2>Recent administrative activity</h2>
            <p className="muted">Latest events recorded by the server.</p>
          </div>
          <Link to="/admin/audit">All events</Link>
        </div>
        <RemoteState
          pending={audit.isPending}
          error={audit.error}
          retry={() => void audit.refetch()}
        >
          {audit.data?.items.length ? (
            <ul className="admin-activity-list">
              {audit.data.items.slice(0, 5).map((event) => (
                <li key={event.id}>
                  <span>{displayLabel(event.action)}</span>
                  <time dateTime={event.createdAt}>{displayDate(event.createdAt)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No administrative activity has been recorded yet.</p>
          )}
        </RemoteState>
      </section>
    </div>
  );
}
