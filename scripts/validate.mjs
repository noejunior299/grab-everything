// Validates the extension package: manifest structure, referenced files and JS syntax.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const errors = [];
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));

if (manifest.manifest_version !== 3) errors.push('manifest_version must be 3');
if (!manifest.name) errors.push('manifest.name is missing');
if (!/^\d+(\.\d+){0,3}$/.test(String(manifest.version || ''))) {
  errors.push(`manifest.version is invalid: ${manifest.version}`);
}

const referenced = new Set([
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  ...Object.values(manifest.icons || {}),
  ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])]),
  ...(manifest.web_accessible_resources || []).flatMap((entry) => entry.resources || []),
].filter(Boolean));
for (const file of referenced) {
  if (!existsSync(file)) errors.push(`manifest references missing file: ${file}`);
}

JSON.parse(readFileSync('package.json', 'utf8'));

const jsFiles = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(m?js)$/.test(entry.name)) jsFiles.push(path);
  }
};
for (const dir of ['src', 'scripts']) if (existsSync(dir)) walk(dir);
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    errors.push(`syntax error in ${file}:\n${error.stderr}`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Manifest ${manifest.name} ${manifest.version} OK; ${referenced.size} referenced files present; ${jsFiles.length} JS files pass node --check.`);
