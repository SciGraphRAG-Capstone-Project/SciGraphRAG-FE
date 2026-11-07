import { Link } from 'react-router-dom';
import { Button, Tag } from 'antd';
import { mocking } from '../config/runtime';
import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { useAppTheme } from '../providers/theme-context';
import { RouteContent } from '../router/RouteContent';

export function AuthLayout() {
  const { dark, toggleTheme } = useAppTheme();
  return (
    <div className="auth-layout">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className="auth-story">
        <Link to="/projects" className="auth-brand">
          <img src="/favicon.svg" width="36" height="36" alt="" />
          SciGraph.
        </Link>
        <div>
          <h2>A clearer path through connected research.</h2>
          <p>
            Bring your papers together. Follow the evidence behind every connection, and build
            understanding with your team.
          </p>
          <div className="auth-art" aria-hidden="true">
            <span>Source papers</span>→<span>Connected concepts</span>→<span>New questions</span>
          </div>
        </div>
        <small>Research starts with a source.</small>
      </aside>
      <main className="auth-main" id="main-content" tabIndex={-1}>
        <div className="auth-content">
          <div className="auth-utilities">
            {mocking && <Tag color="gold">Mock data</Tag>}
            <Button
              aria-label="Toggle theme"
              icon={dark ? <SunOutlined /> : <MoonOutlined />}
              onClick={toggleTheme}
            />
          </div>
          <RouteContent />
        </div>
      </main>
    </div>
  );
}
