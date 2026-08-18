import path from 'node:path';

export const SEPARATOR_CONFUSABLES = /[\u2044\u2215\u2216\u29F5\u29F8\uFE68\uFF0F\uFF3C]/u;

function assertString(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label} must be a nonempty string`);
  }
}

export function assertSafeRepositoryPath(value, label) {
  assertString(value, label);
  if (value !== value.normalize('NFC')) throw new Error(`${label} must be NFC-normalized`);
  if (path.posix.isAbsolute(value) || /^[A-Za-z]:/.test(value)) {
    throw new Error(`${label} must be repository-relative`);
  }
  if (value.includes('\\')) throw new Error(`${label} must use POSIX separators`);
  if (/[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error(`${label} contains an ASCII control`);
  }
  if (SEPARATOR_CONFUSABLES.test(value)) {
    throw new Error(`${label} contains a Unicode separator confusable`);
  }
  if (value.includes('//') || value.endsWith('/')) {
    throw new Error(`${label} contains a non-normalized separator`);
  }
  const segments = value.split('/');
  if (segments.some((segment) => segment === '.' || segment === '..')) {
    throw new Error(`${label} contains path traversal`);
  }
  if (segments.some((segment) => segment.includes(':'))) {
    throw new Error(`${label} contains a colon-bearing segment`);
  }
  if (path.posix.normalize(value) !== value) {
    throw new Error(`${label} must equal its POSIX normalization`);
  }
}
