import { describe, expect, it } from 'vitest';
import { invitationPath } from './invitation-path';

const origin = 'https://research.example.test';
const token = 'synthetic-invitation-code-for-tests';
const path = `/project-invitations/${token}`;
describe('Invitation entry navigation', () => {
  it.each([token, `  ${token}\n`, path, `${origin}${path}`, `${origin}${path}/?source=email`])(
    'opens the existing invitation route from a code or trusted app link (%s)',
    (value) => expect(invitationPath(value, origin)).toBe(path),
  );
  it.each([
    '',
    'short-code',
    'x'.repeat(513),
    'x'.repeat(32) + ' invalid',
    `https://other.example.test${path}`,
    `//other.example.test${path}`,
    `javascript:alert('${token}')`,
    `${origin}/projects/${token}`,
    `${origin}/project-invitations/%ZZ`,
    `${origin}/project-invitations/${token}/extra`,
    `${origin}/project-invitations/${token}%2fextra`,
    `https://user:password@research.example.test${path}`,
  ])('rejects malformed codes and untrusted links (%s)', (value) => {
    expect(invitationPath(value, origin)).toBeUndefined();
  });
});
