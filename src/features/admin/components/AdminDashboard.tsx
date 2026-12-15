import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Progress, Tag } from 'antd';
import {
  ApartmentOutlined,
  AuditOutlined,
  BookOutlined,
  ClockCircleOutlined,
  DatabaseOutlined,
  ExclamationCircleOutlined,
  ReloadOutlined,
  RightOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { flattenDomains } from '@/shared/api/types';
import { PageHeading } from '@/shared/components/PageHeading';
import { RemoteState } from '@/shared/components/RemoteState';
import { displayDate, displayLabel } from '@/shared/lib/presentation';
import { adminApi, adminKeys } from '../api';

export function AdminDashboard() {
  const overview = useQuery({ queryKey: adminKeys.overview, queryFn: adminApi.overview });
  const domains = useQuery({ queryKey: adminKeys.domains, queryFn: adminApi.domains });
  const audit = useQuery({ queryKey: adminKeys.audit, queryFn: () => adminApi.audit() });
  const domainList = flattenDomains(domains.data ?? []);
  const activeDomains = domainList.filter((domain) => domain.status === 'ACTIVE').length;
  const data = overview.data;
  const attention =
    (data?.suspendedAccounts ?? 0) +
    (data?.failedJobsLast7Days ?? 0) +
    (data?.papersWithoutAbstract ?? 0);

  return (
    <div className="page-stack admin-dashboard admin-command-center">
      <PageHeading
        title="Platform overview"
        description="Accounts, research activity, processing health, and recent changes across SciGraph."
        actions={
          <Button
            icon={<ReloadOutlined />}
            loading={overview.isFetching || domains.isFetching || audit.isFetching}
            onClick={() =>
              void Promise.all([overview.refetch(), domains.refetch(), audit.refetch()])
            }
          >
            Refresh data
          </Button>
        }
      />
      <RemoteState
        pending={overview.isPending}
        error={overview.error}
        retry={() => void overview.refetch()}
      >
        {data && (
          <>
            <section className="admin-kpi-grid" aria-label="Platform metrics">
              <Metric
                icon={<TeamOutlined />}
                label="Accounts"
                value={data.accounts}
                detail={`${data.activeAccounts} active`}
                to="/admin/users"
              />
              <Metric
                icon={<ApartmentOutlined />}
                label="Projects"
                value={data.projects}
                detail={`${data.activeProjects} active`}
              />
              <Metric
                icon={<BookOutlined />}
                label="Papers"
                value={data.papers}
                detail="Across all projects"
              />
              <Metric
                icon={<DatabaseOutlined />}
                label="Graph builds"
                value={data.builds}
                detail={`${data.activeBuilds} active graphs`}
              />
            </section>
            <div className="admin-operations-grid">
              <section className="surface panel admin-operations-panel">
                <div className="section-heading">
                  <div>
                    <h2>Needs attention</h2>
                    <p className="muted">Operational items worth reviewing.</p>
                  </div>
                  <Tag color={attention ? 'orange' : 'green'}>
                    {attention ? `${attention} items` : 'All clear'}
                  </Tag>
                </div>
                <div className="admin-health-list">
                  <HealthRow
                    icon={<ExclamationCircleOutlined />}
                    label="Failed graph jobs, last 7 days"
                    value={data.failedJobsLast7Days}
                    hint="Check the affected project build logs."
                  />
                  <HealthRow
                    icon={<TeamOutlined />}
                    label="Suspended accounts"
                    value={data.suspendedAccounts}
                    hint="Review access and restoration requests."
                    to="/admin/users"
                  />
                  <HealthRow
                    icon={<BookOutlined />}
                    label="Papers without abstracts"
                    value={data.papersWithoutAbstract}
                    hint="Metadata may need enrichment by project owners."
                  />
                  <HealthRow
                    icon={<ClockCircleOutlined />}
                    label="Queued or running graph jobs"
                    value={data.runningJobs}
                    hint="Processing now across all projects."
                  />
                </div>
              </section>
              <section className="surface panel admin-operations-panel">
                <div className="section-heading">
                  <div>
                    <h2>Research catalog</h2>
                    <p className="muted">Coverage and configuration for new projects.</p>
                  </div>
                  <Link to="/admin/domains">
                    Manage domains <RightOutlined />
                  </Link>
                </div>
                <RemoteState
                  pending={domains.isPending}
                  error={domains.error}
                  retry={() => void domains.refetch()}
                >
                  <div className="admin-catalog-count">
                    <strong>{activeDomains}</strong>
                    <span>active domains of {domainList.length}</span>
                  </div>
                  <Progress
                    percent={
                      domainList.length ? Math.round((activeDomains / domainList.length) * 100) : 0
                    }
                    showInfo={false}
                  />
                  <p className="muted">
                    Keep domain definitions and published ontology releases current so project
                    owners can build usable graphs.
                  </p>
                </RemoteState>
                <div className="admin-shortcuts">
                  <Link to="/admin/users">
                    <TeamOutlined /> Account management
                  </Link>
                  <Link to="/admin/domains">
                    <ApartmentOutlined /> Domain catalog
                  </Link>
                  <Link to="/admin/audit">
                    <AuditOutlined /> Audit trail
                  </Link>
                </div>
              </section>
            </div>
          </>
        )}
      </RemoteState>
      <section className="surface panel admin-activity-panel">
        <div className="section-heading">
          <div>
            <h2>Recent administrative activity</h2>
            <p className="muted">Latest account and catalog changes recorded by the server.</p>
          </div>
          <Link to="/admin/audit">
            View audit trail <RightOutlined />
          </Link>
        </div>
        <RemoteState
          pending={audit.isPending}
          error={audit.error}
          retry={() => void audit.refetch()}
        >
          {audit.data?.items.length ? (
            <ul className="admin-activity-list">
              {audit.data.items.slice(0, 8).map((event) => (
                <li key={event.id}>
                  <span>
                    <strong>{displayLabel(event.action)}</strong>
                    {event.reason && <small>{event.reason}</small>}
                  </span>
                  <time dateTime={event.createdAt}>{displayDate(event.createdAt)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No administrative activity recorded yet.</p>
          )}
        </RemoteState>
      </section>
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  detail,
  to,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  detail: string;
  to?: string;
}) {
  return (
    <div className="surface admin-kpi-card">
      <span className="admin-kpi-icon">{icon}</span>
      <span>{label}</span>
      <strong>{value.toLocaleString()}</strong>
      <small>{detail}</small>
      {to && (
        <Link to={to}>
          Review <RightOutlined />
        </Link>
      )}
    </div>
  );
}

function HealthRow({
  icon,
  label,
  value,
  hint,
  to,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  hint: string;
  to?: string;
}) {
  return (
    <div className="admin-health-row">
      <span className="admin-health-icon">{icon}</span>
      <div>
        <strong>{label}</strong>
        <small>{hint}</small>
      </div>
      {to ? (
        <Link to={to}>
          {value} <RightOutlined />
        </Link>
      ) : (
        <b>{value}</b>
      )}
    </div>
  );
}
