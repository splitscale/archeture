// Syntax colors for the code viewer, with Shiki (as shadcn uses it). Only the languages below are in the
// app, each in its own chunk that loads the first time it is needed. Other files show plain text.
import type { HighlighterCore, ThemedToken } from 'shiki/core';

const LANGS: Record<string, () => Promise<unknown>> = {
  rs: () => import('shiki/langs/rust.mjs'),
  ts: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  js: () => import('shiki/langs/javascript.mjs'),
  mjs: () => import('shiki/langs/javascript.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  yml: () => import('shiki/langs/yaml.mjs'),
  md: () => import('shiki/langs/markdown.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  py: () => import('shiki/langs/python.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  sh: () => import('shiki/langs/shellscript.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  h: () => import('shiki/langs/c.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  cs: () => import('shiki/langs/csharp.mjs'),
};

let core: Promise<HighlighterCore> | null = null;
const highlighter = () => (core ??= (async () => {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([import('shiki/core'), import('shiki/engine/javascript')]);
  return createHighlighterCore({
    themes: [import('shiki/themes/github-light-default.mjs'), import('shiki/themes/github-dark-default.mjs')],
    langs: [],
    engine: createJavaScriptRegexEngine(),
  });
})());

/** The tokens of each line of `code`, or null for a language that the app does not have. */
export async function tokens(path: string, code: string, dark: boolean): Promise<ThemedToken[][] | null> {
  const ext = path.split('.').pop()!.toLowerCase();
  const load = LANGS[ext];
  if (!load) return null;
  const h = await highlighter();
  const lang = ((await load()) as { default: { name: string }[] }).default;
  await h.loadLanguage(lang as never);
  return h.codeToTokens(code, { lang: lang[lang.length - 1].name, theme: dark ? 'github-dark-default' : 'github-light-default' }).tokens;
}
