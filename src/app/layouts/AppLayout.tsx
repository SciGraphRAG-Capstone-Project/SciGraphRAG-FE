import { useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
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
} from '@ant-design/icons';
import { useAppTheme } from '../providers/theme-context';
import { RouteContent } from '../router/RouteContent';
import { focusMainContent } from '../router/route-focus';
import { routeTitle } from '../router/route-metadata';

const researchNavigation = [
  { key: '/workspace', label: 'Research workspace', icon: <BulbOutlined /> },
  { key: '/papers', label: 'Paper library', icon: <BookOutlined /> },
  { key: '/graph', label: 'Graph explorer', icon: <ApartmentOutlined /> },
  { key: '/saved', label: 'Saved research', icon: <StarOutlined /> },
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
    ],
  },
};
type DemoRole = keyof typeof roleViews;

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileNavigationPending = useRef(false);
  const { dark, toggleTheme } = useAppTheme();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const role: DemoRole = pathname.startsWith('/admin/')
    ? 'admin'
    : pathname.startsWith('/curation')
      ? 'curator'
      : 'researcher';
  const { navigation, label, section } = roleViews[role];
  const activeKey = role === 'curator' ? '/curation' : pathname;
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
          <NavLink
            to={item.key}
            onClick={() => {
              mobileNavigationPending.current = mobileOpen;
              setMobileOpen(false);
            }}
          >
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
              <strong>{role === 'admin' ? 'SciGraph platform' : 'Connected literature'}</strong>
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
            </>
          )}
        </div>
      </aside>
      <Drawer
        title="SciGraph"
        placement="left"
        open={mobileOpen}
        focusable={{ focusTriggerAfterClose: !mobileNavigationPending.current }}
        onClose={() => setMobileOpen(false)}
        afterOpenChange={(open) => {
          if (!open && mobileNavigationPending.current) {
            mobileNavigationPending.current = false;
            focusMainContent();
          }
        }}
        styles={{ body: { padding: 12 } }}
      >
        {menu}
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
              onClick={() => setMobileOpen(true)}
            />
            <span className="breadcrumbs">
              {section} <span>/</span> <strong>{routeTitle(pathname)}</strong>
            </span>
          </div>
          <div className="topbar-actions">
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
          <RouteContent />
        </main>
        <footer className="app-footer">
          <span>SciGraph · Connected scientific research</span>
          <span>Fictional sample content</span>
        </footer>
      </div>
    </>
  );
}
