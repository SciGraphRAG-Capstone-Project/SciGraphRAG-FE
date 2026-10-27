import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Button, Drawer, Menu, Select, Tag, Tooltip } from 'antd';
import {
  ApartmentOutlined,
  AuditOutlined,
  BookOutlined,
  BulbOutlined,
  ControlOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  StarOutlined,
  SunOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  FolderOpenOutlined,
  DatabaseOutlined,
  DeploymentUnitOutlined,
  CompassOutlined,
  ClusterOutlined,
  DownloadOutlined,
  CreditCardOutlined,
} from '@ant-design/icons';
import { useAppTheme } from '../providers/theme-context';
import { RouteContent } from '../router/RouteContent';
import { focusMainContent } from '../router/route-focus';
import { routeTitle } from '../router/route-metadata';
import { usePreviewProjects } from '@/entities/project';
import { ProjectPreviewContent } from './ProjectPreviewContent';
import { usePreviewProfile } from '@/entities/profile';

function AccountNavigation({
  onNavigate,
}: {
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <nav className="account-shortcuts" aria-label="Account navigation">
      <Link to="/profile" onClick={onNavigate}>
        Your profile
      </Link>
      <Link to="/invitations" onClick={onNavigate}>
        Invitations
      </Link>
      <Link to="/login" onClick={onNavigate}>
        Sign in preview
      </Link>
    </nav>
  );
}

const researchNavigation = [
  { key: '/workspace', label: 'Research workspace', icon: <BulbOutlined /> },
  { key: '/papers', label: 'Paper library', icon: <BookOutlined /> },
  { key: '/graph', label: 'Graph explorer', icon: <ApartmentOutlined /> },
  { key: '/saved', label: 'Saved research', icon: <StarOutlined /> },
  { key: '/projects', label: 'Research projects', icon: <FolderOpenOutlined /> },
  { key: '/corpora', label: 'Paper collections', icon: <DatabaseOutlined /> },
  { key: '/builds', label: 'Graph builds', icon: <DeploymentUnitOutlined /> },
  { key: '/jobs', label: 'Project jobs', icon: <UnorderedListOutlined /> },
  { key: '/communities', label: 'Communities & trends', icon: <ClusterOutlined /> },
  { key: '/discovery', label: 'Hidden connections', icon: <CompassOutlined /> },
  { key: '/exports', label: 'Graph exports', icon: <DownloadOutlined /> },
  { key: '/billing/plans', label: 'Plans & billing', icon: <CreditCardOutlined /> },
];
const roleViews = {
  researcher: { label: 'Researcher', section: 'Research', navigation: researchNavigation },
  curator: {
    label: 'Project curator',
    section: 'Curation',
    navigation: [{ key: '/curation', label: 'Review queue', icon: <AuditOutlined /> }],
  },
  admin: {
    label: 'Admin',
    section: 'Administration',
    navigation: [
      { key: '/admin/users', label: 'User management', icon: <TeamOutlined /> },
      { key: '/admin/monitor', label: 'System monitor', icon: <UnorderedListOutlined /> },
      { key: '/admin/settings', label: 'Settings', icon: <ControlOutlined /> },
      { key: '/admin/plans', label: 'Plan administration', icon: <CreditCardOutlined /> },
      { key: '/admin/subscriptions', label: 'Subscriptions', icon: <CreditCardOutlined /> },
      { key: '/admin/payments', label: 'Payments', icon: <CreditCardOutlined /> },
      { key: '/admin/credits', label: 'Credit adjustments', icon: <ControlOutlined /> },
      { key: '/admin/reconciliation', label: 'Reconciliation', icon: <AuditOutlined /> },
    ],
  },
};
type DemoRole = keyof typeof roleViews;

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileNavigationPending = useRef(false);
  const mobileTrigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (mobileOpen || !mobileTrigger.current) return;
    // Restore focus after Drawer releases its focus trap, including an early Escape
    // before the opening animation has finished.
    if (mobileNavigationPending.current) focusMainContent();
    else mobileTrigger.current.focus({ preventScroll: true });
    mobileNavigationPending.current = false;
  }, [mobileOpen]);
  const { dark, toggleTheme } = useAppTheme();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { projects, activeProject, selectProject } = usePreviewProjects();
  const { profile } = usePreviewProfile();
  const initials = profile.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  function closeAfterNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
      return;
    mobileNavigationPending.current = mobileOpen;
    setMobileOpen(false);
  }
  const role: DemoRole = pathname.startsWith('/admin/')
    ? 'admin'
    : pathname.startsWith('/curation')
      ? 'curator'
      : 'researcher';
  const { navigation, label, section } = roleViews[role];
  const activeKey =
    role === 'curator'
      ? '/curation'
      : pathname.startsWith('/billing/')
        ? '/billing/plans'
        : pathname.startsWith('/projects/')
          ? '/projects'
          : pathname.startsWith('/papers/')
            ? '/papers'
            : pathname.startsWith('/builds/')
              ? '/builds'
              : pathname;
  const menu = (
    <Menu
      mode="inline"
      aria-label={`${section} navigation`}
      selectedKeys={[activeKey]}
      inlineCollapsed={collapsed && !mobileOpen}
      onClick={({ key, domEvent }) => {
        // Native links retain their browser behavior, including opening a new tab.
        if (domEvent.target instanceof Element && domEvent.target.closest('a')) return;
        if (domEvent.ctrlKey || domEvent.metaKey || domEvent.altKey || domEvent.shiftKey) return;
        if ('button' in domEvent && domEvent.button !== 0) return;
        mobileNavigationPending.current = mobileOpen;
        setMobileOpen(false);
        navigate(key);
      }}
      items={navigation.map((item) => ({
        ...item,
        label: (
          <NavLink to={item.key} onClick={closeAfterNavigation}>
            {item.label}
          </NavLink>
        ),
      }))}
    />
  );
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside
        className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}
        aria-label="Application sidebar"
      >
        <NavLink to={navigation[0].key} className="brand" aria-label="SciGraph home">
          <img src="/favicon.svg" width="34" height="34" alt="" />
          {!collapsed && (
            <span>
              SciGraph<span className="brand-dot">.</span>
            </span>
          )}
        </NavLink>
        <div className="project-label">
          <span className="project-symbol">
            {role === 'admin' ? <ControlOutlined /> : <BookOutlined />}
          </span>
          {!collapsed && (
            <div>
              <strong>{role === 'admin' ? 'SciGraph platform' : activeProject.name}</strong>
              <span>
                {role === 'admin' ? 'Administration preview' : 'Sample research collection'}
              </span>
            </div>
          )}
        </div>
        {!collapsed && <div className="nav-eyebrow">{section.toUpperCase()}</div>}
        {menu}
        <div className="sidebar-bottom">
          {!collapsed && (
            <>
              <div className="sidebar-note">
                <span className="eyebrow">
                  {role === 'admin' ? 'PLATFORM OVERVIEW' : 'FOLLOW THE EVIDENCE'}
                </span>
                <p>
                  {role === 'admin'
                    ? 'Manage accounts and inspect processing.'
                    : 'Every connection starts with a source.'}
                </p>
              </div>
              <div className="preview-note">
                <span className="status-dot" /> {label} preview
              </div>
              <AccountNavigation />
            </>
          )}
        </div>
      </aside>
      <Drawer
        title="SciGraph"
        destroyOnHidden
        placement="left"
        open={mobileOpen}
        focusable={{ focusTriggerAfterClose: false }}
        onClose={() => setMobileOpen(false)}
        styles={{ body: { padding: 12 } }}
      >
        {menu}
        <AccountNavigation onNavigate={closeAfterNavigation} />
      </Drawer>
      <div className={`app-body ${collapsed ? 'is-expanded' : ''}`}>
        <header className="topbar">
          <div className="topbar-leading">
            <Button
              className="desktop-control"
              type="text"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed((value) => !value)}
            />
            <Button
              className="mobile-control"
              type="text"
              aria-label="Open navigation"
              icon={<MenuOutlined />}
              onClick={(event) => {
                mobileTrigger.current = event.currentTarget;
                setMobileOpen(true);
              }}
            />
            <span className="breadcrumbs">
              {section} <span>/</span> <strong>{routeTitle(pathname)}</strong>
            </span>
          </div>
          <div className="topbar-actions">
            {role !== 'admin' && (
              <Select
                className="account-project-select"
                aria-label="Selected project"
                value={activeProject.id}
                onChange={(id: string) => {
                  selectProject(id);
                  navigate(`/projects/${id}`);
                }}
                options={projects.map((project) => ({ value: project.id, label: project.name }))}
              />
            )}
            <Link to="/profile" aria-label="Your profile">
              {initials}
            </Link>
            <Tag className="preview-tag">Design preview</Tag>
            <Select
              className="demo-role-select"
              aria-label="Demo role"
              value={role}
              onChange={(next: DemoRole) => {
                navigate(roleViews[next].navigation[0].key);
                setMobileOpen(false);
              }}
              options={Object.entries(roleViews).map(([value, view]) => ({
                value,
                label: view.label,
              }))}
            />
            <Tooltip title={dark ? 'Use light theme' : 'Use dark theme'}>
              <Button
                type="text"
                aria-label="Toggle theme"
                icon={dark ? <SunOutlined /> : <MoonOutlined />}
                onClick={toggleTheme}
              />
            </Tooltip>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          <ProjectPreviewContent>
            <RouteContent />
          </ProjectPreviewContent>
        </main>
        <footer className="app-footer">
          <span>SciGraph · Connected scientific research</span>
          <span>Fictional sample content</span>
        </footer>
      </div>
    </>
  );
}
