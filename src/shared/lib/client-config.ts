const demo = import.meta.env.DEV && import.meta.env.MODE === 'mock';
export const uploadStatement =
  import.meta.env.VITE_UPLOAD_RIGHTS_STATEMENT?.trim() ||
  (demo
    ? 'Demo only: I confirm that I may share this synthetic test PDF within this fictional Project.'
    : '');
export const uploadStatementVersion =
  import.meta.env.VITE_UPLOAD_RIGHTS_VERSION?.trim() || (demo ? 'synthetic-fixture-v1' : '');
export const uploadLimitBytes = Number(import.meta.env.VITE_UPLOAD_MAX_BYTES) || undefined;
