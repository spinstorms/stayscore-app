/**
 * Lets a node test load the app's own files as the phone does: "./x" without its ending, .json files, `require`, and
 * empty stand-ins for React Native and Expo. Import this first, then `load('onDeviceAI')`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const STAND_IN = `const p = new Proxy(function () {}, { get: (_t, k) => (k === '__esModule' ? false : k === 'then' ? undefined : k === 'OS' ? 'ios' : k === Symbol.toPrimitive ? () => '' : k === 'select' ? (o) => o.ios ?? o.default : k === 'requireOptionalNativeModule' ? () => globalThis.testBridge ?? null : p), apply: () => p, construct: () => p }); module.exports = p;`;

registerHooks({
  resolve(spec, ctx, next) {
    if (/^(react-native|react|expo|@react-native|@expo|react-native-.*|expo-.*)($|\/|-)/.test(spec) || /\.(webp|png|jpe?g|ttf|mp3|m4a)$/.test(spec)) return { url: 'file:///app-stand-in.cjs', shortCircuit: true, format: 'commonjs' };
    if (spec.startsWith('.') && ctx.parentURL?.startsWith('file:')) {
      const base = fileURLToPath(new URL(spec, ctx.parentURL));
      if (!existsSync(base) || !/\.[a-z]+$/.test(base)) {
        for (const end of ['.ts', '.tsx', '.json', '/index.ts']) if (existsSync(base + end)) return { url: pathToFileURL(base + end).href, shortCircuit: true };
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url === 'file:///app-stand-in.cjs') return { format: 'commonjs', source: STAND_IN, shortCircuit: true };
    if (/\.tsx?$/.test(url) && !url.includes('__tests__')) {
      const out = ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
        fileName: fileURLToPath(url),
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true, resolveJsonModule: true },
      });
      return { format: 'commonjs', source: out.outputText, shortCircuit: true };
    }
    return next(url, ctx);
  },
});

/** one of the app's lib files, as the phone would run it */
export const load = (name) => require(`../../${name}.ts`);
