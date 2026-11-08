import { displayLabel } from '@/shared/lib/presentation';

export function RecordedValue({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span className="muted">Not recorded</span>;
  if (typeof value !== 'object') return <span className="snapshot-text">{String(value)}</span>;
  if (depth >= 4) return <pre className="snapshot-text">{JSON.stringify(value, null, 2)}</pre>;
  if (Array.isArray(value))
    return (
      <ol className="recorded-list">
        {value.map((item, index) => (
          <li key={index}>
            <RecordedValue value={item} depth={depth + 1} />
          </li>
        ))}
      </ol>
    );
  const entries = Object.entries(value);
  if (!entries.length) return <span className="muted">None recorded</span>;
  return (
    <dl className="recorded-fields">
      {entries.map(([key, item]) => (
        <div key={key}>
          <dt>{displayLabel(key.replace(/([a-z])([A-Z])/g, '$1 $2'))}</dt>
          <dd>
            <RecordedValue value={item} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
