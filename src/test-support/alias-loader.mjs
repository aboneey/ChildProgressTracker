// Test-only module resolver.
//
// The app is written for a bundler, which Node's test runner is not. This hook adds
// the three behaviours the app relies on so tests can load real source files and
// mock.module() can replace modules by their real specifiers:
//
//   "@/x"            -> "<repo>/src/x"       (the "paths" alias in tsconfig.json)
//   "./x" or "../x"  -> "./x.ts" / "./x/index.ts"   (extensionless relative imports)
//   "next/x"         -> "next/x.js"          (the next package has no "exports" map)
//
// Used only by `npm test`; never imported by the app.

import { existsSync } from "node:fs";
import { dirname, resolve as resolvePath } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const srcRoot = resolvePath(dirname(fileURLToPath(import.meta.url)), "..");
const candidates = [".ts", ".tsx", "/index.ts", "/index.tsx"];

function withExtension(base) {
  if (existsSync(base) && /\.[a-z]+$/.test(base)) {
    return base;
  }
  return candidates.map((ext) => base + ext).find((path) => existsSync(path));
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const found = withExtension(resolvePath(srcRoot, specifier.slice(2)));
    if (found) {
      return nextResolve(pathToFileURL(found).href, context);
    }
  }

  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL) {
    const parent = dirname(fileURLToPath(context.parentURL));
    const found = withExtension(resolvePath(parent, specifier));
    if (found) {
      return nextResolve(pathToFileURL(found).href, context);
    }
  }

  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (specifier.startsWith("next/") && !specifier.endsWith(".js")) {
      return nextResolve(`${specifier}.js`, context);
    }
    throw error;
  }
}
