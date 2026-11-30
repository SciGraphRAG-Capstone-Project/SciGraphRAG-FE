import { describe, expect, it } from 'vitest';
import { parseOntologyCsv } from './ontologyCsv';

describe('ontology CSV import', () => {
  it('reads quoted commas, line breaks, and repeated names', () => {
    const parsed = parseOntologyCsv(
      '\uFEFFtype,name,description\r\nENTITY,Method,"Research, clinical"\r\nENTITY,Method,Second\r\nRELATION,Uses,"Line one\nLine two"',
    );
    expect(parsed.input.entityTypes).toEqual([
      { name: 'Method', description: 'Research, clinical' },
      { name: 'Method', description: 'Second' },
    ]);
    expect(parsed.input.relationTypes[0].description).toBe('Line one\nLine two');
    expect(parsed.warnings).toHaveLength(1);
  });

  it('rejects an invalid row before import', () => {
    expect(() => parseOntologyCsv('type,name,description\nOTHER,Method,')).toThrow(
      'Line 2: type must be ENTITY or RELATION.',
    );
    expect(() => parseOntologyCsv('type,name,description\nENTITY,,')).toThrow(
      'Line 2: name must contain 1–200 characters.',
    );
  });
});
