import type { Rule } from 'antd/es/form';

// F10 / CreateProjectRequest and CreateTopicProfileRequest.
export const projectNameRules: Rule[] = [
  { required: true, whitespace: true, message: 'Enter a project name.' },
  {
    transform: (value: string) => value?.trim(),
    min: 3,
    max: 150,
    message: 'Use 3–150 characters.',
  },
];
export const topicNameRules: Rule[] = [
  { required: true, whitespace: true, message: 'Describe your research topic.' },
  {
    transform: (value: string) => value?.trim(),
    min: 3,
    max: 300,
    message: 'Use 3–300 characters.',
  },
];
export const scopeRules: Rule[] = [
  { required: true, whitespace: true, message: 'Describe the scope.' },
  {
    transform: (value: string) => value?.trim(),
    min: 20,
    max: 5000,
    message: 'Use 20–5,000 characters.',
  },
];

export function splitProjectList(value: string, separator: ',' | '\n') {
  return value
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function projectListRule(separator: ',' | '\n'): Rule {
  const keywords = separator === ',';
  const limit = keywords ? 100 : 50;
  const itemLimit = keywords ? 100 : 1000;
  return {
    validator(_, value: string | undefined) {
      const items = splitProjectList(value ?? '', separator);
      const error = !items.length
        ? 'Enter at least one item.'
        : items.length > limit
          ? `Use at most ${limit} items.`
          : items.some((item) => item.length > itemLimit)
            ? `Each item can contain at most ${itemLimit} characters.`
            : keywords && new Set(items).size !== items.length
              ? 'Remove duplicate keywords.'
              : undefined;
      return error ? Promise.reject(new Error(error)) : Promise.resolve();
    },
  };
}

export function trimProjectInput<T extends Record<string, string>>(values: T): T {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value?.trim() ?? '']),
  ) as T;
}
