import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';

const projectRoot = resolve(import.meta.dirname, '..');
const srcRoot = resolve(projectRoot, 'src');

const packageAliases = {
  '@resume/core': resolve(projectRoot, 'packages/core/src/index.ts'),
  '@resume/pdf': resolve(projectRoot, 'packages/pdf/src/index.ts'),
  '@resume/api': resolve(projectRoot, 'apps/api/src/create-pdf.ts'),
  '@resume/api/create-pdf': resolve(projectRoot, 'apps/api/src/create-pdf.ts'),
};

function isFile(candidate) {
  if (!existsSync(candidate)) return false;
  try {
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function resolveFile(basePath) {
  const candidates = [
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    resolve(basePath, 'index.ts'),
    resolve(basePath, 'index.tsx'),
    basePath,
  ];
  const match = candidates.find(isFile);
  return match ? pathToFileURL(match).href : null;
}

function resolveAlias(specifier, parentURL) {
  if (specifier.startsWith('@/')) {
    return resolveFile(resolve(srcRoot, specifier.slice(2)));
  }

  if (packageAliases[specifier]) {
    return pathToFileURL(packageAliases[specifier]).href;
  }

  if (specifier.startsWith('@resume/core/')) {
    return resolveFile(
      resolve(projectRoot, 'packages/core/src', specifier.slice('@resume/core/'.length))
    );
  }

  // Extensionless or .js relative imports inside our TS sources → .ts files.
  if (
    (specifier.startsWith('./') || specifier.startsWith('../')) &&
    parentURL &&
    parentURL.startsWith('file:')
  ) {
    const parentPath = fileURLToPath(parentURL);
    const inWorkspace =
      parentPath.includes(`${projectRoot}/packages/`) ||
      parentPath.includes(`${projectRoot}/apps/`) ||
      parentPath.includes(`${projectRoot}/src/`) ||
      parentPath.includes(`${projectRoot}/tests/`);
    if (inWorkspace) {
      const raw = specifier.replace(/\.js$/i, '');
      const basePath = resolve(dirname(parentPath), raw);
      return resolveFile(basePath);
    }
  }

  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = resolveAlias(specifier, context.parentURL);
    if (resolved) {
      return nextResolve(resolved, context);
    }
    return nextResolve(specifier, context);
  },
});
