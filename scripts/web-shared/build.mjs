/**
 * Builds the website's copy of the app's comparison logic:
 *   node scripts/web-shared/build.mjs [path to the website repo]
 * writes assets/stayodds-near-core.js there. Run it again after changing lib/compareNearby.ts, lib/aroundYou.ts or the
 * airports. Needs esbuild (npx fetches it): npx -y -p esbuild@0.25.0 node scripts/web-shared/build.mjs
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const site = process.argv[2] || path.join(os.homedir(), 'tmp', 'uncharted-itinerary-live');
const bin = (process.env.PATH || '').split(':').find((p) => fs.existsSync(path.join(p, '..', 'esbuild', 'package.json')));
const esbuild = createRequire(path.join(bin ? path.join(bin, '..') : root, 'x.js'))('esbuild');

// the words, in every language, from the app's own dictionary
const WORDS = JSON.parse(fs.readFileSync(path.join(here, 'words-list.json'), 'utf8'));
const dict = JSON.parse(fs.readFileSync(path.join(root, 'lib', 'i18n-dict.json'), 'utf8'));
const words = {};
for (const w of WORDS) if (dict[w]) words[w] = dict[w]; else console.log('no translation:', w);
fs.writeFileSync(path.join(here, 'words.json'), JSON.stringify(words));

const KEEP = /compareNearby|aroundYou|whereYouAre|privateIslands|airports(More)?$|nearby$|satelliteCorridor|units$|words\.json/;
await esbuild.build({
  entryPoints: [path.join(here, 'entry.ts')],
  outfile: path.join(site, 'assets', 'stayodds-near-core.js'),
  bundle: true, format: 'esm', minify: true, target: 'es2020', charset: 'utf8',
  define: { __DEV__: 'false', 'process.env.EXPO_OS': '"web"', fetch: 'soFetch' },
  banner: { js: '/* Made from the StayOdds app by stayscore-app/scripts/web-shared/build.mjs. Do not edit here. */' },
  inject: [path.join(here, 'shim.js')],
  plugins: [{
    name: 'app-shims',
    setup(b) {
      b.onResolve({ filter: /async-storage/ }, () => ({ path: 'storage', namespace: 'shim' }));
      b.onResolve({ filter: /.*/ }, (a) => (a.kind === 'entry-point' || a.namespace === 'shim' || path.isAbsolute(a.path) || KEEP.test(a.path) ? null : { path: a.path, namespace: 'shim' }));
      b.onLoad({ filter: /^storage$/, namespace: 'shim' }, () => ({ contents: 'export default { getItem: async (k) => { try { return localStorage.getItem(k) } catch { return null } }, setItem: async (k, v) => { try { localStorage.setItem(k, v) } catch {} }, removeItem: async (k) => { try { localStorage.removeItem(k) } catch {} } }' }));
      // anything else the app's files touch (native modules, the hotel store) is not used by these functions
      b.onLoad({ filter: /.*/, namespace: 'shim' }, (a) => ({ contents: /airportsWorld/.test(a.path) ? 'module.exports = { WORLD_AIRPORTS: "", WORLD_TZ: [] }' : /deviceCurrency/.test(a.path) ? `exports.deviceRegion = () => { try { if (/London|Belfast|Jersey|Guernsey|Isle_of_Man/.test(Intl.DateTimeFormat().resolvedOptions().timeZone)) return 'GB'; return new Intl.Locale(navigator.language).region || ''; } catch { return ''; } }` : /react-native/.test(a.path) ? 'module.exports = { Platform: { OS: "web", Version: 0 }, Linking: {} }' : 'module.exports = {}' }));
    },
  }],
});
console.log('built', fs.statSync(path.join(site, 'assets', 'stayodds-near-core.js')).size, 'bytes');
