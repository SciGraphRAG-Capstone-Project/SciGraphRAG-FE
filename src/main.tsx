import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'antd/dist/reset.css';
import { AppProviders } from './app/providers/AppProviders';
import { AppRouter } from './app/router/AppRouter';
import './app/styles/global.css';
import './app/styles/preview.css';
import './app/styles/workflows.css';
import { mocking } from './app/config/runtime';

async function start() {
  if (mocking) {
    const { worker } = await import('./mocks/browser');
    await worker.start({
      onUnhandledRequest(request, print) {
        if (new URL(request.url).pathname.startsWith('/api/')) print.error();
      },
      quiet: true,
    });
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppProviders>
        <BrowserRouter>
          <AppRouter />
        </BrowserRouter>
      </AppProviders>
    </StrictMode>,
  );
}
void start().catch(() => {
  document.getElementById('root')!.textContent =
    'The application could not start. Reload to try again.';
});
