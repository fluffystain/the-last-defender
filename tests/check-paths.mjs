/**
 * Verifies that every relative path referenced by index.html and every relative
 * ES-module import under src/ resolves to a real file, and that nothing uses a
 * root-absolute path (which would break under https://USER.github.io/REPO/).
 * Usage: node tests/check-paths.mjs [rootDir]
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

export function checkPaths(root) {
  const problems = [];
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const p = m[1];
    if (/^(https?:)?\/\//.test(p) || p.startsWith('#') || p.startsWith('data:')) continue;
    if (p.startsWith('/')) problems.push(`index.html: root-absolute path ${p}`);
    else if (!existsSync(join(root, p))) problems.push(`index.html: missing ${p}`);
  }
  const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  for (const file of walk(join(root, 'src')).filter((f) => f.endsWith('.js'))) {
    const code = readFileSync(file, 'utf8');
    for (const m of code.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const spec = m[1] || m[2];
      if (spec === 'three' || spec.startsWith('three/')) continue;
      if (spec.startsWith('/')) { problems.push(`${file}: root-absolute import ${spec}`); continue; }
      if (!spec.startsWith('.')) { problems.push(`${file}: bare import ${spec} is not in the import map`); continue; }
      if (!existsSync(resolve(dirname(file), spec))) problems.push(`${file}: missing import ${spec}`);
    }
    // Runtime art named in code (loaded relative to the page) must ship with the site.
    for (const m of code.matchAll(/['"`](assets\/[^'"`]+\.(?:png|jpg|ktx2|glb|hdr|webp))['"`]/g)) {
      if (!existsSync(join(root, m[1]))) problems.push(`${file}: missing runtime asset ${m[1]}`);
    }
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv[2] || '.';
  const problems = checkPaths(root);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log(`All asset paths and imports resolve (${root}).`);
}
