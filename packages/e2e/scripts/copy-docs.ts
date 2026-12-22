import { cpSync, globSync, rmSync } from 'node:fs';

rmSync('docs', { recursive: true, force: true });
for (const page of globSync(['**/*.mdx', 'snippets/*.jsx'], {
  cwd: '../../docs',
  exclude: [
    'node_modules/**', 'ja/**', 'zh/**', 'cs/**', 'es/**', 'pt/**',
    'hi/**', 'fr/**', 'pl/**', 'id/**', 'uk/**', 'ko/**', 'tr/**', 'sw/**',
  ],
})) {
  cpSync(`../../docs/${page}`, `docs/${page}`);
}
