import { useEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider, theme } from 'antd';
import { ThemeContext } from './theme-context';
import { PreviewProjectProvider } from '@/entities/project';
import { PreviewCorpusProvider } from '@/entities/corpus';
import { PreviewProfileProvider } from '@/entities/profile';
import { PreviewBillingProvider } from '@/entities/billing';

export function AppProviders({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false },
          mutations: { retry: false },
        },
      }),
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [dark]);
  return (
    <QueryClientProvider client={client}>
      <ThemeContext.Provider value={{ dark, toggleTheme: () => setDark((value) => !value) }}>
        <ConfigProvider
          virtual={false}
          theme={{
            algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
            token: {
              colorPrimary: '#27665a',
              colorInfo: '#27665a',
              colorInfoBg: dark ? '#263f36' : '#edf5f1',
              colorInfoBorder: dark ? '#3e6354' : '#c9ddd2',
              fontFamily:
                "Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              fontSize: 15,
              borderRadius: 8,
              controlHeight: 38,
              colorBgLayout: dark ? '#141b19' : '#f6f8f7',
            },
            components: {
              Button: { primaryShadow: 'none' },
              Menu: {
                itemHeight: 43,
                itemSelectedBg: dark ? '#233a33' : '#eaf2ee',
                itemSelectedColor: dark ? '#9bd3bf' : '#27665a',
              },
              Table: { cellPaddingBlock: 18 },
            },
          }}
        >
          <App>
            <PreviewProfileProvider>
              <PreviewProjectProvider>
                <PreviewCorpusProvider>
                  <PreviewBillingProvider>
                    <div className={`app-root ${dark ? 'theme-dark' : ''}`}>{children}</div>
                  </PreviewBillingProvider>
                </PreviewCorpusProvider>
              </PreviewProjectProvider>
            </PreviewProfileProvider>
          </App>
        </ConfigProvider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}
