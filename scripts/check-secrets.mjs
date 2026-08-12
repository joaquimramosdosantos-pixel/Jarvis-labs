import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const patterns = [
  /(?:service_role|supabase_service_role_key)\s*[=:]\s*['\"]?[A-Za-z0-9._-]{20,}/i,
  /sk-(?:proj-)?[A-Za-z0-9_-]{20,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
];
const safeDirectory = process.cwd().replaceAll('\\', '/');
const files = execFileSync(
  'git',
  [
    '-c',
    `safe.directory=${safeDirectory}`,
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
  ],
  { encoding: 'utf8' },
)
  .trim()
  .split(/\r?\n/)
  .filter(Boolean);
const excluded = new Set(['pnpm-lock.yaml', 'scripts/check-secrets.mjs']);
let found = false;

for (const file of files) {
  if (excluded.has(file)) continue;
  let content = '';
  try {
    content = readFileSync(file, 'utf8');
  } catch {
    continue;
  }
  if (patterns.some((pattern) => pattern.test(content))) {
    console.error(`Possível segredo detectado em ${file}`);
    found = true;
  }
}

if (found) process.exit(1);
console.log('Nenhum padrão de segredo encontrado nos arquivos versionados.');
