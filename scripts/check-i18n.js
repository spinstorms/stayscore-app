#!/usr/bin/env node
/**
 * Finds app text that has no translation in lib/i18n-dict.json (or is missing a language), so new screens don't ship
 * half in English. Run: node scripts/check-i18n.js [--objects] [--json]
 *
 * It reads app/, components/ and lib/ with the TypeScript parser and collects:
 *   - t('…') / tr('…') keys (including both sides of `cond ? 'a' : 'b'`)
 *   - text inside <Text> (the app-wide Text translates it through tr(); mixed text like {n} hotels becomes "{0} hotels")
 *   - accessibilityLabel / accessibilityHint / placeholder string props, and label/title/sub/body props on components
 *   - Alert.alert titles, messages and button texts
 *   - with --objects, label/title/body/detail… strings in object literals too (noisy: colours, brand names)
 * It also lists literal accessibility labels and Alert strings that are not wrapped in t(): those are never translated,
 * because only <Text> and <TextInput> translate by themselves.
 *
 * New translations go in an i18n-src/*.txt batch (English line, then es|pt-BR|fr|de|it|ar|ja|id|fa|zh-Hans|ko) and
 * python3 scripts/merge-i18n.py.
 */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const ts = require(path.join(root, 'node_modules/typescript'));

const args = new Set(process.argv.slice(2));
const LANGS = ['es', 'pt-BR', 'fr', 'de', 'it', 'ar', 'ja', 'id', 'fa', 'zh-Hans', 'ko'];
const ATTRS = new Set(['accessibilityLabel', 'accessibilityHint', 'placeholder', 'aria-label']);
const PROPS = new Set(['title', 'label', 'subtitle', 'sub', 'caption', 'message', 'hint', 'body', 'description', 'cta', 'text', 'heading', 'kicker', 'emptyText', 'buttonLabel', 'actionLabel']);
const OBJ_KEYS = /^(title|label|sub|subtitle|body|text|caption|desc|description|hint|kicker|heading|blurb|tip|cta|eyebrow|question|answer|detail|summary|note)$/;
const EDGE = /^([\s↗→←✕›‹»«·•|:\-–—▶★☆✓✗()]*)([\s\S]*?)([\s↗→←✕›‹»«·•|:\-–—▶★☆✓✗()]*)$/;
const HOLE = '\u0001';

const found = [];
const unwrapped = [];

function walk(dir, files) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) {
      if (f.name !== 'node_modules' && f.name !== '__tests__') walk(p, files);
    } else if (/\.tsx?$/.test(f.name) && !/\.d\.ts$|\.test\./.test(f.name)) files.push(p);
  }
  return files;
}

const strOf = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null);
function leaves(n, acc) {
  if (!n) return acc;
  const s = strOf(n);
  if (s != null) acc.push(s);
  else if (ts.isParenthesizedExpression(n)) leaves(n.expression, acc);
  else if (ts.isConditionalExpression(n)) {
    leaves(n.whenTrue, acc);
    leaves(n.whenFalse, acc);
  } else if (ts.isBinaryExpression(n) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(n.operatorToken.kind)) {
    leaves(n.left, acc);
    leaves(n.right, acc);
  } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) leaves(n.right, acc);
  return acc;
}
const isTr = (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && /^(t|tr)$/.test(n.expression.text);

for (const file of ['app', 'components', 'lib'].flatMap((d) => walk(path.join(root, d), []))) {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const rel = path.relative(root, file);
  const at = (n) => `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const add = (key, kind, n) => found.push({ key, kind, where: at(n) });
  (function visit(n) {
    if (isTr(n) && n.arguments.length) leaves(n.arguments[0], []).forEach((s) => add(s, 'call', n));
    if (ts.isJsxAttribute(n) && n.initializer) {
      const name = n.name.getText();
      if (ATTRS.has(name) || PROPS.has(name)) {
        const acc = ts.isStringLiteral(n.initializer) ? [n.initializer.text] : ts.isJsxExpression(n.initializer) ? leaves(n.initializer.expression, []) : [];
        acc.forEach((s) => add(s, 'prop', n));
        // a literal label on anything but Text/TextInput is read out in English: it needs t()
        const tag = n.parent.parent.tagName.getText();
        if (ATTRS.has(name) && name !== 'placeholder' && acc.length && !/(^|\.)Text(Input)?$/.test(tag) && /[A-Za-z]{2}/.test(acc.join('')))
          unwrapped.push(`${at(n)}  ${name}="${acc.join('" / "')}"`);
      }
    }
    if (ts.isCallExpression(n) && /(^|\.)Alert\.alert$/.test(n.expression.getText())) {
      const parts = [n.arguments[0], n.arguments[1]];
      const b = n.arguments[2];
      if (b && ts.isArrayLiteralExpression(b))
        for (const el of b.elements)
          if (ts.isObjectLiteralExpression(el))
            for (const p of el.properties) if (ts.isPropertyAssignment(p) && p.name.getText() === 'text') parts.push(p.initializer);
      for (const p of parts) {
        const acc = leaves(p, []);
        acc.forEach((s) => add(s, 'alert', n));
        if (acc.some((s) => /[A-Za-z]{2}/.test(s))) unwrapped.push(`${at(p)}  Alert "${acc.join('" / "')}"`);
        if (p && ts.isTemplateExpression(p)) unwrapped.push(`${at(p)}  Alert ${p.getText().slice(0, 80)}`);
      }
    }
    if (args.has('--objects') && ts.isPropertyAssignment(n) && OBJ_KEYS.test(n.name.getText())) leaves(n.initializer, []).forEach((s) => add(s, 'object', n));
    if (ts.isJsxElement(n) && /(^|\.)Text$/.test(n.openingElement.tagName.getText())) {
      const kids = n.children.filter((k) => !(ts.isJsxText(k) && k.containsOnlyTriviaWhiteSpaces));
      if (kids.length && kids.every((k) => ts.isJsxText(k) || (ts.isJsxExpression(k) && strOf(k.expression) != null))) {
        add(kids.map((k) => (ts.isJsxText(k) ? k.text : strOf(k.expression))).join(''), 'text', n);
      } else if (kids.length) {
        if (kids.every((k) => ts.isJsxText(k) || ts.isJsxExpression(k)))
          add(kids.map((k) => (ts.isJsxText(k) ? k.text : strOf(k.expression) ?? HOLE)).join(''), 'text', n);
        for (const k of kids) {
          if (ts.isJsxText(k)) add(k.text, 'text', k);
          else if (ts.isJsxExpression(k) && !(k.expression && isTr(k.expression))) leaves(k.expression, []).forEach((s) => add(s, 'text', k));
        }
      }
    }
    ts.forEachChild(n, visit);
  })(sf);
}

const dict = JSON.parse(fs.readFileSync(path.join(root, 'lib/i18n-dict.json'), 'utf8'));
const shapes = new Map();
for (const k of Object.keys(dict)) if (/\{\w+\}/.test(k)) shapes.set(k.replace(/\{\w+\}/g, HOLE), k);
const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”').replace(/&lsquo;/g, '‘').replace(/&rsquo;/g, '’').replace(/&hellip;/g, '…').replace(/&nbsp;/g, ' ');
function find(s) {
  if (dict[s]) return s;
  const core = s.match(EDGE)[2];
  if (dict[core]) return core;
  return shapes.get(s) || shapes.get(core) || null;
}

const missing = new Map();
const perLang = Object.fromEntries(LANGS.map((l) => [l, 0]));
for (const f of found) {
  const s = unescape(f.key).replace(/\s+/g, ' ').trim();
  if (!/[A-Za-z]{2}/.test(s.replace(new RegExp(HOLE, 'g'), ''))) continue;
  if (s.includes(HOLE) && !/[A-Za-z]{3}/.test(s.replace(new RegExp(HOLE, 'g'), ''))) continue;
  const hit = find(s);
  const miss = hit ? LANGS.filter((l) => !dict[hit][l]) : LANGS;
  if (!miss.length) continue;
  const key = s.replace(new RegExp(HOLE, 'g'), '{…}');
  if (!missing.has(key)) {
    missing.set(key, { miss, kinds: new Set(), where: [] });
    miss.forEach((l) => perLang[l]++);
  }
  const m = missing.get(key);
  m.kinds.add(f.kind);
  if (m.where.length < 3) m.where.push(f.where);
}

if (args.has('--json')) {
  console.log(JSON.stringify({ perLang, missing: [...missing].map(([key, m]) => ({ key, miss: m.miss, kinds: [...m.kinds], where: m.where })), unwrapped }, null, 1));
} else {
  for (const [key, m] of missing) console.log(`${key}\n    ${m.miss.length === LANGS.length ? 'all languages' : 'missing ' + m.miss.join(', ')} · ${[...m.kinds].join(', ')} · ${m.where.join(', ')}`);
  if (unwrapped.length) {
    console.log(`\nNot wrapped in t(), so never translated (${unwrapped.length}):`);
    unwrapped.forEach((u) => console.log('  ' + u));
  }
  console.log(`\n${missing.size} strings without a full translation. Per language: ${LANGS.map((l) => `${l} ${perLang[l]}`).join(', ')}`);
  console.log('Some are deliberate: brand names, sample input (BA 117, LHR), and text built from many numbers.');
}
