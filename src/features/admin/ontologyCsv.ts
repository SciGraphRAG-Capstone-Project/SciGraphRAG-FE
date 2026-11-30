import type { OntologyImportInput } from './types';

export interface OntologyCsvRow {
  line: number;
  type: 'ENTITY' | 'RELATION';
  name: string;
  description: string;
}

export function parseOntologyCsv(text: string): {
  rows: OntologyCsvRow[];
  input: OntologyImportInput;
  warnings: string[];
} {
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  const source = text.replace(/^\uFEFF/, '');
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else if ((char === '\n' || char === '\r') && !quoted) {
      cells.push(cell);
      if (cells.some((value) => value.trim())) records.push({ line: recordLine, cells });
      cells = [];
      cell = '';
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      line += 1;
      recordLine = line;
    } else {
      cell += char;
      if (char === '\n') line += 1;
    }
  }
  if (quoted) throw new Error(`Line ${recordLine}: missing closing quote.`);
  cells.push(cell);
  if (cells.some((value) => value.trim())) records.push({ line: recordLine, cells });
  const header = records.shift()?.cells.map((value) => value.trim().toLowerCase());
  if (!header || header.join(',') !== 'type,name,description') {
    throw new Error('CSV header must be: type,name,description.');
  }
  if (records.length < 1 || records.length > 500) {
    throw new Error('CSV must contain between 1 and 500 types.');
  }
  const rows: OntologyCsvRow[] = records.map(({ line: rowLine, cells: values }) => {
    if (values.length !== 3) throw new Error(`Line ${rowLine}: expected three columns.`);
    const [rawType, rawName, rawDescription] = values.map((value) => value.trim());
    const type = rawType.toUpperCase();
    if (type !== 'ENTITY' && type !== 'RELATION') {
      throw new Error(`Line ${rowLine}: type must be ENTITY or RELATION.`);
    }
    if (!rawName || rawName.length > 200) {
      throw new Error(`Line ${rowLine}: name must contain 1–200 characters.`);
    }
    if (rawDescription.length > 2000) {
      throw new Error(`Line ${rowLine}: description cannot exceed 2000 characters.`);
    }
    return { line: rowLine, type, name: rawName, description: rawDescription };
  });
  const seen = new Set<string>();
  const warnings: string[] = [];
  for (const row of rows) {
    const key = `${row.type}:${row.name.toLocaleLowerCase()}`;
    if (seen.has(key)) warnings.push(`Line ${row.line}: “${row.name}” appears more than once.`);
    seen.add(key);
  }
  return {
    rows,
    input: {
      entityTypes: rows
        .filter((row) => row.type === 'ENTITY')
        .map(({ name, description }) => ({ name, description })),
      relationTypes: rows
        .filter((row) => row.type === 'RELATION')
        .map(({ name, description }) => ({ name, description })),
    },
    warnings,
  };
}
