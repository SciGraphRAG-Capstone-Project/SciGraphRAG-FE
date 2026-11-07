import { useRef, useState, type MouseEvent } from 'react';
import { Link, NavLink, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button, Drawer, Menu, Select, Tag } from 'antd';
import {
  MenuOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  SunOutlined,
} from '@ant-design/icons';
import { useAuth } from '@/features/auth';
import { projectApi, projectKeys } from '@/features/project';
import { can } from '@/entities/project/types';
import { mocking } from '../config/runtime';
import { useAppTheme } from '../providers/theme-context';
import { RouteContent } from '../router/RouteContent';
import { focusMainContent } from '../router/route-focus';
import { routeTitle } from '../router/route-metadata';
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
  const navigation = [{ key: '/projects', label: 'Research projects' }];
  if (id && project.data && can(project.data, 'PROJECT_VIEW')) {
    const base = `/projects/${id}`;
    navigation.push(
      { key: base, label: 'Project overview' },
      { key: `${base}/papers`, label: 'Paper library' },
      { key: `${base}/builds`, label: 'Graph builds' },
      { key: `${base}/jobs`, label: 'Project jobs' },
    );
    for (const [route, label, permission] of [
      ['workspace', 'Research workspace', 'GRAPH_QA'],
      ['graph', 'Graph explorer', 'GRAPH_VIEW'],
      ['discovery', 'Hidden connections', 'GRAPH_HIDDEN_PATH_DISCOVER'],
      ['curation', 'Scientific review', 'GRAPH_REVIEW'],
      ['findings', 'Research findings', 'FINDING_VIEW'],
    ] as const) {
      if (can(project.data, permission)) navigation.push({ key: `${base}/${route}`, label });
    }
    navigation.push({ key: `${base}/members`, label: 'Members & permissions' });
  }
  if (user?.systemRole === 'ADMIN')
    navigation.push(
      { key: '/admin/users', label: 'Accounts' },
      { key: '/admin/domains', label: 'Domain catalog' },
      { key: '/admin/monitor', label: 'Processing jobs' },
    );
  const active = [...navigation]
    .sort((a, b) => b.key.length - a.key.length)
    .find((item) => pathname === item.key || pathname.startsWith(`${item.key}/`))?.key;
  function closeAfterNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    moved.current = true;
    setMobile(false);
  }
  const menu = (
    <Menu
      mode="inline"
      aria-label="Application navigation"
      selectedKeys={active ? [active] : []}
      inlineCollapsed={collapsed && !mobile}
      items={navigation.map((item) => ({
        key: item.key,
        label: (
          <NavLink to={item.key} onClick={closeAfterNavigation}>
            {item.label}
          </NavLink>
        ),
      }))}
    />
  );
  const shortcuts = (
    <nav className="account-shortcuts" aria-label="Account navigation">
      <Link to="/profile" onClick={closeAfterNavigation}>
        Your profile
      </Link>
      <Link to="/invitations" onClick={closeAfterNavigation}>
        Invitation help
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
            <div>
              <strong>{project.data?.name || 'Your research'}</strong>
              <span>{project.data?.currentMembership.role || user?.systemRole}</span>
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
              <strong>{routeTitle(pathname)}</strong>
            </span>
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
            <Link to="/profile" aria-label="Your profile">
              {user?.displayName}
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
