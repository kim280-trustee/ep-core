import fs from 'node:fs';
import path from 'node:path';

const failures = [];
const requiredHeaders = [
  'X-Content-Type-Options: nosniff',
  'X-Frame-Options: DENY',
  'Cross-Origin-Opener-Policy: same-origin-allow-popups',
  'Origin-Agent-Cluster: ?1',
  'X-Permitted-Cross-Domain-Policies: none',
  'Referrer-Policy: strict-origin-when-cross-origin',
  'Strict-Transport-Security: max-age=31536000',
  'Permissions-Policy: camera=(), microphone=(), geolocation=()',
  'X-Robots-Tag: noindex, nofollow, noarchive',
  'Cache-Control: no-store',
];

const headersPath = path.resolve('public/_headers');
const robotsPath = path.resolve('public/robots.txt');

if (!fs.existsSync(headersPath)) {
  failures.push('public/_headers is missing');
} else {
  const headers = fs.readFileSync(headersPath, 'utf8');
  for (const header of requiredHeaders) {
    if (!headers.toLowerCase().includes(header.toLowerCase())) {
      failures.push(`Required production response header is missing: ${header.split(':')[0]}`);
    }
  }
}

if (!fs.existsSync(robotsPath)) {
  failures.push('public/robots.txt is missing');
} else {
  const robots = fs.readFileSync(robotsPath, 'utf8');
  if (!/User-agent:\s*\*\s*[\r\n]+Disallow:\s*\//i.test(robots)) {
    failures.push('Pre-launch robots.txt must disallow crawling for all user agents');
  }
}

const headerRules = fs.existsSync(headersPath)
  ? fs.readFileSync(headersPath, 'utf8').split(/\r?\n/).reduce((rules, line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return rules;
      if (!line.startsWith(' ') && !line.startsWith('\t')) rules.push({ path: trimmed, directives: [] });
      else if (rules.length) rules[rules.length - 1].directives.push(trimmed);
      return rules;
    }, [])
  : [];
const globalRule = headerRules.find((rule) => rule.path === '/*');
const assetRule = headerRules.find((rule) => rule.path === '/assets/*');
if (!globalRule?.directives.some((directive) => /^Cache-Control:\s*no-store$/i.test(directive))) {
  failures.push('Global application responses must use Cache-Control: no-store');
}
if (!assetRule?.directives.some((directive) => /^Cache-Control:\s*public,\s*max-age=31536000,\s*immutable$/i.test(directive))) {
  failures.push('Versioned frontend assets must use one-year immutable caching');
}
if (globalRule?.directives.some((directive) => /^Cache-Control:/i.test(directive) && !/^Cache-Control:\s*no-store$/i.test(directive))) {
  failures.push('Global application cache policy must not permit shared or persistent caching');
}

const envPath = path.resolve('.env');
if (fs.existsSync(envPath)) {
  const allowedKeys = new Set(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']);
  const seenKeys = new Set();
  const values = new Map();
  const entries = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const entry of entries) {
    const line = entry.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator <= 0) {
      failures.push('.env contains a malformed variable declaration');
      continue;
    }
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    if (!allowedKeys.has(key)) {
      failures.push(`.env contains a non-public frontend variable name: ${key}`);
      continue;
    }
    if (seenKeys.has(key)) failures.push(`.env contains a duplicate frontend variable: ${key}`);
    if (!value) failures.push(`.env contains an empty frontend variable: ${key}`);
    seenKeys.add(key);
    values.set(key, value);
  }
  for (const key of allowedKeys) {
    if (!seenKeys.has(key)) failures.push(`.env is missing required frontend variable: ${key}`);
  }
  const supabaseUrl = values.get('VITE_SUPABASE_URL');
  if (supabaseUrl) {
    try {
      if (new URL(supabaseUrl).protocol !== 'https:') failures.push('VITE_SUPABASE_URL must use HTTPS');
    } catch {
      failures.push('VITE_SUPABASE_URL must be a valid URL');
    }
  }
}

const forbiddenPatterns = [
  { label: 'Supabase service-role key name', pattern: /SUPABASE_SERVICE_ROLE_KEY|SERVICE_ROLE_KEY/i },
  { label: 'Supabase secret API key', pattern: /sb_secret_[A-Za-z0-9_-]{16,}/ },
  { label: 'private-key PEM header', pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: 'service-role JWT claim', pattern: /"role"\s*:\s*"service_role"/i },
  { label: 'source map reference', pattern: /sourceMappingURL\s*=/i },
];

const distPath = path.resolve('dist');
if (!fs.existsSync(distPath)) {
  failures.push('dist/ is missing; run the production build before this check');
} else {
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.name.endsWith('.map')) {
        failures.push(`Production build contains a source map: ${path.relative(distPath, fullPath)}`);
      } else if (/\.(?:js|mjs|cjs|html|css|json|txt|svg|xml|webmanifest)$/i.test(entry.name)) {
        const content = fs.readFileSync(fullPath, 'utf8');
        for (const item of forbiddenPatterns) {
          if (item.pattern.test(content)) {
            failures.push(`Built frontend contains a forbidden secret indicator (${item.label}): ${path.relative(distPath, fullPath)}`);
          }
        }
      }
    }
  };
  walk(distPath);
}

if (failures.length) {
  console.error('Production security artifact validation failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Production security artifact validation passed: required headers, pre-launch crawler restrictions, frontend environment names, and built-asset secret indicators checked.');
