export const palettes = {
  light: {
    bg: '#f2f6f4',
    surface: '#ffffff',
    subtle: '#e9f1ec',
    navigation: '#20473f',
    topbar: '#ffffff',
    text: '#172b26',
    muted: '#566760',
    border: '#97aca2',
    controlBorder: '#6f857a',
    gridLine: '#cbdcd2',
    accent: '#27665a',
    accentSoft: '#eaf3ee',
    info: '#245e96',
    infoBg: '#edf4fb',
    infoBorder: '#bdd1e5',
  },
  dark: {
    bg: '#101816',
    surface: '#19241f',
    subtle: '#22312b',
    navigation: '#172620',
    topbar: '#1a2922',
    text: '#e6eee9',
    muted: '#a8bbb0',
    border: '#35483e',
    controlBorder: '#71877b',
    gridLine: '#35483e',
    accent: '#91c7b0',
    accentSoft: '#233d32',
    info: '#9fc6ef',
    infoBg: '#1d2d3c',
    infoBorder: '#3a5670',
  },
};

export function initialDarkTheme(): boolean {
  try {
    const saved = localStorage.getItem('scigraph-theme');
    if (saved === 'dark' || saved === 'light') return saved === 'dark';
  } catch {
    /* Browser privacy settings may disable storage. */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}
