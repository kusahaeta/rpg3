// ふりーむ！のブラウザゲームに上げる zip を作る
//   node freem/build.mjs
// → freem/build/game/（中身）と freem/build/nyanko-fantasy-freem.zip（これを上げる。zip のすぐ下に index.html）
//
// ふりーむの決まり（freem/Freem.md）に合わせて、Web 版から次を変える：
// ・index.html は script の読みこみだけにする（文を書かない・manifest を外す）。「スマホを横にしてね」は js/freem.js で作る
// ・js/freem.js を先に読み、言語を変えたときに読みこみなおさないようにする（読みこみなおすとゲームの URL が切れる）
// ・使える形のファイルだけを入れる（半角英数字の名前・小文字の拡張子）
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'freem', 'build');
const GAME = join(OUT, 'game');
const ZIP = join(OUT, 'nyanko-fantasy-freem.zip');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(GAME, { recursive: true });

// ゲームのファイル（Android・iPhone のアプリに写すのと同じもの。manifest は使わない）
const skip = src => /(^|\/)\.DS_Store$/.test(src);
for (const d of ['css', 'js', 'vendor']) cpSync(join(ROOT, d), join(GAME, d), { recursive: true, filter: src => !skip(src) });
cpSync(join(ROOT, 'freem', 'freem.js'), join(GAME, 'js', 'freem.js'));

// index.html：文と manifest を外し、js/freem.js をいちばん先に読む
let html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const cut = (re, what) => { if (!re.test(html)) throw new Error(`index.html に ${what} が見つからない`); html = html.replace(re, ''); };
cut(/\s*<link rel="manifest"[^>]*>/, 'manifest');
cut(/\s*<meta name="(mobile-web-app-capable|apple-mobile-web-app-[a-z-]+)"[^>]*>/g, 'ホーム画面用の meta');
cut(/\s*<div id="rotate">[\s\S]*?<\/small><\/div>/, '「スマホを横にしてね」');
const first = '<script src="vendor/three-bundle.js"></script>';
if (!html.includes(first)) throw new Error('index.html の最初の script が見つからない');
html = html.replace(first, `<script src="js/freem.js"></script>\n  ${first}`);
writeFileSync(join(GAME, 'index.html'), html);

// 使えるファイルか調べる
const OK_EXT = new Set(['html', 'js', 'css', 'png', 'jpg', 'gif', 'webp', 'json', 'txt']);
const files = [];
const walk = d => readdirSync(d).forEach(n => { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : files.push(relative(GAME, p)); });
walk(GAME);
const bad = files.filter(f => !/^[A-Za-z0-9._\/-]+$/.test(f) || f.length > 150 || !OK_EXT.has(f.split('.').pop()));
if (bad.length) throw new Error('ふりーむで使えないファイル：\n' + bad.join('\n'));

// 外へつながる所がないか（URL を読みこむ・飛ぶ）
const outside = files.filter(f => /\.(html|js|css)$/.test(f)).filter(f => {
  const s = readFileSync(join(GAME, f), 'utf8');
  return /(src|href)\s*=\s*["']https?:|url\(\s*["']?https?:|fetch\(\s*["']https?:|location\.href\s*=|window\.open\(/.test(s);
});
if (outside.length) throw new Error('外へつながる書き方がある：\n' + outside.join('\n'));

// ふりーむが「Web サイト」とみなして NG にしやすいもの（フォーム・リンク・表のタグ、ダイアログ、読みこみなおし）がないか。
// ゲームのコードだけを見る（three.js の中は調べない）。押せる所は div role="button"、お知らせは NoticeScreen で作る
const NG = [
  [/<(button|input|select|textarea|form|label|table|a|dialog|iframe)[\s>/]/i, 'フォーム・リンク・表のタグ'],
  [/(^|[^.\w])(alert|confirm|prompt)\((?!\)\s*\{)/, 'alert・confirm・prompt'],
  [/location\.reload\(|window\.open\(|location\.href\s*=/, '読みこみなおし・ページの移動'],
];
const ngHits = [];
for (const f of files.filter(f => /\.(html|js|css)$/.test(f) && !f.startsWith('vendor/'))) {
  const s = readFileSync(join(GAME, f), 'utf8').split('\n');
  s.forEach((line, i) => NG.forEach(([re, what]) => { if (re.test(line)) ngHits.push(`${f}:${i + 1}（${what}）${line.trim().slice(0, 80)}`); }));
}
// lang.js の location.reload は、ふりーむ版では通らない（NYANKO_PLATFORM で LangLaterScreen へ）
const ngLeft = ngHits.filter(h => !/^js\/lang\.js:.*読みこみなおし/.test(h));
if (ngLeft.length) throw new Error('ふりーむで NG になりやすい書き方がある：\n' + ngLeft.join('\n'));

// zip：フォルダごとではなく、中身をそのまま入れる（zip のすぐ下に index.html）
// Mac のよけいなファイル（__MACOSX・._〜・.DS_Store）を入れるとふりーむで止められる。Finder の「圧縮」で作らないこと
execFileSync('zip', ['-r', '-X', '-q', ZIP, '.', '-x', '*.DS_Store', '__MACOSX/*', '*/._*', '._*'], { cwd: GAME });
const entries = execFileSync('unzip', ['-Z1', ZIP], { encoding: 'utf8' }).split('\n').filter(Boolean);
const junk = entries.filter(e => /(^|\/)(__MACOSX|\._[^/]*|\.DS_Store)(\/|$)/.test(e));
if (junk.length) throw new Error('zip に Mac のよけいなファイルが入った：\n' + junk.join('\n'));
if (!entries.includes('index.html')) throw new Error('zip のすぐ下に index.html がない');
const mb = n => (n / 1048576).toFixed(1) + 'MB';
const total = files.reduce((a, f) => a + statSync(join(GAME, f)).size, 0);
console.log(`${files.length} ファイル・${mb(total)} → ${relative(ROOT, ZIP)}（${mb(statSync(ZIP).size)}）`);
if (!existsSync(ZIP)) throw new Error('zip ができなかった');
