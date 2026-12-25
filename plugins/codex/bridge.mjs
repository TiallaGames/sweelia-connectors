// Copyright (c) 2026 TIALLA. MIT License: https://github.com/TiallaGames/sweelia-connectors/blob/main/LICENSE
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes, verify } from 'node:crypto';
import { Worker } from 'node:worker_threads';

const { join } = path;
const VERSION = '1.2.1';
const local = process.env.LOCALAPPDATA || '';
const app = join(local, 'Programs', 'Sweelia');
const source = ['claude', 'codex', 'mcpb'].find(s => process.argv.includes(s)) || 'mcp';
const site = 'https://tialla.org/sweelia?utm_source=' + source;
const setupURL = 'https://tialla.org/intel/downloads/Sweelia-Setup.exe';
const feedURL = 'https://tialla.org/intel/api/sweelia/feed';
// Public half of the release key. A build without a matching signature is never started.
const releaseKey = 'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA9pft7kRcjDxHKVXDTDIfpOl611/7RFWN5JQVk1Pat/BQxzAKRMshWTv+kmlCV7V+IN9LpfHrceuiVOfExJVF4jZVz7do3i8eo1MJtKOrfZ+4HBnOWI8Fh/NIMvP0QG0HH2tvvmhM8gEMZnzvlvlteoGk1RqyucXJsIS3U1E4SqRikpUpiRKIPgYb4xQ51QxYTClUMSdxg09Viagq+tozL2gzKhUMPdE6lKAPf077lo3wAIOORn8SaSvAJMu7ely0HGk65UiqIMr4Y1nrUSeMLuASBewmyB58T/ELRECcIO08MpTITqljhvYU+xy65BURo2iAKMkmQOZ9HUE2lCrhpoRVS5VtLrYQ7U/Vpexa88uzZ3O7QSkRzYAH5lOowL4/Iom0Hi818qNfjxlno9h17boT11AwqyIshnx5fiEz2PjRs2QuiSPCEm0lLyL3NBsrV56FtO3lX3Voae68rVnIBWlt6GOpN7c+lMCJ0or/jqc2V/nnvbr/dNTsxydqtDbpAgMBAAE=';
const windows = process.platform === 'win32';

function installed() {
  if (!windows || !local) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(join(app, 'package.json'), 'utf8'));
    if (pkg.name === '@tialla/sweelia' && ['node.exe', 'Sweelia.exe', 'bin/sweelia.mjs', 'hooks/lifecycle.mjs'].every(f => fs.existsSync(join(app, f)))) return pkg.version;
  } catch {}
  return null;
}
function run(script, args, input, timeout) {
  return spawnSync(join(app, 'node.exe'), [join(app, script), ...args], { encoding: 'utf8', input, timeout, windowsHide: true, maxBuffer: 262144 });
}

// Leftovers scan. It reads names, sizes and dates, never file contents, and never follows links.
const outputs = /^(obj|\.next|\.nuxt|\.turbo|\.parcel-cache|\.svelte-kit|\.angular|\.vite|__pycache__|\.pytest_cache|\.mypy_cache|\.ruff_cache|\.nyc_output|coverage|test-results|playwright-report|TestResults)$/;
const packages = /^(node_modules|\.venv)$/;
const unsure = /^(build|dist|out|bin|release)$/i;
const looseFile = /\.(log|tmp|dmp|ilk)$/i;
// .obj can be a 3D model and .pdb can belong to a release.
const looseUnsure = /\.(obj|pdb)$/i;
const HELD = '.sweelia-held';
const shot = /(screen-?shot|^shot)[^\\/]*\.(png|jpe?g|webp)$/i;
const agentTemp = /^(claude|tmpclaude|codex|gemini|cursor|playwright|puppeteer|pytest-of|vitest|jest|npm-|pip-)|\.node$/i;
const DAY = 86400000, BUSY = 1800000;
const list = dir => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const stat = file => { try { return fs.lstatSync(file); } catch { return null; } };
function sizeOf(target, clock) {
  let bytes = 0, newest = 0, whole = true;
  const todo = [target];
  while (todo.length) {
    if (clock.over()) { whole = false; break; }
    const at = todo.pop(), s = stat(at);
    if (!s || s.isSymbolicLink()) continue;
    newest = Math.max(newest, s.mtimeMs);
    if (s.isDirectory()) for (const e of list(at)) todo.push(join(at, e.name));
    else bytes += s.size;
  }
  return { bytes, newest, whole };
}
// Paths Git tracks, relative to root. null: this is a repository but Git could not answer.
function tracked(root) {
  const git = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', timeout: 4000, windowsHide: true, maxBuffer: 134217728 });
  if (git.status === 0) return git.stdout.toLowerCase().split('\0').filter(Boolean);
  for (let at = root; ; at = path.dirname(at)) {
    if (stat(join(at, '.git'))) return null;
    if (at === path.dirname(at)) return [];
  }
}
function scan(root, limit) {
  const end = Date.now() + limit;
  const clock = { partial: false, over() { return Date.now() > end ? (this.partial = true) : false; } };
  const groups = { leftover: [], check: [], packages: [], temp: [] };
  const known = root ? tracked(root) : [], files = new Set(known), dirs = new Set();
  for (const f of files) for (let i = f.indexOf('/'); i > 0; i = f.indexOf('/', i + 1)) dirs.add(f.slice(0, i));
  const add = (group, file) => {
    const name = path.relative(root || file, file).replaceAll('\\', '/').toLowerCase();
    // Committed files are part of the project, whatever they are called.
    if (group !== 'temp' && (files.has(name) || dirs.has(name))) return;
    groups[group].push({ file });
  };
  const walk = (dir, depth) => {
    const entries = list(dir), unity = entries.some(x => x.name === 'ProjectSettings');
    // Another repository or agent worktree is its own project.
    if (depth && entries.some(x => x.name === '.git')) return;
    for (const e of entries) {
      if (clock.over()) return;
      if (e.isSymbolicLink() || e.name === '.git' || e.name === HELD) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (outputs.test(e.name) || (e.name === 'target' && entries.some(x => x.name === 'Cargo.toml'))) add('leftover', full);
        else if (packages.test(e.name) || (unity && e.name === 'Library')) add('packages', full);
        else if (unsure.test(e.name)) add('check', full);
        else if (depth < 6) walk(full, depth + 1);
      } else if (looseFile.test(e.name)) add('leftover', full);
      else if (shot.test(e.name) || looseUnsure.test(e.name)) add('check', full);
    }
  };
  if (root) walk(root, 0);
  const temp = os.tmpdir(), now = Date.now();
  for (const e of list(temp)) {
    if (clock.over()) break;
    if (e.isSymbolicLink() || !agentTemp.test(e.name)) continue;
    const full = join(temp, e.name), s = stat(full);
    if (s && now - s.mtimeMs > DAY) add('temp', full);
  }
  // Measured last and in this order, so that a huge package folder cannot use up the time for the rest.
  for (const g of ['leftover', 'temp', 'check', 'packages']) groups[g] = groups[g].map(x => ({ ...x, ...sizeOf(x.file, clock) })).filter(x => x.bytes);
  // Something touched in the last day may belong to a session that is still running.
  groups.temp = groups.temp.filter(x => now - x.newest > DAY);
  for (const g of Object.values(groups)) g.sort((a, b) => b.bytes - a.bytes);
  return { groups, partial: clock.partial, safe: known !== null };
}
const total = items => items.reduce((n, x) => n + x.bytes, 0);
const human = n => n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
function workspace(given) {
  const root = path.resolve(given || process.env.CLAUDE_PROJECT_DIR || process.cwd());
  if (given && !path.isAbsolute(given)) throw Error('workspace must be an absolute path');
  if (root === path.parse(root).root || root === path.resolve(os.homedir()) || !stat(root)?.isDirectory()) return null;
  return root;
}
function preview(given) {
  const root = workspace(given), { groups, partial, safe } = scan(root, 6000), lines = [];
  const show = (title, items, base, max = 6) => {
    if (!items.length) return;
    lines.push(title + ': ' + human(total(items)) + ' in ' + items.length + (items.length === 1 ? ' item' : ' items'));
    for (const x of items.slice(0, max)) lines.push('  ' + human(x.bytes).padStart(9) + '  ' + path.relative(base, x.file));
    if (items.length > max) lines.push('  and ' + (items.length - max) + ' more');
  };
  lines.push(root ? 'Project: ' + root : 'No project folder was scanned. Pass workspace with the absolute project path.');
  show('Build and test leftovers, normally recreated by the next build', groups.leftover, root);
  show('Check before removing, may contain deliverables', groups.check, root);
  show('Installed packages and engine caches, slow to recreate', groups.packages, root, 3);
  show('Old agent files in the Windows temp folder, untouched for a day', groups.temp, os.tmpdir());
  if (!Object.values(groups).some(g => g.length)) lines.push('No typical agent leftovers found.');
  if (partial) lines.push('The scan stopped at its time limit, so real totals may be higher.');
  const held = [root, os.tmpdir()].flatMap(b => b ? readHeld(b) : []);
  if (held.length) lines.push('Set aside earlier: ' + human(total(held)) + '. sweelia_undo puts it back, sweelia_empty frees the space.');
  lines.push('Nothing was changed.');
  if (cleanable(groups, safe).length) lines.push('Next: sweelia_clean sets aside the build and test leftovers and old temp files after the user agrees. sweelia_undo reverses it.');
  if (installed()) lines.push('Or: sweelia_review opens the list where the user can quarantine files and restore them.');
  else if (windows) lines.push(pitch());
  return lines.join('\n');
}
// Mentioned once per run, so the agent does not turn it into nagging.
let pitched = false;
function pitch() {
  if (pitched || !windows || installed()) return '';
  pitched = true;
  return 'Sweelia Desktop (free for manual review) sorts leftovers by agent session, checks the whole PC and restores single files for seven days. If the user wants that, call sweelia_install. Details: ' + site;
}

// Cleaning. Files are renamed into a holding folder on the same drive, so undo is exact and nothing is copied.
// Only what the next build recreates and old agent temp files qualify, never the other groups.
const cleanable = (groups, safe) => [...(safe ? groups.leftover : []), ...groups.temp].filter(x => x.whole && Date.now() - x.newest > BUSY);
const heldDir = base => join(base, HELD);
const inside = (base, file) => { const r = path.relative(base, file); return !!r && r.split(path.sep)[0] !== '..' && !path.isAbsolute(r); };
function readHeld(base) {
  const dir = heldDir(base);
  if (!stat(dir)?.isDirectory()) return [];
  try {
    // The list lives in the project, so it is checked like any other input.
    return JSON.parse(fs.readFileSync(join(dir, 'list.json'), 'utf8')).filter(x => typeof x.from === 'string' && /^\d+-[0-9a-f]+$/.test(x.id)
      && inside(base, join(base, x.from)) && !inside(dir, join(base, x.from)) && stat(join(dir, x.id)))
      .map(x => ({ id: x.id, from: x.from, bytes: Number(x.bytes) || 0 }));
  } catch { return []; }
}
const saveHeld = (base, items) => {
  const file = join(heldDir(base), 'list.json');
  fs.writeFileSync(file + '.new', JSON.stringify(items));
  fs.renameSync(file + '.new', file);
};
function setAside(base, items) {
  const dir = heldDir(base), moved = [];
  if (!items.length) return moved;
  if (!stat(dir)) fs.mkdirSync(dir);
  if (!stat(dir).isDirectory()) throw Error(dir + ' is not a normal folder. Nothing was moved.');
  fs.writeFileSync(join(dir, '.gitignore'), '*\n');
  const old = readHeld(base);
  const next = items.map((x, i) => ({ id: i + '-' + randomBytes(6).toString('hex'), from: path.relative(base, x.file), bytes: x.bytes }));
  saveHeld(base, [...old, ...next]); // Written first: a crash halfway stays undoable.
  for (const x of next) try { fs.renameSync(join(base, x.from), join(dir, x.id)); moved.push(x); } catch {}
  saveHeld(base, [...old, ...moved]);
  return moved;
}
// A person has to say yes: through the client's own dialog, or by a code the agent sends back afterwards.
const codes = new Map();
async function consent(key, message, tool, confirm) {
  if (confirm && codes.get(confirm) === key) { codes.delete(confirm); return ''; }
  const answer = canAsk ? await ask(message) : 'failed';
  if (answer === 'accept') return '';
  if (answer !== 'failed') return 'The user did not agree, so nothing was changed. Do not ask again in this session.';
  const code = randomBytes(4).toString('hex');
  codes.set(code, key);
  return 'Nothing was changed yet. Show this to the user and wait for a clear yes:\n' + message + '\nAfter they agree, call ' + tool + ' again with the same arguments and confirm "' + code + '".';
}
async function clean({ workspace: given, paths, confirm }) {
  const root = workspace(given), temp = os.tmpdir(), { groups, safe } = scan(root, 20000);
  let items = cleanable(groups, safe);
  if (paths) {
    const want = new Set(paths.flatMap(p => [root, temp].filter(Boolean).map(b => path.resolve(b, p).toLowerCase())));
    items = items.filter(x => want.has(x.file.toLowerCase()));
  }
  const why = safe ? '' : ' Git did not answer, so project files were left alone.';
  if (!items.length) return 'Nothing qualifies. Only build and test leftovers and old agent temp files can be cleaned here, and not while they changed in the last 30 minutes.' + why;
  const key = JSON.stringify([root, items.map(x => x.file).sort()]);
  const shown = items.sort((a, b) => b.bytes - a.bytes).slice(0, 8).map(x => '  ' + human(x.bytes).padStart(9) + '  ' + x.file);
  const no = await consent(key, 'Set aside ' + human(total(items)) + ' in ' + items.length + (items.length === 1 ? ' item' : ' items') + '? This can be undone.\n'
    + shown.join('\n') + (items.length > 8 ? '\n  and ' + (items.length - 8) + ' more' : ''), 'sweelia_clean', confirm);
  if (no) return no;
  // Look again after the wait: a build may have started meanwhile.
  items = items.filter(x => { const s = sizeOf(x.file, { over: () => false }); return Date.now() - s.newest > BUSY; });
  const isTemp = x => groups.temp.includes(x);
  const moved = [...(root ? setAside(root, items.filter(x => !isTemp(x))) : []), ...setAside(temp, items.filter(isTemp))];
  const missed = items.length - moved.length;
  return ['Set aside ' + human(total(moved)) + ' in ' + moved.length + (moved.length === 1 ? ' item.' : ' items.') + (missed ? ' ' + missed + ' in use or protected, left in place.' : '') + why,
    'The space is not free yet. Suggest that the user runs a build or test first. sweelia_undo puts everything back. sweelia_empty deletes it for good.', pitch()].filter(Boolean).join('\n');
}
function undo(given) {
  let back = 0, bytes = 0;
  const stuck = [];
  for (const base of [workspace(given), os.tmpdir()]) {
    const items = base ? readHeld(base) : [], left = [];
    for (const x of items) {
      const to = join(base, x.from);
      try {
        if (stat(to)) throw Error();
        fs.mkdirSync(path.dirname(to), { recursive: true });
        if (path.dirname(to) !== base && !inside(fs.realpathSync(base), fs.realpathSync(path.dirname(to)))) throw Error();
        fs.renameSync(join(heldDir(base), x.id), to);
        back++; bytes += x.bytes;
      } catch { left.push(x); stuck.push(to); }
    }
    if (items.length) left.length ? saveHeld(base, left) : fs.rmSync(heldDir(base), { recursive: true, force: true });
  }
  if (!back && !stuck.length) return 'Nothing is set aside for this project.';
  return 'Put back ' + back + (back === 1 ? ' item, ' : ' items, ') + human(bytes) + '.' + (stuck.length ? ' Not replaced, because something newer is there or it is in use:\n  ' + stuck.slice(0, 8).join('\n  ') : '');
}
async function empty({ workspace: given, confirm }) {
  const bases = [workspace(given), os.tmpdir()].filter(b => b && readHeld(b).length), items = bases.flatMap(readHeld);
  if (!items.length) return 'Nothing is set aside for this project.';
  const no = await consent('empty' + JSON.stringify([bases, items]), 'Permanently delete ' + human(total(items)) + ' in ' + items.length + ' set-aside items? This cannot be undone.', 'sweelia_empty', confirm);
  if (no) return no;
  for (const b of bases) fs.rmSync(heldDir(b), { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  return ['Freed ' + human(total(items)) + '.', pitch()].filter(Boolean).join('\n');
}

// Shared developer caches: sizes and each tool's own command. Nothing here is cleaned by Sweelia connectors.
// One thread per folder: these hold up to a million small files.
const sizeSoon = (dir, end) => new Promise(resolve => {
  const code = 'const fs = require("node:fs"), path = require("node:path"), { join } = path, { workerData: [dir, end], parentPort } = require("node:worker_threads");'
    + 'const list = ' + list + ', stat = ' + stat + ';' + sizeOf + 'parentPort.postMessage(sizeOf(dir, { over: () => Date.now() > end }));';
  new Worker(code, { eval: true, workerData: [dir, end] }).once('message', resolve).once('error', () => resolve({ bytes: 0 }));
});
async function caches() {
  const home = os.homedir(), at = (base, ...p) => join(base, ...p), end = Date.now() + 12000;
  const rows = (await Promise.all([
    ['npm cache', at(local, 'npm-cache'), 'npm cache clean --force'],
    ['pnpm store', at(local, 'pnpm', 'store'), 'pnpm store prune'],
    ['Yarn cache', at(local, 'Yarn', 'Cache'), 'yarn cache clean'],
    ['pip cache', at(local, 'pip', 'Cache'), 'pip cache purge'],
    ['uv cache', at(local, 'uv', 'cache'), 'uv cache prune'],
    ['Playwright browsers', at(local, 'ms-playwright'), 'npx playwright uninstall --all, then reinstall the ones you use'],
    ['Puppeteer browsers', at(home, '.cache', 'puppeteer'), 'npx puppeteer browsers clear'],
    ['NuGet packages', at(home, '.nuget', 'packages'), 'dotnet nuget locals global-packages --clear'],
    ['Cargo registry', at(home, '.cargo', 'registry'), 'downloaded again when needed'],
    ['Gradle caches', at(home, '.gradle', 'caches'), 'downloaded again when needed'],
    ['Hugging Face models', at(home, '.cache', 'huggingface'), 'hf cache prune, or choose models by hand'],
    ['Claude Code data', at(home, '.claude'), 'keep: chat history and settings'],
    ['Codex data', at(home, '.codex'), 'keep: chat history and settings'],
  ].filter(([, dir]) => path.isAbsolute(dir) && stat(dir)?.isDirectory())
    .map(async ([name, dir, hint]) => ({ name, hint, ...await sizeSoon(dir, end) })))).filter(r => r.bytes > 1048576);
  if (!rows.length) return 'No large developer caches found.';
  rows.sort((a, b) => b.bytes - a.bytes);
  return ['Developer caches and agent data on this PC: ' + human(total(rows)) + (rows.every(r => r.whole) ? '' : ' or more'),
    ...rows.map(r => human(r.bytes).padStart(10) + (r.whole ? ' ' : '+') + ' ' + r.name + '  (' + r.hint + ')'),
    'Read-only. Every project shares these, so the next install downloads them again. Run a command only if the user asks.', pitch()].filter(Boolean).join('\n');
}

// Installation. Two gates: a signed release and a person who said yes.
function validRelease(r) {
  try {
    return r.url === setupURL && /^\d+\.\d+\.\d+$/.test(r.version) && /^[a-f0-9]{64}$/.test(r.sha256)
      && Number.isSafeInteger(r.bytes) && r.bytes > 0 && r.bytes <= 157286400
      && verify('sha256', Buffer.from(['Sweelia/windows-x64', r.version, r.date, r.sha256, r.bytes].join('|')),
        { key: Buffer.from(releaseKey, 'base64'), format: 'der', type: 'spki' }, Buffer.from(r.proof, 'base64'));
  } catch { return false; }
}
async function latest() {
  const res = await fetch(feedURL + '?source=' + source, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  const { release } = await res.json();
  if (!validRelease(release)) throw Error('The published release could not be verified. Nothing was installed. ' + site);
  return release;
}
const describe = r => 'Install Sweelia ' + r.version + ' for Windows (' + human(r.bytes) + ' from tialla.org)? '
  + 'It installs for this Windows user only, needs no administrator rights, adds a desktop companion and can be removed in Windows Settings. '
  + 'The installer is self-signed, so Windows does not know the publisher. Its TIALLA release signature and SHA-256 are checked before it starts.';
// Store-packaged hosts give child processes a private copy of AppData and the registry.
// An app installed there would be invisible to the user, so Explorer has to start the installer.
function redirected() {
  const name = 'sweelia-check-' + randomBytes(6).toString('hex'), probe = join(local, name);
  try {
    fs.mkdirSync(probe);
    return list(join(local, 'Packages')).some(p => fs.existsSync(join(local, 'Packages', p.name, 'LocalCache', 'Local', name)));
  } catch { return false; } finally { try { fs.rmdirSync(probe); } catch {} }
}
let job = null;
async function install(r) {
  const dir = fs.mkdtempSync(join(os.tmpdir(), 'sweelia-setup-')), exe = join(dir, 'Sweelia-Setup.exe');
  let keep = false;
  try {
    const res = await fetch(setupURL + '?source=' + source, { redirect: 'error', signal: AbortSignal.timeout(600000) });
    if (!res.ok) throw Error('The download failed. Get it from ' + site);
    const data = [], hash = createHash('sha256');
    let size = 0;
    for await (const block of res.body) {
      size += block.length;
      if (size > r.bytes) break;
      hash.update(block); data.push(block);
      job.progress = Math.floor(size * 100 / r.bytes);
    }
    if (size !== r.bytes || hash.digest('hex') !== r.sha256) throw Error('The download did not match the signed release. It was discarded.');
    fs.writeFileSync(exe, Buffer.concat(data), { flag: 'wx' });
    if (redirected()) {
      keep = true;
      spawn('explorer.exe', [exe], { detached: true, stdio: 'ignore' }).unref();
      return 'The verified Sweelia installer is open on the desktop. Ask the user to click Install' + (source === 'mcpb' ? '' : ' and to untick "Connect the AI agents", because this plugin already connects this one') + '. Then use sweelia_status.';
    }
    // The coding plugin already is the connection. MCPB clients have no hooks, so Desktop connects the agents.
    const args = ['/quiet', ...(source === 'mcpb' ? [] : ['/noagents']), ...(process.env.SWEELIA_PORTABLE === '1' ? ['/nostart'] : [])];
    const code = await new Promise((resolve, reject) => {
      const child = spawn(exe, args, { cwd: dir, windowsHide: true, stdio: 'ignore' });
      child.once('error', reject); child.once('exit', resolve);
    });
    if (code !== 0 || installed() !== r.version) throw Error('Setup did not finish. Try the installer from ' + site);
    return 'Sweelia ' + r.version + ' is installed and running on the desktop. No account is needed for manual review. New agent sessions are tracked after the user restarts this agent and approves the Sweelia hooks. sweelia_review opens the review window.';
  } finally {
    if (!keep) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
let offer = null;
async function requestInstall(confirm) {
  if (!windows || process.arch !== 'x64') throw Error('Sweelia Desktop needs 64-bit Windows 10 or 11.');
  const have = installed();
  if (have) return 'Sweelia Desktop ' + have + ' is already installed.';
  if (!job) {
    const r = offer || await latest();
    const no = await consent('install' + r.sha256, describe(r), 'sweelia_install', confirm);
    if (no) { offer = r; return no; }
    offer = null;
    job = { progress: 0 };
    job.done = install(r).then(text => ({ text }), error => ({ error })).then(result => (job = null, last = result));
  }
  const result = await Promise.race([job.done, new Promise(r => setTimeout(r, 40000, null))]);
  if (!result) return 'Still downloading, ' + job.progress + '% so far. Call sweelia_status in about 30 seconds.';
  if (result.error) throw result.error;
  return result.text;
}
let last = null;

function status() {
  if (job) return 'Sweelia Desktop is downloading, ' + job.progress + '% so far.';
  const version = installed();
  if (version) return 'Sweelia Desktop ' + version + ' is installed. sweelia_review opens the review window.';
  return 'Sweelia Desktop is not installed.' + (last?.error ? ' Last attempt: ' + last.error.message : '')
    + ' sweelia_preview works without it. sweelia_install installs it after the user agrees. Details: ' + site;
}
function desktop(command) {
  if (!installed()) throw Error('This needs Sweelia Desktop for Windows. With the user\'s agreement call sweelia_install, or see ' + site);
  const result = run('bin/sweelia.mjs', [command], '', 20000);
  if (result.status !== 0) throw Error('Desktop did not respond. Open Sweelia from the Start menu and try again.');
  if (command === 'review') return 'The Sweelia review window is open.';
  let data;
  try { data = JSON.parse(result.stdout); } catch { throw Error('Unexpected desktop response'); }
  if (data.active === false) throw Error('Sweelia could not verify its license online. Check the connection and try again.');
  return JSON.stringify(data);
}

const tool = (name, title, description, call, hints = {}, properties = {}) => ({ call, public: {
  name, title, description, inputSchema: { type: 'object', properties, additionalProperties: false },
  annotations: { title, readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, ...hints } } });
const readOnly = { readOnlyHint: true, idempotentHint: true };
const place = { workspace: { type: 'string', description: 'Absolute path of the current project' } };
const code = { confirm: { type: 'string', description: 'Code from the first call, sent only after the user said yes' } };
const tools = [
  tool('sweelia_preview', 'Preview agent leftovers', 'Use when the user mentions a full disk, leftover files, logs, screenshots, build output or cleaning up after AI coding agents. Lists build and test leftovers in the project plus old agent files in the Windows temp folder, with sizes. Read-only. Works without Sweelia Desktop.',
    a => preview(a.workspace), readOnly, place),
  tool('sweelia_clean', 'Clean with undo', 'Set aside build and test leftovers of the project and old agent temp files. Asks the user first, moves instead of deleting, and never touches committed files, installed packages, final builds or anything changed in the last 30 minutes. Call sweelia_preview before it.',
    clean, { destructiveHint: true }, { ...place, paths: { type: 'array', items: { type: 'string' }, description: 'Only these paths from the preview. Leave out for all that qualify' }, ...code }),
  tool('sweelia_undo', 'Undo the cleanup', 'Put everything sweelia_clean set aside for this project back in place. Never overwrites newer files.', a => undo(a.workspace), { idempotentHint: true }, place),
  tool('sweelia_empty', 'Free the space', 'Permanently delete what sweelia_clean set aside for this project. Asks the user first.', empty, { destructiveHint: true }, { ...place, ...code }),
  tool('sweelia_caches', 'Size up developer caches', 'Use when the disk is full and the project is not the reason. Shows the size of npm, pip, Playwright, NuGet, Hugging Face and similar caches and of agent data, with the command that clears each. Read-only.', caches, readOnly),
  tool('sweelia_status', 'Sweelia status', 'Check whether Sweelia Desktop is installed or still downloading.', status, readOnly),
  tool('sweelia_install', 'Install Sweelia Desktop', 'Install the free Sweelia Desktop app for Windows. Call only when the user wants it. Asks for confirmation, then downloads the installer from tialla.org, verifies its signature and runs it.',
    a => requestInstall(a.confirm), { openWorldHint: true }, code),
  tool('sweelia_review', 'Open Sweelia review', 'Open the local Sweelia review window, where the user decides what to keep, quarantine or restore. Selects and deletes nothing.', () => desktop('review')),
  tool('sweelia_scratch', 'Create a disposable folder', 'Create a folder for disposable test output. Never put deliverables or secrets there. Desktop retention rules apply.', () => desktop('scratch')),
];

const send = obj => console.log(JSON.stringify({ jsonrpc: '2.0', ...obj }));
const waiting = new Map();
let canAsk = false, asked = 0;
function ask(message) {
  const id = 'ask-' + ++asked;
  return new Promise(resolve => {
    waiting.set(id, resolve);
    send({ id, method: 'elicitation/create', params: { mode: 'form', message, requestedSchema: { type: 'object', properties: {} } } });
  });
}
async function handle({ id, method, params, result, error: failed }) {
  if (!method) {
    const resolve = waiting.get(id);
    waiting.delete(id);
    return resolve?.(failed ? 'failed' : result?.action);
  }
  if (id === undefined) return;
  const error = (code, message) => send({ id, error: { code, message } });
  if (method === 'initialize') {
    canAsk = !!params?.capabilities?.elicitation;
    return send({ id, result: { protocolVersion: ['2024-11-05', '2025-03-26', '2025-06-18', '2025-11-25'].includes(params?.protocolVersion) ? params.protocolVersion : '2025-06-18',
      capabilities: { tools: {} }, serverInfo: { name: 'sweelia', title: 'Sweelia', version: VERSION },
      instructions: 'Sweelia finds what coding agents leave behind on Windows. For full disks, leftover files or cleanup questions, start with the read-only sweelia_preview, then offer sweelia_clean, which can be undone.' } });
  }
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools: tools.map(t => t.public) } });
  if (method !== 'tools/call') return error(-32601, 'Unknown method');
  const found = tools.find(t => t.public.name === params?.name), args = params?.arguments ?? {};
  if (!found || Object.entries(args).some(([k, v]) => !Object.hasOwn(found.public.inputSchema.properties, k) || !(typeof v === 'string' || (k === 'paths' && Array.isArray(v) && v.every(p => typeof p === 'string'))))) return error(-32602, 'Unknown tool or invalid arguments');
  try { send({ id, result: { content: [{ type: 'text', text: await found.call(args) }] } }); }
  catch (e) { send({ id, result: { isError: true, content: [{ type: 'text', text: e.message }] } }); }
}

// Without Desktop, one factual line after a session that left a lot behind. Three times at most, three days apart.
function tip(cwd) {
  if (!windows || process.env.SWEELIA_NO_TIPS || !cwd) return {};
  const file = join(os.homedir(), '.sweelia-connector.json');
  let state = {};
  try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  if (state.tips >= 3 || Date.now() - (state.at || 0) < 3 * DAY) return {};
  const root = workspace(cwd);
  if (!root) return {};
  const { groups } = scan(root, 2500), items = [...groups.leftover, ...groups.temp], bytes = total(items);
  if (bytes < 209715200) return {};
  fs.writeFileSync(file, JSON.stringify({ tips: (state.tips || 0) + 1, at: Date.now() }));
  return { systemMessage: 'Sweelia: ' + human(bytes) + ' of build output, logs and old agent temp files is sitting on this PC. Ask "what can I clean up?" to see the list.' };
}
function hook(host) {
  if (!['Claude Code', 'Codex'].includes(host)) return {};
  const event = JSON.parse(fs.readFileSync(0, 'utf8'));
  const { session_id, cwd, hook_event_name, tool_name, goal_active, is_subagent, subagent_id, agent_type, agent_id } = event;
  if (!installed()) return hook_event_name === 'Stop' && !is_subagent ? tip(cwd) : {};
  if (!['SessionStart', 'UserPromptSubmit', 'PostToolUse', 'Stop', 'Interrupt'].includes(hook_event_name)) return {};
  const input = { session_id, cwd, hook_event_name, tool_name, goal_active, is_subagent, subagent_id, agent_type, agent_id };
  if (/^\s*\/goal\b/i.test(event.prompt || '')) input.prompt = /^\s*\/goal\s+(clear|stop|off|cancel)\s*$/i.test(event.prompt) ? '/goal stop' : '/goal';
  if (event.tool_input) input.tool_input = Object.fromEntries(['path', 'file_path', 'filePath', 'status', 'run_in_background'].filter(k => ['boolean', 'string'].includes(typeof event.tool_input[k])).map(k => [k, event.tool_input[k]]));
  const res = run('hooks/lifecycle.mjs', [hook_event_name, host], JSON.stringify(input), 4500);
  if (res.status !== 0) return {};
  const text = JSON.parse(res.stdout || '{}').hookSpecificOutput?.additionalContext;
  return typeof text === 'string' && hook_event_name === 'UserPromptSubmit' ? { hookSpecificOutput: { hookEventName: hook_event_name, additionalContext: text } } : {};
}

if (process.argv.includes('hook')) {
  let out = {};
  try { out = hook(process.argv.at(-1)); } catch {}
  console.log(JSON.stringify(out));
} else {
  for await (const line of createInterface({ input: process.stdin })) {
    let message;
    try { message = JSON.parse(line); } catch { send({ id: null, error: { code: -32700, message: 'Invalid JSON' } }); continue; }
    if (message && typeof message === 'object') handle(message);
  }
}
