import enUS from 'antd/locale/en_US';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App, ConfigProvider, theme } from 'antd';
import { ThemeContext } from './theme-context';
import { AuthProvider } from '@/features/auth';
import { initialDarkTheme, palettes } from './palette';

export function AppProviders({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(initialDarkTheme);
  const palette = palettes[dark ? 'dark' : 'light'];
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, staleTime: 30000, refetchOnWindowFocus: false },
          mutations: { retry: false },
        },
      }),
  );
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const variables = {
      bg: palette.bg,
      surface: palette.surface,
      'surface-subtle': palette.subtle,
      navigation: palette.navigation,
      topbar: palette.topbar,
      text: palette.text,
      muted: palette.muted,
      border: palette.border,
      'border-strong': palette.controlBorder,
      'grid-line': palette.gridLine,
      accent: palette.accent,
      'accent-soft': palette.accentSoft,
    };
    for (const [name, value] of Object.entries(variables))
      document.documentElement.style.setProperty(`--${name}`, value);
    return () => {
      delete document.documentElement.dataset.theme;
      for (const name of Object.keys(variables))
        document.documentElement.style.removeProperty(`--${name}`);
    };
  }, [dark, palette]);
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      try {
        if (localStorage.getItem('scigraph-theme')) return;
      } catch {
        /* Use system preference. */
      }
      setDark(media.matches);
    };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    try {
      localStorage.setItem('scigraph-theme', next ? 'dark' : 'light');
    } catch {
      /* Theme still works without persistence. */
    }
  }
  return (
    <QueryClientProvider client={client}>
      <ThemeContext.Provider value={{ dark, toggleTheme }}>
        <ConfigProvider
          locale={enUS}
          virtual={false}
          theme={{
            algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
            token: {
              colorPrimary: palette.accent,
              colorLink: palette.accent,
              colorInfo: palette.info,
              colorInfoBg: palette.infoBg,
              colorInfoBorder: palette.infoBorder,
              colorSuccess: dark ? '#a3d7b6' : '#206247',
              colorSuccessBg: dark ? '#233c2d' : '#edf6ef',
              colorSuccessBorder: dark ? '#486652' : '#bfdcca',
              colorWarning: dark ? '#efc46f' : '#946200',
              colorWarningBg: dark ? '#3c311d' : '#fff7e6',
              colorWarningBorder: dark ? '#80652d' : '#e7c98a',
              colorError: dark ? '#ffb6ae' : '#b42318',
              colorErrorBg: dark ? '#402723' : '#fff1f0',
              colorErrorBorder: dark ? '#805048' : '#eab8b3',
              colorText: palette.text,
              colorTextSecondary: palette.muted,
              colorTextDescription: palette.muted,
              colorTextPlaceholder: palette.muted,
              colorTextLightSolid: dark ? '#10231b' : '#ffffff',
              colorBorder: palette.controlBorder,
              colorBorderSecondary: palette.border,
              colorBgContainer: palette.surface,
              colorBgElevated: palette.surface,
              fontFamily:
                "Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
              fontSize: 15,
              borderRadius: 8,
              controlHeight: 42,
              colorBgLayout: palette.bg,
            },
            components: {
              Button: {
                primaryShadow: 'none',
                primaryColor: dark ? '#10231b' : '#ffffff',
                dangerColor: dark ? '#ffb6ae' : '#b42318',
              },
              Menu: {
                itemHeight: 44,
                itemSelectedBg: palette.accentSoft,
                itemSelectedColor: palette.accent,
                groupTitleColor: palette.muted,
              },
              Table: {
                cellPaddingBlock: 13,
                headerBg: palette.subtle,
                borderColor: palette.border,
              },
            },
          }}
        >
          <App>
            <AuthProvider>
              <div className={`app-root ${dark ? 'theme-dark' : ''}`}>{children}</div>
            </AuthProvider>
          </App>
        </ConfigProvider>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}
