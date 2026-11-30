import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Drawer, Menu, Select, Tag } from 'antd';
import {
  MenuOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  SunOutlined,
  AppstoreOutlined,
  BookOutlined,
  BuildOutlined,
  CheckSquareOutlined,
  CompassOutlined,
  ExperimentOutlined,
  FolderOpenOutlined,
  NodeIndexOutlined,
  TeamOutlined,
  DashboardOutlined,
  DeleteOutlined,
  UserOutlined,
  ApartmentOutlined,
  ArrowLeftOutlined,
  LockOutlined,
} from '@ant-design/icons';
import { useAuth } from '@/features/auth';
import { projectApi, projectKeys } from '@/features/project';
import { can } from '@/entities/project/types';
import { mocking } from '../config/runtime';
import { useAppTheme } from '../providers/theme-context';
import { RouteContent } from '../router/RouteContent';
import { focusMainContent } from '../router/route-focus';
import { routeTitle } from '../router/route-metadata';
import { displayLabel } from '@/shared/lib/presentation';
type NavigationItem = { key: string; label: string; icon: ReactNode; group: string };
export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const moved = useRef(false);
  const { dark, toggleTheme } = useAppTheme();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const match = useMatch('/projects/:projectId/*');
  const id = match?.params.projectId;
  const projects = useQuery({
    queryKey: projectKeys.list(undefined, 0),
    queryFn: () => projectApi.list(),
  });
  const project = useQuery({
    queryKey: projectKeys.detail(id ?? ''),
    queryFn: () => projectApi.get(id!),
    enabled: Boolean(id),
    retry: false,
  });
  const navigation: NavigationItem[] = [
    {
      key: '/projects',
      label: 'Research projects',
      icon: <AppstoreOutlined />,
      group: 'Workspace',
    },
    {
      key: '/trash',
      label: 'Trash',
      icon: <DeleteOutlined />,
      group: 'Workspace',
    },
  ];
  if (
    id &&
    project.data &&
    !['RECYCLE_BIN', 'PURGED'].includes(project.data.status) &&
    can(project.data, 'PROJECT_VIEW')
  ) {
    const base = `/projects/${id}`;
    navigation.push(
      { key: base, label: 'Project overview', icon: <FolderOpenOutlined />, group: 'Workspace' },
      {
        key: `${base}/papers`,
        label: 'Paper library',
        icon: <BookOutlined />,
        group: 'Sources & processing',
      },
      {
        key: `${base}/builds`,
        label: 'Graph builds',
        icon: <BuildOutlined />,
        group: 'Sources & processing',
      },
      {
        key: `${base}/jobs`,
        label: 'Project jobs',
        icon: <DashboardOutlined />,
        group: 'Sources & processing',
      },
    );
    for (const [route, label, permission, icon] of [
      ['workspace', 'Research workspace', 'GRAPH_QA', <ExperimentOutlined />],
      ['graph', 'Graph explorer', 'GRAPH_VIEW', <NodeIndexOutlined />],
      ['discovery', 'Hidden connections', 'GRAPH_HIDDEN_PATH_DISCOVER', <CompassOutlined />],
      ['curation', 'Scientific review', 'GRAPH_REVIEW', <CheckSquareOutlined />],
      ['findings', 'Research findings', 'FINDING_VIEW', <FolderOpenOutlined />],
    ] as const) {
      if (can(project.data, permission))
        navigation.push({ key: `${base}/${route}`, label, icon, group: 'Research' });
    }
    navigation.push({
      key: `${base}/members`,
      label: 'Members & permissions',
      icon: <TeamOutlined />,
      group: 'Collaboration',
    });
  }
  if (user?.systemRole === 'ADMIN')
    navigation.push(
      { key: '/admin/users', label: 'Accounts', icon: <UserOutlined />, group: 'Administration' },
      {
        key: '/admin/domains',
        label: 'Domain catalog',
        icon: <ApartmentOutlined />,
        group: 'Administration',
      },
      {
        key: '/admin/audit',
        label: 'Audit log',
        icon: <BookOutlined />,
        group: 'Administration',
      },
      {
        key: '/admin/monitor',
        label: 'Processing jobs',
        icon: <DashboardOutlined />,
        group: 'Administration',
      },
    );
  const active = [...navigation]
    .sort((a, b) => b.key.length - a.key.length)
    .find((item) => pathname === item.key || pathname.startsWith(`${item.key}/`))?.key;
  function closeAfterNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    moved.current = true;
    setMobile(false);
  }
  const menuItems = navigation.map((item) => ({
    key: item.key,
    icon: item.icon,
    title: item.label,
    'aria-label': item.label,
    label: (
      <NavLink to={item.key} onClick={closeAfterNavigation}>
        {item.label}
      </NavLink>
    ),
  }));
  const menu = (
    <Menu
      mode="inline"
      inlineIndent={14}
      aria-label="Application navigation"
      selectedKeys={active ? [active] : []}
      onClick={({ key, domEvent }) => {
        if (domEvent.target instanceof Element && domEvent.target.closest('a')) return;
        if (mobile) {
          moved.current = true;
          setMobile(false);
        }
        navigate(key);
      }}
      inlineCollapsed={collapsed && !mobile}
      items={
        collapsed && !mobile
          ? menuItems
          : [...new Set(navigation.map((item) => item.group))].map((group) => ({
              type: 'group' as const,
              key: group,
              label: group,
              children: menuItems.filter((_, index) => navigation[index].group === group),
            }))
      }
    />
  );
  const shortcuts = (
    <nav className="account-shortcuts" aria-label="Account navigation">
      <Link to="/profile" onClick={closeAfterNavigation}>
        Your profile
      </Link>
      <Link to="/invitations" onClick={closeAfterNavigation}>
        Join a project
      </Link>
    </nav>
  );
  const options = projects.data?.items.map((item) => ({ value: item.id, label: item.name })) ?? [];
  if (project.data && !options.some((item) => item.value === project.data.id))
    options.push({ value: project.data.id, label: project.data.name });
  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside
        className={`sidebar ${collapsed ? 'is-collapsed' : ''}`}
        aria-label="Application sidebar"
      >
        <NavLink to="/projects" className="brand" aria-label="SciGraph home">
          <img src="/favicon.svg" width="34" height="34" alt="" />
          {!collapsed && (
            <span>
              SciGraph<span className="brand-dot">.</span>
            </span>
          )}
        </NavLink>
        {!collapsed && (
          <div className="project-label">
            <span className="project-symbol">
              <LockOutlined />
            </span>
            <div>
              <strong>{project.data?.name || 'Your research'}</strong>
              <span>
                {displayLabel(
                  project.data?.currentMembership.role || user?.systemRole || 'RESEARCHER',
                )}{' '}
                · Private workspace
              </span>
            </div>
          </div>
        )}
        {menu}
        <div className="sidebar-bottom">
          {!collapsed && (
            <>
              <div className="sidebar-note">
                <span className="eyebrow">FOLLOW THE EVIDENCE</span>
                <p>Every connection starts with a source.</p>
              </div>
              {shortcuts}
            </>
          )}
        </div>
      </aside>
      <Drawer
        title="SciGraph navigation"
        placement="left"
        open={mobile}
        destroyOnHidden
        focusable={{ focusTriggerAfterClose: false }}
        onClose={() => {
          moved.current = false;
          setMobile(false);
        }}
        afterOpenChange={(open) => {
          if (!open) {
            if (moved.current) focusMainContent();
            else trigger.current?.focus();
          }
        }}
      >
        <div className="drawer-project">
          <span className="eyebrow">CURRENT WORKSPACE</span>
          <strong>{project.data?.name || 'Your research projects'}</strong>
          <p className="muted small">
            {displayLabel(project.data?.currentMembership.role || user?.systemRole || 'RESEARCHER')}
          </p>
          <Select
            aria-label="Switch project"
            placeholder="Choose a project"
            value={id}
            options={options}
            style={{ width: '100%' }}
            onChange={(next) => {
              moved.current = true;
              setMobile(false);
              navigate(`/projects/${next}`);
            }}
          />
        </div>
        {menu}
        {shortcuts}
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
              ref={trigger}
              className="mobile-control"
              type="text"
              aria-label="Open navigation"
              icon={<MenuOutlined />}
              onClick={() => setMobile(true)}
            />
            <span className="breadcrumbs">
              {id && (
                <Link to="/projects">
                  <ArrowLeftOutlined /> Projects
                </Link>
              )}
              <strong>{routeTitle(pathname)}</strong>
            </span>
            <div className="mobile-project-context">
              <strong>{project.data?.name || 'SciGraph'}</strong>
              <span>{routeTitle(pathname)}</span>
            </div>
          </div>
          <div className="topbar-actions">
            <Select
              aria-label="Selected project"
              className="account-project-select"
              placeholder="Select Project"
              value={id}
              options={options}
              onChange={(next) => navigate(`/projects/${next}`)}
            />
            {mocking && <Tag color="gold">Mock data</Tag>}
            <Link to="/profile" aria-label="Your profile" className="profile-link">
              <span className="account-avatar" aria-hidden="true">
                {user?.displayName?.charAt(0).toUpperCase() || <UserOutlined />}
              </span>
              <span>{user?.displayName}</span>
            </Link>
            <Button
              type="text"
              aria-label="Toggle theme"
              icon={dark ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleTheme}
            />
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          <RouteContent />
        </main>
        <footer className="app-footer">
          <span>SciGraph · Connected scientific research</span>
          {mocking && <span>Fictional research data · no backend records are changed</span>}
        </footer>
      </div>
    </>
  );
}
