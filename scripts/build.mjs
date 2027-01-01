// 彩レシピ 公式HP ビルドスクリプト
// data/ の CSV・JSON を読み、templates/ の型から dist/ に全ページを書き出す。
// 依存パッケージなし（Node.js 20 以上）。
//
// 使い方: node scripts/build.mjs
// 公開先URL（ベースパス）は site.config.json の site_url の1か所で切り替える。
// 手元で確認するときだけ、環境変数 SITE_URL で一時的に上書きできる。

import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'data');
const ASSETS = path.join(ROOT, 'assets');
const TEMPLATES = path.join(ROOT, 'templates');
const STATIC = path.join(ROOT, 'static');

// ---------------------------------------------------------------------------
// 設定（ベースパス）
// ---------------------------------------------------------------------------
const config = JSON.parse(readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const SITE_URL = String(process.env.SITE_URL || config.site_url || '').replace(/\/+$/, '');
let siteUrlObj;
try {
  siteUrlObj = new URL(SITE_URL);
} catch {
  fail([`site.config.json の site_url が正しいURLではありません: "${SITE_URL}"`]);
}
const BASE = siteUrlObj.pathname.replace(/\/+$/, ''); // '' または '/irodori-recipe-site'
const ORIGIN = siteUrlObj.origin;
const href = (p) => BASE + p; // p は '/' から始まるサイト内パス
const absUrl = (p) => ORIGIN + BASE + p;

// ---------------------------------------------------------------------------
// 小さな道具
// ---------------------------------------------------------------------------
function fail(errors) {
  console.error('\n✖ ビルドを中止しました。次の問題を直してください：\n');
  for (const e of errors) console.error('  - ' + e);
  console.error('');
  process.exit(1);
}

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// CSV（RFC 4180 程度）を読む。各行に CSV ファイル上の行番号を付ける。
function parseCsv(text, fileLabel) {
  text = text.replace(/^\uFEFF/, '');
  const records = [];
  let field = '';
  let row = [];
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else {
        if (c === '\n') line++;
        field += c;
      }
      continue;
    }
    if (c === '"') inQuotes = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r') {
      /* CRLF の CR は無視 */
    } else if (c === '\n') {
      row.push(field);
      records.push({ line: rowStartLine, cells: row });
      row = [];
      field = '';
      line++;
      rowStartLine = line;
    } else field += c;
  }
  if (inQuotes) throw new Error(`${fileLabel}: 「"」が閉じられていません`);
  if (field !== '' || row.length) {
    row.push(field);
    records.push({ line: rowStartLine, cells: row });
  }
  const nonEmpty = records.filter((r) => r.cells.some((c) => c.trim() !== ''));
  if (!nonEmpty.length) return { header: [], rows: [] };
  const header = nonEmpty[0].cells.map((h) => h.trim());
  const rows = nonEmpty.slice(1).map((r) => {
    const obj = {};
    header.forEach((h, i) => (obj[h] = (r.cells[i] ?? '').trim()));
    return { line: r.line, extra: r.cells.length > header.length, data: obj };
  });
  return { header, rows };
}

// WebP の幅・高さを読む（VP8 / VP8L / VP8X）
function webpSize(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  if (chunk === 'VP8 ') {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  return null;
}

// PNG の幅・高さを読む
function pngSize(buf) {
  if (buf.toString('latin1', 1, 4) !== 'PNG' || buf.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const imageSizeCache = new Map();
function imageSize(relPath) {
  if (!imageSizeCache.has(relPath)) {
    const buf = readFileSync(path.join(ROOT, relPath));
    const size = webpSize(buf) || pngSize(buf);
    imageSizeCache.set(relPath, size || { width: 0, height: 0 });
  }
  return imageSizeCache.get(relPath);
}

// 型（テンプレート）: {{name}} は文字を安全に置き換え、{{{name}}} はHTMLのまま差し込む
const templateCache = new Map();
function tpl(name) {
  if (!templateCache.has(name)) {
    templateCache.set(name, readFileSync(path.join(TEMPLATES, name), 'utf8'));
  }
  return templateCache.get(name);
}
function render(name, vars) {
  return tpl(name).replace(/\{\{\{\s*([\w.]+)\s*\}\}\}|\{\{\s*([\w.]+)\s*\}\}/g, (m, raw, safe) => {
    const key = raw || safe;
    if (!(key in vars)) throw new Error(`templates/${name}: 値「${key}」が渡されていません`);
    return raw ? String(vars[key] ?? '') : esc(vars[key]);
  });
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
const pad2 = (n) => String(n).padStart(2, '0');
function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return { y, m: mo, d, wd: dt.getUTCDay() };
}
const dateLabel = (p) => `${p.y}年${p.m}月${p.d}日（${WEEKDAYS[p.wd]}）`;
const shortDateLabel = (p) => `${p.m}月${p.d}日`;
const monthId = (y, m) => `${y}-${pad2(m)}`;
const monthLabel = (y, m) => `${y}年${m}月`;
const isHttpsUrl = (s) => /^https:\/\/[^\s]+$/.test(s);

// ---------------------------------------------------------------------------
// データ読み込みと検査
// ---------------------------------------------------------------------------
const errors = [];
const warnings = [];

// site.json
let site;
try {
  site = JSON.parse(readFileSync(path.join(DATA, 'site.json'), 'utf8'));
} catch (e) {
  fail([`data/site.json を読めません: ${e.message}`]);
}
for (const k of ['name', 'name_en', 'concept', 'intro', 'links', 'report_tag', 'group', 'ai_notice']) {
  if (site[k] === undefined || site[k] === '') errors.push(`data/site.json: 「${k}」がありません`);
}
for (const k of ['booth', 'x', 'note']) {
  if (!site.links || !isHttpsUrl(site.links[k] || '')) errors.push(`data/site.json: links.${k} が https:// から始まるURLではありません`);
}
for (const k of ['name', 'kana', 'short', 'cover', 'description']) {
  if (!site.group || !site.group[k]) errors.push(`data/site.json: group.${k} がありません`);
}
if (site.group?.cover && !existsSync(path.join(ASSETS, 'recette-coloree', site.group.cover))) {
  errors.push(`data/site.json: group.cover の画像 assets/recette-coloree/${site.group.cover} がありません`);
}
const BRAND_FILES = ['logo_main.webp', 'og_top.png', 'og_recette_coloree.png', 'favicon.ico', 'favicon_32.png', 'favicon_180.png', 'favicon_192.png', 'favicon_512.png'];
for (const f of BRAND_FILES.map((name) => `brand/${name}`)) {
  if (!existsSync(path.join(ASSETS, f))) errors.push(`画像 assets/${f} がありません`);
}

// models.csv
const MODEL_COLS = ['no', 'key', 'name', 'color', 'card', 'hitokoto'];
const modelsCsv = parseCsv(readFileSync(path.join(DATA, 'models.csv'), 'utf8'), 'data/models.csv');
for (const c of MODEL_COLS) if (!modelsCsv.header.includes(c)) errors.push(`data/models.csv: 列「${c}」がありません`);
const models = [];
for (const { line, data } of modelsCsv.rows) {
  const where = `data/models.csv ${line}行目`;
  for (const c of MODEL_COLS) if (!data[c]) errors.push(`${where}: 「${c}」が空です`);
  if (data.key && !/^[a-z0-9-]+$/.test(data.key)) errors.push(`${where}: key「${data.key}」は半角英小文字・数字・ハイフンにしてください`);
  if (data.color && !/^#[0-9A-Fa-f]{6}$/.test(data.color)) errors.push(`${where}: color「${data.color}」は #RRGGBB の形にしてください`);
  if (data.card && !existsSync(path.join(ASSETS, 'recette-coloree', data.card))) errors.push(`${where}: card の画像 assets/recette-coloree/${data.card} がありません`);
  models.push(data);
}
models.sort((a, b) => Number(a.no) - Number(b.no));
const modelByName = new Map(models.map((m) => [m.name, m]));

// ohayo.csv
const splitMulti = (s) => (s || '').split('・').map((t) => t.trim()).filter(Boolean);
const OHAYO_COLS = ['date', 'key', 'event', 'event_slug', 'title', 'model', 'colors', 'sample', 'x_post', 'x_material', 'booth', 'tags', 'note'];
const OHAYO_REQUIRED = ['date', 'key', 'event', 'event_slug', 'title', 'colors', 'sample', 'x_post'];
const ohayoCsv = parseCsv(readFileSync(path.join(DATA, 'ohayo.csv'), 'utf8'), 'data/ohayo.csv');
for (const c of OHAYO_COLS) if (!ohayoCsv.header.includes(c)) errors.push(`data/ohayo.csv: 1行目（見出し）に列「${c}」がありません`);

const entries = [];
const seen = new Set();
const eventNameBySlug = new Map();
for (const { line, extra, data } of ohayoCsv.rows) {
  const where = `data/ohayo.csv ${line}行目`;
  if (extra) errors.push(`${where}: 列の数が見出しより多いです（「,」が多い、または文字に「,」が入っているなら全体を "" で囲んでください）`);
  for (const c of OHAYO_REQUIRED) if (!data[c]) errors.push(`${where}: 必須の列「${c}」が空です`);
  const p = data.date ? parseDate(data.date) : null;
  if (data.date && !p) errors.push(`${where}: date「${data.date}」は YYYY-MM-DD の形の正しい日付にしてください（例 2026-12-20）`);
  if (data.key && !/^[A-Za-z0-9_]+$/.test(data.key)) errors.push(`${where}: key「${data.key}」は半角英数字とアンダースコアだけにしてください`);
  if (data.event_slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.event_slug)) errors.push(`${where}: event_slug「${data.event_slug}」は半角英小文字・数字・ハイフンだけにしてください`);
  if (data.sample) {
    if (!/^[A-Za-z0-9_]+\.webp$/.test(data.sample)) errors.push(`${where}: sample「${data.sample}」は半角英数字とアンダースコアの .webp ファイル名にしてください`);
    else if (!existsSync(path.join(ASSETS, 'ohayo', data.sample))) errors.push(`${where}: sample の画像 assets/ohayo/${data.sample} がありません`);
    else {
      const size = imageSize(`assets/ohayo/${data.sample}`);
      if (size.width !== 600) warnings.push(`${where}: 見本画像の幅が ${size.width}px です（推奨 600px）`);
    }
    if (p && data.key && data.sample !== `${data.date.replace(/-/g, '')}_${data.key}.webp`) {
      warnings.push(`${where}: sample のファイル名が「YYYYMMDD_KEY.webp」（${data.date.replace(/-/g, '')}_${data.key}.webp）と違います`);
    }
  }
  if (data.x_post && !isHttpsUrl(data.x_post)) errors.push(`${where}: x_post は https:// から始まるURLにしてください`);
  else if (data.x_post && !/^https:\/\/(x|twitter)\.com\//.test(data.x_post)) warnings.push(`${where}: x_post が X（x.com）のURLではありません`);
  if (!splitMulti(data.booth).every(isHttpsUrl)) errors.push(`${where}: booth は https:// から始まるURLにしてください（複数あるときは「・」で区切る）`);
  if (data.colors && !/^\d+$/.test(data.colors)) warnings.push(`${where}: colors「${data.colors}」が数字ではありません`);
  if (data.model && !modelByName.has(data.model)) warnings.push(`${where}: model「${data.model}」は data/models.csv にいない名前です（そのまま表示します）`);
  const id = `${data.date}|${data.key}`;
  if (seen.has(id)) errors.push(`${where}: 同じ date と key の行がすでにあります（${data.date} ${data.key}）`);
  seen.add(id);
  if (data.event_slug && data.event) {
    const prev = eventNameBySlug.get(data.event_slug);
    if (prev && prev !== data.event) warnings.push(`${where}: event_slug「${data.event_slug}」のイベント名が過去の行（${prev}）と違います`);
    if (!prev) eventNameBySlug.set(data.event_slug, data.event);
  }
  if (p) entries.push({ ...data, p, line });
}

// shop_filters.json（商品カタログの絞り込みの選択肢）
let filterGroups = [];
try {
  filterGroups = JSON.parse(readFileSync(path.join(DATA, 'shop_filters.json'), 'utf8')).groups;
  if (!Array.isArray(filterGroups)) throw new Error('groups がありません');
} catch (e) {
  fail([...errors, `data/shop_filters.json を読めません: ${e.message}`]);
}
const SHOP_COLS = ['id', 'title', 'series', 'event_slug', 'items', 'uses', 'colors', 'moods', 'image', 'booth', 'tags', 'note', 'sodamas'];
const SHOP_REQUIRED = ['id', 'title', 'series', 'event_slug', 'items', 'colors', 'moods', 'image', 'booth'];
const SHOP_CLASS_COLS = ['event_slug', 'items', 'uses', 'colors', 'moods'];
const seenParams = new Set(['q']); // q は検索の言葉に使う
for (const g of filterGroups) {
  const where = `data/shop_filters.json グループ「${g.label || g.key || '（名前なし）'}」`;
  for (const k of ['key', 'column', 'param', 'label']) if (!g[k]) errors.push(`${where}: 「${k}」がありません`);
  for (const k of ['key', 'param']) if (g[k] && !/^[a-z][a-z0-9-]*$/.test(g[k])) errors.push(`${where}: ${k}「${g[k]}」は半角英小文字・数字・ハイフンにしてください`);
  if (g.column && !SHOP_CLASS_COLS.includes(g.column)) errors.push(`${where}: column「${g.column}」は分類の列（${SHOP_CLASS_COLS.join('・')}）ではありません`);
  if (seenParams.has(g.param)) errors.push(`${where}: param「${g.param}」はすでに使われています`);
  seenParams.add(g.param);
  if (!Array.isArray(g.options)) {
    errors.push(`${where}: 「options」がありません`);
    g.options = [];
  }
  g.labels = new Map();
  for (const o of g.options) {
    if (!/^[A-Za-z0-9-]+$/.test(o.id || '')) errors.push(`${where}: 選択肢の id「${o.id ?? ''}」は半角英数字・ハイフンにしてください`);
    if (!o.label) errors.push(`${where}: 選択肢「${o.id}」の label がありません`);
    if (o.hex && !/^#[0-9A-Fa-f]{6}$/.test(o.hex)) errors.push(`${where}: 選択肢「${o.id}」の hex は #RRGGBB の形にしてください`);
    if (g.labels.has(o.id)) errors.push(`${where}: 選択肢の id「${o.id}」が重複しています`);
    g.labels.set(o.id, o.label);
  }
}
for (const c of SHOP_CLASS_COLS) {
  if (!filterGroups.some((g) => g.column === c)) errors.push(`data/shop_filters.json: 列「${c}」のグループがありません`);
}

// shop.csv（商品台帳）
const shopCsv = parseCsv(readFileSync(path.join(DATA, 'shop.csv'), 'utf8'), 'data/shop.csv');
for (const c of SHOP_COLS) if (!shopCsv.header.includes(c)) errors.push(`data/shop.csv: 1行目（見出し）に列「${c}」がありません`);
const products = [];
const productLineById = new Map();
for (const { line, extra, data } of shopCsv.rows) {
  const where = `data/shop.csv ${line}行目`;
  if (extra) errors.push(`${where}: 列の数が見出しより多いです（「,」が多い、または文字に「,」が入っているなら全体を "" で囲んでください）`);
  for (const c of SHOP_REQUIRED) if (!data[c]) errors.push(`${where}: 必須の列「${c}」が空です`);
  if (data.id) {
    if (!/^[A-Za-z0-9_-]+$/.test(data.id)) errors.push(`${where}: id「${data.id}」は半角英数字・ハイフン・アンダースコアだけにしてください`);
    if (productLineById.has(data.id)) errors.push(`${where}: id「${data.id}」が ${productLineById.get(data.id)}行目と重複しています`);
    else productLineById.set(data.id, line);
  }
  if (data.booth && !(isHttpsUrl(data.booth) && URL.canParse(data.booth))) errors.push(`${where}: booth「${data.booth}」は https:// から始まるURLにしてください`);
  else if (data.booth && !/(^|\.)booth\.pm$/.test(new URL(data.booth).hostname)) warnings.push(`${where}: booth が BOOTH（booth.pm）のURLではありません`);
  if (data.image) {
    if (!/^[A-Za-z0-9_-]+\.webp$/.test(data.image)) errors.push(`${where}: image「${data.image}」は半角英数字・ハイフン・アンダースコアの .webp ファイル名にしてください`);
    else if (!existsSync(path.join(ASSETS, 'shop', data.image))) errors.push(`${where}: image の画像 assets/shop/${data.image} がありません`);
    else {
      const size = imageSize(`assets/shop/${data.image}`);
      if (size.width !== 600 || size.height !== 600) warnings.push(`${where}: 商品画像が ${size.width}×${size.height}px です（推奨 600×600px）`);
    }
    if (data.id && data.image !== `${data.id}.webp`) warnings.push(`${where}: image のファイル名が「id.webp」（${data.id}.webp）と違います`);
  }
  if (data.sodamas && data.sodamas !== '1') errors.push(`${where}: sodamas は、特典つきなら 1、ないなら空にしてください`);
  const classes = {}; // グループの key → id の一覧
  for (const g of filterGroups) {
    // event_slug は1商品に1つ
    classes[g.key] = g.column === 'event_slug' ? [data.event_slug].filter(Boolean) : splitMulti(data[g.column]);
    for (const id of classes[g.key]) {
      if (!g.labels.has(id)) errors.push(`${where}: ${g.column}「${id}」は data/shop_filters.json の「${g.label}」にない id です`);
    }
  }
  products.push({ ...data, classes, line });
}

if (errors.length) fail(errors);
for (const w of warnings) console.warn('⚠ ' + w);

entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.line - b.line));
const tagsOf = (e) => (e.tags ? e.tags.split('・').map((t) => t.trim()).filter(Boolean) : []);

// ---------------------------------------------------------------------------
// 部品
// ---------------------------------------------------------------------------
const dayPath = (e) => `/ohayo/${e.date}/`;
const entryAnchor = (e) => e.key.toLowerCase().replace(/_/g, '-');
const entryHref = (e, sameDayCount) => href(dayPath(e)) + (sameDayCount > 1 ? `#${entryAnchor(e)}` : '');
const sampleSrc = (e) => href(`/assets/ohayo/${e.sample}`);
const sampleAlt = (e) => `${shortDateLabel(e.p)}のおはV見本「${e.title}」（${e.event}${e.model ? `／${e.model}` : ''}）`;
const entriesByDate = new Map();
for (const e of entries) {
  if (!entriesByDate.has(e.date)) entriesByDate.set(e.date, []);
  entriesByDate.get(e.date).push(e);
}
const countOnDate = (e) => entriesByDate.get(e.date).length;

function modelChip(name) {
  if (!name) return '';
  const m = modelByName.get(name);
  if (!m) return `<span class="model-chip">${esc(name)}</span>`;
  return `<a class="model-chip" style="--c:${esc(m.color)}" href="${href('/recette-coloree/')}#${esc(m.key)}"><span class="model-chip__dot" aria-hidden="true"></span>${esc(m.name)}</a>`;
}
function modelText(name) {
  if (!name) return '';
  const m = modelByName.get(name);
  return `<span class="ohayo-card__model"${m ? ` style="--c:${esc(m.color)}"` : ''}>モデル：${esc(name)}</span>`;
}

function ohayoCard(e) {
  const size = imageSize(`assets/ohayo/${e.sample}`);
  return render('partials/ohayo-card.html', {
    href: entryHref(e, countOnDate(e)),
    img: sampleSrc(e),
    alt: sampleAlt(e),
    width: size.width,
    height: size.height,
    dateLabel: dateLabel(e.p),
    datetime: e.date,
    event: e.event,
    title: e.title,
    modelLine: modelText(e.model),
  });
}
// おはV詳細のBOOTHボタン。2商品以上あるときは、見分けられるように商品名も出す
function boothButtons(e) {
  const urls = splitMulti(e.booth);
  return urls
    .map((url, i) => {
      const name = urls.length > 1 ? products.find((x) => x.booth === url)?.title || `商品${i + 1}` : '';
      const label = name ? `<span>BOOTHで見る<span class="btn__name">${name.split(' ').map((t) => `<span>${esc(t)}</span>`).join(' ')}</span></span>` : 'BOOTHで見る';
      return `<a class="btn btn--booth" href="${esc(url)}" target="_blank" rel="noopener">${label}<span class="sr-only">（新しいタブで開きます）</span></a>`;
    })
    .join('');
}
// 商品カード（BOOTH）
const newestProducts = [...products].reverse(); // 台帳の下にあるほど新しい
const productsOfEvent = (slug) => newestProducts.filter((x) => x.event_slug === slug);
const classLabels = (x, g) => x.classes[g.key].map((id) => g.labels.get(id));
function shopCard(x) {
  const size = imageSize(`assets/shop/${x.image}`);
  const labels = ['event_slug', 'items'].flatMap((col) => {
    const g = filterGroups.find((f) => f.column === col);
    return classLabels(x, g).map((l) => `<li class="shop-label shop-label--${g.key}">${esc(l)}</li>`);
  });
  // 検索の対象：商品名・シリーズ・ひとこと・tags と、全グループの表示名
  const bonus = x.sodamas === '1' ? 'そだマス特典つき' : '';
  const search = [x.title, x.series, x.note, bonus, ...splitMulti(x.tags), ...filterGroups.flatMap((g) => classLabels(x, g))].filter(Boolean).join(' / ');
  return render('partials/shop-card.html', {
    filterAttrs: filterGroups.map((g) => ` data-f-${g.key}="${esc(x.classes[g.key].join(' '))}"`).join(''),
    search,
    img: href(`/assets/shop/${x.image}`),
    alt: `${x.title}の商品画像`,
    width: size.width,
    height: size.height,
    series: x.series,
    title: x.title,
    note: x.note ? `<p class="shop-card__note">${esc(x.note)}</p>` : '',
    labels: labels.join(''),
    bonus: bonus ? `<p class="shop-card__bonus"><a href="${href('/sodamas/')}">${bonus}<span class="sr-only">（${esc(x.title)}・アプリの紹介ページへ）</span></a></p>` : '',
    booth: x.booth,
  });
}
const shopCardList = (list) => (list.length ? `<ul class="shop-list">${list.map(shopCard).join('')}</ul>` : '');

// おはVのページに出す「このイベントの素材（BOOTH）」。同じ event_slug の商品がなければ何も出さない
function eventShopSection(slug, eventName, showName) {
  const list = productsOfEvent(slug);
  if (!list.length) return '';
  const g = filterGroups.find((f) => f.column === 'event_slug');
  return render('partials/event-shop.html', {
    id: `shop-${slug}`,
    name: showName ? `<span class="section__count">${esc(eventName)}</span>` : '',
    cards: shopCardList(list),
    shopHref: g.show ? `${href('/shop/')}?${g.param}=${slug}` : href('/shop/'),
  });
}

const cardList = (list) => (list.length ? `<ul class="card-list">${list.map(ohayoCard).join('')}</ul>` : '');

// お問い合わせフォーム（data/site.json の links.contact_form）。空のあいだはページもリンクも出さない
const FORM = process.env.CONTACT_FORM || site.links.contact_form || '';
if (FORM && !/^https:\/\/(forms\.gle|docs\.google\.com\/forms)\//.test(FORM)) fail([`data/site.json の contact_form がGoogleフォームのURLではありません: "${FORM}"`]);
const extLink = (cls, url, label) => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener">${label}<span class="sr-only">（新しいタブで開きます）</span></a>`;

function navItems(current) {
  const items = [
    ['top', '/', 'トップ'],
    ['ohayo', '/ohayo/', 'おはV'],
    ['shop', '/shop/', '素材を探す'],
    ['sodamas', '/sodamas/', 'アプリ'],
    ['recette', '/recette-coloree/', 'ルセコロ'],
    ['guide', '/guide/', '使い方・規約'],
  ];
  return (
    items
      .map(
        ([id, p, label]) =>
          `<li><a href="${href(p)}"${id === current ? ' aria-current="page"' : ''}>${esc(label)}</a></li>`,
      )
      .join('') +
    `<li><a class="site-nav__ext" href="${esc(site.links.booth)}" target="_blank" rel="noopener">BOOTH<span class="sr-only">（外部サイト・新しいタブで開きます）</span></a></li>`
  );
}

const DEFAULT_OGP = { path: '/assets/brand/og_top.png', alt: `${site.name}（${site.name_en}） ${site.concept}`, card: 'summary_large_image' };

async function writePage(sitePath, { section, title, description, content, ogp = DEFAULT_OGP, ogType = 'website', bodyClass = '' }) {
  const ogpSize = imageSize(ogp.path.replace(/^\//, ''));
  const fullTitle = title ? `${title}｜${site.name}` : `${site.name}（${site.name_en}）｜${site.concept}`;
  const html = render('layout.html', {
    pageTitle: fullTitle,
    description,
    canonical: absUrl(sitePath),
    ogType,
    ogTitle: title || site.name,
    siteName: site.name,
    siteNameEn: site.name_en,
    ogImage: absUrl(ogp.path),
    ogImageWidth: ogpSize.width,
    ogImageHeight: ogpSize.height,
    ogImageAlt: ogp.alt,
    twitterCard: ogp.card,
    base: BASE,
    bodyClass: `page-${section}${bodyClass ? ' ' + bodyClass : ''}`,
    logoSrc: href('/assets/brand/logo_main.webp'),
    hideLogoClass: section === 'top' ? ' site-header--top' : '',
    navItems: navItems(section),
    content,
    xUrl: site.links.x,
    boothUrl: site.links.booth,
    aiNotice: site.ai_notice,
    contactItem: FORM ? `<li><a href="${href('/contact/')}">お問い合わせ</a></li>` : '',
  });
  const file = sitePath === '/404.html' ? path.join(OUT, '404.html') : path.join(OUT, sitePath, 'index.html');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, html);
  pageCount++;
}
let pageCount = 0;

// ---------------------------------------------------------------------------
// 出力の準備（dist を作り直し、画像・CSS・JS をそのままコピー）
// ---------------------------------------------------------------------------
await fs.rm(OUT, { recursive: true, force: true });
await fs.mkdir(OUT, { recursive: true });
await fs.cp(ASSETS, path.join(OUT, 'assets'), { recursive: true }); // 正式原本を加工せずコピー
await fs.cp(STATIC, OUT, { recursive: true });
await fs.writeFile(path.join(OUT, '.nojekyll'), '');

// ---------------------------------------------------------------------------
// トップ
// ---------------------------------------------------------------------------
const latest = [...entries].reverse().slice(0, 3);
await writePage('/', {
  section: 'top',
  title: '',
  description: `${site.concept} ${site.intro.join('')}`,
  content: render('index.html', {
    logoSrc: href('/assets/brand/logo_main.webp'),
    siteName: site.name,
    siteNameEn: site.name_en,
    concept: site.concept,
    introItems: site.intro.map((t) => `<li>${esc(t)}</li>`).join(''),
    welcomeSrc: href('/assets/brand/iromaru_3_welcome.webp'),
    thanksSrc: href('/assets/brand/iromaru_18_thanks_heart.webp'),
    latestCards: cardList(latest) || '<p class="empty">おはVはまだありません。</p>',
    ohayoHref: href('/ohayo/'),
    shopSection: products.length
      ? render('partials/top-shop.html', { cards: shopCardList(newestProducts.slice(0, 3)), shopHref: href('/shop/') })
      : '',
    groupName: site.group.name,
    groupKana: site.group.kana,
    groupShort: site.group.short,
    groupDescription: site.group.description,
    coverSrc: href(`/assets/recette-coloree/${site.group.cover}`),
    memberChips: models.map((m) => `<li>${modelChip(m.name)}</li>`).join(''),
    recetteHref: href('/recette-coloree/'),
    reportTag: site.report_tag,
    base: BASE,
    guideHref: href('/guide/'),
    boothUrl: site.links.booth,
    xUrl: site.links.x,
    noteUrl: site.links.note,
  }),
});

// ---------------------------------------------------------------------------
// おはV：月別カレンダー（/ohayo/ と /ohayo/YYYY-MM/）
// ---------------------------------------------------------------------------
const today = new Date();
let firstMonth, lastMonth;
if (entries.length) {
  firstMonth = { y: entries[0].p.y, m: entries[0].p.m };
  lastMonth = { y: entries.at(-1).p.y, m: entries.at(-1).p.m };
} else {
  firstMonth = lastMonth = { y: today.getFullYear(), m: today.getMonth() + 1 };
}
const months = [];
for (let y = firstMonth.y, m = firstMonth.m; y < lastMonth.y || (y === lastMonth.y && m <= lastMonth.m); m === 12 ? (y++, (m = 1)) : m++) {
  months.push({ y, m, id: monthId(y, m) });
}
const monthSet = new Set(months.map((x) => x.id));
const entriesInMonth = (y, m) => entries.filter((e) => e.p.y === y && e.p.m === m);
const years = [...new Set(months.map((x) => x.y))];

const events = [];
for (const e of entries) {
  let ev = events.find((x) => x.slug === e.event_slug);
  if (!ev) events.push((ev = { slug: e.event_slug, name: e.event, list: [] }));
  ev.list.push(e);
}
const eventPath = (slug) => `/ohayo/event/${slug}/`;
const eventLinks = () =>
  events.length
    ? `<ul class="tag-list tag-list--events">${events
        .map((ev) => `<li><a class="tag" href="${href(eventPath(ev.slug))}">${esc(ev.name)}<span class="tag__count">${ev.list.length}</span></a></li>`)
        .join('')}</ul>`
    : '<p class="empty">まだありません。</p>';

function calendarWeeks(y, m) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [];
  for (let i = 0; i < first; i++) cells.push('<td class="cal__cell cal__cell--blank"></td>');
  for (let d = 1; d <= days; d++) {
    const date = `${y}-${pad2(m)}-${pad2(d)}`;
    const wd = (first + d - 1) % 7;
    const list = entriesByDate.get(date) || [];
    const cls = ['cal__cell'];
    if (wd === 0) cls.push('cal__cell--sun');
    if (wd === 6) cls.push('cal__cell--sat');
    if (list.length) cls.push('cal__cell--has');
    const thumbs = list
      .map((e) => {
        const size = imageSize(`assets/ohayo/${e.sample}`);
        return `<a class="cal__thumb" href="${entryHref(e, list.length)}"><img src="${sampleSrc(e)}" alt="${esc(sampleAlt(e))}" width="${size.width}" height="${size.height}" loading="lazy" decoding="async"></a>`;
      })
      .join('');
    cells.push(
      `<td class="${cls.join(' ')}" data-date="${date}"><span class="cal__day">${d}</span>${thumbs ? `<span class="cal__thumbs cal__thumbs--${Math.min(list.length, 2)}">${thumbs}</span>` : ''}</td>`,
    );
  }
  while (cells.length % 7) cells.push('<td class="cal__cell cal__cell--blank"></td>');
  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(`<tr>${cells.slice(i, i + 7).join('')}</tr>`);
  return rows.join('');
}

function monthNavLink(idx, dir) {
  const target = months[idx];
  const label = dir < 0 ? '前の月' : '次の月';
  if (!target) return `<span class="cal-nav__btn is-disabled" aria-hidden="true">${dir < 0 ? '‹ ' : ''}${label}${dir > 0 ? ' ›' : ''}</span>`;
  return `<a class="cal-nav__btn" href="${href(`/ohayo/${target.id}/`)}" rel="${dir < 0 ? 'prev' : 'next'}">${dir < 0 ? '‹ ' : ''}${label}${dir > 0 ? ' ›' : ''}<span class="sr-only">（${monthLabel(target.y, target.m)}）</span></a>`;
}

function yearLinks(cur) {
  return years
    .map((y) => {
      if (y === cur.y) return `<li><span class="chip is-current" aria-current="true">${y}年</span></li>`;
      // その年でおはVがある最後の月、なければ範囲内の最後の月へ
      const inYear = months.filter((x) => x.y === y);
      const withData = inYear.filter((x) => entriesInMonth(x.y, x.m).length);
      const t = (withData.at(-1) || inYear.at(-1)).id;
      return `<li><a class="chip" href="${href(`/ohayo/${t}/`)}">${y}年</a></li>`;
    })
    .join('');
}
function monthLinks(cur) {
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const id = monthId(cur.y, m);
    const n = entriesInMonth(cur.y, m).length;
    const label = `${m}月${n ? `<span class="chip__count" aria-label="${n}件">${n}</span>` : ''}`;
    if (m === cur.m) out.push(`<li><span class="chip is-current" aria-current="true">${label}</span></li>`);
    else if (monthSet.has(id)) out.push(`<li><a class="chip${n ? ' has-data' : ''}" href="${href(`/ohayo/${id}/`)}">${label}</a></li>`);
    else out.push(`<li><span class="chip is-disabled">${m}月</span></li>`);
  }
  return out.join('');
}

async function writeMonthPage(sitePath, idx, isIndex) {
  const cur = months[idx];
  const list = entriesInMonth(cur.y, cur.m);
  const label = monthLabel(cur.y, cur.m);
  await writePage(sitePath, {
    section: 'ohayo',
    title: isIndex ? 'おはVカレンダー' : `${label}のおはV`,
    description: `彩レシピの「おはようVtuber（おはV）」素材を日付から探せるカレンダー。${label}は${list.length}件。素材はXで無料配布しています。`,
    content: render('ohayo-month.html', {
      heading: isIndex ? 'おはVカレンダー' : `おはVカレンダー ${label}`,
      xUrl: site.links.x,
      monthLabel: label,
      prevLink: monthNavLink(idx - 1, -1),
      nextLink: monthNavLink(idx + 1, 1),
      yearLinks: yearLinks(cur),
      monthLinks: monthLinks(cur),
      weeks: calendarWeeks(cur.y, cur.m),
      count: list.length,
      cards: cardList(list) || `<p class="empty">${esc(label)}のおはVはまだありません。</p>`,
      eventLinks: eventLinks(),
      thinkingSrc: href('/assets/brand/iromaru_10_thinking.webp'),
    }),
  });
}
for (let i = 0; i < months.length; i++) await writeMonthPage(`/ohayo/${months[i].id}/`, i, false);
// /ohayo/ は最新のおはVがある月
await writeMonthPage('/ohayo/', months.length - 1, true);

// ---------------------------------------------------------------------------
// おはV詳細（/ohayo/YYYY-MM-DD/）
// ---------------------------------------------------------------------------
const dates = [...entriesByDate.keys()];
for (let i = 0; i < dates.length; i++) {
  const date = dates[i];
  const list = entriesByDate.get(date);
  const p = list[0].p;
  const multi = list.length > 1;

  const entryHtml = list
    .map((e) => {
      const size = imageSize(`assets/ohayo/${e.sample}`);
      const ev = events.find((x) => x.slug === e.event_slug);
      const others = ev.list.filter((o) => o !== e && o.date !== e.date);
      const otherYears = others.length
        ? `<ul class="other-years">${others
            .map((o) => `<li><a href="${entryHref(o, countOnDate(o))}"><span class="other-years__year">${o.p.y}年</span>${esc(o.title)}</a></li>`)
            .join('')}</ul>`
        : '<p class="muted">ほかの年のおはVは、まだありません。</p>';
      const tags = tagsOf(e);
      return render('partials/ohayo-entry.html', {
        anchor: entryAnchor(e),
        img: sampleSrc(e),
        alt: sampleAlt(e),
        width: size.width,
        height: size.height,
        dateLabel: dateLabel(e.p),
        datetime: e.date,
        headingOpen: multi ? '<h2 class="ohayo-entry__title">' : '<h1 class="ohayo-entry__title">',
        headingClose: multi ? '</h2>' : '</h1>',
        title: e.title,
        event: e.event,
        eventHref: href(eventPath(e.event_slug)),
        modelRow: e.model ? `<div class="spec__row"><dt>モデル</dt><dd>${modelChip(e.model)}</dd></div>` : '',
        colorsRow: e.colors ? `<div class="spec__row"><dt>カラー</dt><dd>${e.colors === "1" ? "1色" : `全${esc(e.colors)}色`}</dd></div>` : '',
        tagsRow: tags.length
          ? `<div class="spec__row"><dt>タグ</dt><dd><ul class="tag-list">${tags.map((t) => `<li><span class="tag">${esc(t)}</span></li>`).join('')}</ul></dd></div>`
          : '',
        note: e.note ? `<p class="bubble">${esc(e.note)}</p>` : '',
        xPost: e.x_post,
        boothButton: boothButtons(e),
        otherYears,
        eventName: e.event,
      });
    })
    .join('');

  const prev = dates[i - 1] ? entriesByDate.get(dates[i - 1]) : null;
  const next = dates[i + 1] ? entriesByDate.get(dates[i + 1]) : null;
  const dayLink = (l, dir) =>
    l
      ? `<a class="day-nav__link day-nav__link--${dir}" href="${href(dayPath(l[0]))}" rel="${dir}"><span class="day-nav__label">${dir === 'prev' ? '‹ 前の日' : '次の日 ›'}</span><span class="day-nav__date">${esc(shortDateLabel(l[0].p))}</span><span class="day-nav__title">${esc(l.map((x) => x.title).join('／'))}</span></a>`
      : `<span class="day-nav__link day-nav__link--${dir} is-disabled" aria-hidden="true"></span>`;

  const first = list[0];
  await writePage(dayPath(first), {
    section: 'ohayo',
    title: multi ? `${shortDateLabel(p)}のおはV` : `${shortDateLabel(p)} ${first.event}「${first.title}」おはV`,
    description: list
      .map((e) => `${dateLabel(e.p)}・${e.event}のおはよう素材「${e.title}」${e.model ? `（モデル：${e.model}）` : ''}。${e.note || ''}`)
      .join(' ') + ' 素材はXで無料配布中。',
    ogType: 'article',
    ogp: { path: `/assets/ohayo/${first.sample}`, alt: sampleAlt(first), card: 'summary_large_image' },
    content: render('ohayo-day.html', {
      calendarHref: href('/ohayo/'),
      monthHref: href(`/ohayo/${monthId(p.y, p.m)}/`),
      monthLabel: monthLabel(p.y, p.m),
      dayLabel: shortDateLabel(p),
      multiHeading: multi ? `<h1 class="page-title">${esc(dateLabel(p))}のおはV</h1>` : '',
      entries: entryHtml,
      eventShop: [...new Map(list.map((e) => [e.event_slug, e.event]))].map(([slug, name], _, all) => eventShopSection(slug, name, all.length > 1)).join(''),
      prevLink: dayLink(prev, 'prev'),
      nextLink: dayLink(next, 'next'),
    }),
  });
}

// ---------------------------------------------------------------------------
// イベント別（/ohayo/event/<slug>/）
// ---------------------------------------------------------------------------
for (const ev of events) {
  const latestOfEvent = ev.list.at(-1);
  await writePage(eventPath(ev.slug), {
    section: 'ohayo',
    title: `「${ev.name}」のおはV`,
    description: `「${ev.name}」の日のおはよう素材を年ごとにまとめています（${ev.list.length}件）。素材はXで無料配布中。`,
    ogp: { path: `/assets/ohayo/${latestOfEvent.sample}`, alt: sampleAlt(latestOfEvent), card: 'summary_large_image' },
    content: render('ohayo-event.html', {
      eventName: ev.name,
      count: ev.list.length,
      calendarHref: href('/ohayo/'),
      cards: cardList([...ev.list].reverse()),
      eventShop: eventShopSection(ev.slug, ev.name, false),
      eventLinks: eventLinks(),
    }),
  });
}

// ---------------------------------------------------------------------------
// 商品カタログ（/shop/）
// 全商品をHTMLに書き出し、絞り込みと検索は static/js/site.js が表示を切り替える
// ---------------------------------------------------------------------------
const filterHtml = filterGroups
  .filter((g) => g.show === true)
  .map((g) => {
    const used = g.options.filter((o) => products.some((x) => x.classes[g.key].includes(o.id))); // 0件の選択肢は出さない
    if (!used.length) return '';
    const buttons = used
      .map(
        (o) =>
          `<button class="filter-btn" type="button" data-value="${esc(o.id)}" aria-pressed="false">${o.hex ? `<span class="filter-btn__color" style="--c:${esc(o.hex)}" aria-hidden="true"></span>` : ''}${esc(o.label)}</button>`,
      )
      .join('');
    return `<div class="filter-group" role="group" aria-labelledby="filter-${g.key}" data-key="${g.key}" data-param="${g.param}"><p class="filter-group__label" id="filter-${g.key}">${esc(g.label)}</p><div class="filter-group__btns">${buttons}</div></div>`;
  })
  .join('');
const eventGroup = filterGroups.find((g) => g.column === 'event_slug');
await writePage('/shop/', {
  section: 'shop',
  title: '素材を探す',
  description: `${site.name}がBOOTHで販売している素材のカタログ。イベントやアイテム、雰囲気から探せます。`,
  content: render('shop.html', {
    filters: filterHtml,
    total: products.length,
    cards: shopCardList(newestProducts) || '<p class="empty">商品はまだありません。</p>',
    ohayoLinks: events
      .filter((ev) => productsOfEvent(ev.slug).length)
      .map((ev) => `<p class="shop-ohayo" data-group="${eventGroup.key}" data-value="${esc(ev.slug)}" hidden><a href="${href(eventPath(ev.slug))}">このイベントのおはV（Xで無料配布） ›</a></p>`)
      .join(''),
    boothUrl: site.links.booth,
    thinkingSrc: href('/assets/brand/iromaru_10_thinking.webp'),
  }),
});

// ---------------------------------------------------------------------------
// ルセコロ
// ---------------------------------------------------------------------------
const coverSize = imageSize(`assets/recette-coloree/${site.group.cover}`);
await writePage('/recette-coloree/', {
  section: 'recette',
  title: `${site.group.short}（${site.group.name}）`,
  description: `${site.group.name}（${site.group.kana}）は${site.group.description} ${models.map((m) => m.name).join('・')}`,
  ogp: { path: '/assets/brand/og_recette_coloree.png', alt: `${site.group.name}（${site.group.kana}） ${site.name}専属モデル${models.length}人の集合イラスト`, card: 'summary_large_image' },
  content: render('recette.html', {
    groupName: site.group.name,
    groupKana: site.group.kana,
    groupShort: site.group.short,
    groupDescription: site.group.description,
    coverSrc: href(`/assets/recette-coloree/${site.group.cover}`),
    coverWidth: coverSize.width,
    coverHeight: coverSize.height,
    count: models.length,
    modelCards: models
      .map((m) => {
        const size = imageSize(`assets/recette-coloree/${m.card}`);
        const own = entries.filter((e) => e.model === m.name);
        return render('partials/model-card.html', {
          key: m.key,
          color: m.color,
          no: m.no,
          name: m.name,
          hitokoto: m.hitokoto,
          img: href(`/assets/recette-coloree/${m.card}`),
          alt: `${m.name}のプロフィールカード（No.${m.no}）`,
          width: size.width,
          height: size.height,
          ohayoLinks: own.length
            ? `<p class="model-card__ohayo">おはV：${own
                .slice(-3)
                .reverse()
                .map((e) => `<a href="${entryHref(e, countOnDate(e))}">${esc(shortDateLabel(e.p))} ${esc(e.title)}</a>`)
                .join('、')}</p>`
            : '',
        });
      })
      .join(''),
    peaceSrc: href('/assets/brand/iromaru_6_wink_peace.webp'),
  }),
});

// ---------------------------------------------------------------------------
// 使い方・規約
// ---------------------------------------------------------------------------
await writePage('/guide/', {
  section: 'guide',
  title: '使い方・規約',
  description: `彩レシピの素材の使い方と簡易利用規約、使用報告タグ「${site.report_tag}」、お問い合わせ先のご案内です。`,
  content: render('guide.html', {
    siteName: site.name,
    reportTag: site.report_tag,
    xUrl: site.links.x,
    boothUrl: site.links.booth,
    aiNotice: site.ai_notice,
    readSrc: href('/assets/brand/iromaru_9_read_note.webp'),
    contactText: FORM ? 'ご質問・ご相談・不具合のお知らせは、お問い合わせフォームからお送りください。' : 'ご質問・ご相談は、XのDM（ダイレクトメッセージ）でお送りください。',
    contactBtn: FORM ? `<a class="btn btn--sub" href="${href('/contact/')}">お問い合わせのページへ</a>` : extLink('btn btn--x', site.links.x, 'XでDMを送る'),
  }),
});

// ---------------------------------------------------------------------------
// アプリの紹介・お問い合わせ
// ---------------------------------------------------------------------------
await writePage('/sodamas/', {
  section: 'sodamas',
  title: 'そだててマスコット！',
  description: '配信するたびに相棒が育つ、ライバーさん向けの無料アプリ。配信の準備、サムネや返礼品の画像づくり、ふりかえりをお手伝いします。',
  ogp: { path: '/assets/sodamas/og_sodamas.png', alt: '配信のおしごとサポートアプリ「そだててマスコット！」', card: 'summary_large_image' },
  content: render('sodamas.html', {
    appUrl: site.links.app,
    guideUrl: site.links.app + 'guide/',
    privacyUrl: site.links.app + 'privacy/',
    shopHref: href('/shop/'),
    img: href('/assets/sodamas'),
    contactLine: FORM ? `  <p>不具合やご要望は、<a href="${href('/contact/')}">お問い合わせ</a>から送れます。</p>` : '',
  }),
});
if (FORM)
  await writePage('/contact/', {
    section: 'contact',
    title: 'お問い合わせ',
    description: '彩レシピの素材、アプリ「そだててマスコット！」、ホームページについてのお問い合わせページです。',
    content: render('contact.html', { formUrl: FORM, guideUrl: site.links.app + 'guide/', mascotSrc: href('/assets/brand/iromaru_9_read_note.webp') }),
  });

// ---------------------------------------------------------------------------
// 404
// ---------------------------------------------------------------------------
await writePage('/404.html', {
  section: 'notfound',
  title: 'ページが見つかりません',
  description: 'お探しのページは見つかりませんでした。',
  content: render('404.html', {
    topHref: href('/'),
    ohayoHref: href('/ohayo/'),
    thinkingSrc: href('/assets/brand/iromaru_10_thinking.webp'),
  }),
});

console.log(`✔ ビルド完了：${pageCount}ページ（おはV ${entries.length}件・${months.length}か月・イベント${events.length}件・商品${products.length}件）→ dist/`);
console.log(`  公開URL: ${SITE_URL}/`);
