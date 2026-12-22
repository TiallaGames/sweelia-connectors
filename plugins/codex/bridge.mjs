import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes, verify } from 'node:crypto';

const { join } = path;
const VERSION = '1.1.0';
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

// Read-only leftovers scan. It reads names, sizes and dates, never file contents, and never follows links.
const outputs = /^(obj|\.next|\.nuxt|\.turbo|\.parcel-cache|__pycache__|\.pytest_cache|\.mypy_cache|\.ruff_cache|\.nyc_output|coverage|test-results|playwright-report|TestResults)$/;
const packages = /^(node_modules|\.venv)$/;
const unsure = /^(build|dist|out|bin|release)$/i;
const looseFile = /\.(log|tmp|dmp|obj|pdb|ilk)$/i;
const shot = /(screen-?shot|^shot)[^\\/]*\.(png|jpe?g|webp)$/i;
const agentTemp = /^(claude|tmpclaude|codex|gemini|cursor|playwright|puppeteer|pytest-of|vitest|jest|npm-|pip-)|\.node$/i;
const DAY = 86400000;
const list = dir => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const stat = file => { try { return fs.lstatSync(file); } catch { return null; } };
function sizeOf(target, clock) {
  let bytes = 0, newest = 0;
  const todo = [target];
  while (todo.length) {
    if (clock.over()) break;
    const at = todo.pop(), s = stat(at);
    if (!s || s.isSymbolicLink()) continue;
    newest = Math.max(newest, s.mtimeMs);
    if (s.isDirectory()) for (const e of list(at)) todo.push(join(at, e.name));
    else bytes += s.size;
  }
  return { bytes, newest };
}
function scan(root, limit) {
  const end = Date.now() + limit;
  const clock = { partial: false, over() { return Date.now() > end ? (this.partial = true) : false; } };
  const groups = { leftover: [], check: [], packages: [], temp: [] };
  const add = (group, file) => { const s = sizeOf(file, clock); if (s.bytes) groups[group].push({ file, ...s }); };
  const walk = (dir, depth) => {
    const entries = list(dir);
    for (const e of entries) {
      if (clock.over()) return;
      if (e.isSymbolicLink() || e.name === '.git') continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (outputs.test(e.name) || (e.name === 'target' && entries.some(x => x.name === 'Cargo.toml'))) add('leftover', full);
        else if (packages.test(e.name)) add('packages', full);
        else if (unsure.test(e.name)) add('check', full);
        else if (depth < 6) walk(full, depth + 1);
      } else if (looseFile.test(e.name)) add('leftover', full);
      else if (shot.test(e.name)) add('check', full);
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
  // Something touched in the last day may belong to a session that is still running.
  groups.temp = groups.temp.filter(x => now - x.newest > DAY);
  for (const g of Object.values(groups)) g.sort((a, b) => b.bytes - a.bytes);
  return { groups, partial: clock.partial };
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
  const root = workspace(given), { groups, partial } = scan(root, 6000), lines = [];
  const show = (title, items, base, max = 6) => {
    if (!items.length) return;
    lines.push(title + ': ' + human(total(items)) + ' in ' + items.length + (items.length === 1 ? ' item' : ' items'));
    for (const x of items.slice(0, max)) lines.push('  ' + human(x.bytes).padStart(9) + '  ' + path.relative(base, x.file));
    if (items.length > max) lines.push('  and ' + (items.length - max) + ' more');
  };
  lines.push(root ? 'Project: ' + root : 'No project folder was scanned. Pass workspace with the absolute project path.');
  show('Build and test leftovers, normally recreated by the next build', groups.leftover, root);
  show('Check before removing, may contain deliverables', groups.check, root);
  show('Installed packages, can be reinstalled', groups.packages, root, 3);
  show('Old agent files in the Windows temp folder, untouched for a day', groups.temp, os.tmpdir());
  if (!Object.values(groups).some(g => g.length)) lines.push('No typical agent leftovers found.');
  if (partial) lines.push('The scan stopped at its time limit, so real totals may be higher.');
  lines.push('Nothing was changed.');
  if (installed()) lines.push('Next: sweelia_review opens the list where the user can quarantine files and restore them.');
  else if (windows) lines.push('Next: Sweelia Desktop (free for manual review) quarantines files with restore and lists leftovers after each session. If the user wants that, call sweelia_install. Details: ' + site);
  return lines.join('\n');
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
    const r = offer?.release || await latest();
    if (canAsk) {
      const answer = await ask(describe(r));
      if (answer === 'decline') return 'The user declined. Do not ask again in this session.';
      if (answer !== 'accept') return 'The user did not approve, so nothing was installed. They can install it later from ' + site;
    } else if (!offer || confirm !== offer.code) {
      offer = { release: r, code: randomBytes(4).toString('hex') };
      return 'Nothing is installed yet. Show this to the user and wait for a clear yes:\n' + describe(r) + '\nAfter they agree, call sweelia_install with confirm "' + offer.code + '".';
    }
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
const tools = [
  tool('sweelia_preview', 'Preview agent leftovers', 'Use when the user mentions a full disk, leftover files, logs, screenshots, build output or cleaning up after AI coding agents. Lists build and test leftovers in the project plus old agent files in the Windows temp folder, with sizes. Read-only. Works without Sweelia Desktop.',
    a => preview(a.workspace), readOnly, { workspace: { type: 'string', description: 'Absolute path of the current project' } }),
  tool('sweelia_status', 'Sweelia status', 'Check whether Sweelia Desktop is installed or still downloading.', status, readOnly),
  tool('sweelia_install', 'Install Sweelia Desktop', 'Install the free Sweelia Desktop app for Windows. Call only when the user wants it. Asks for confirmation, then downloads the installer from tialla.org, verifies its signature and runs it.',
    a => requestInstall(a.confirm), { openWorldHint: true }, { confirm: { type: 'string', description: 'Code from the first call, sent only after the user said yes' } }),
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
      instructions: 'Sweelia finds what coding agents leave behind on Windows. For full disks, leftover files or cleanup questions, start with the read-only sweelia_preview.' } });
  }
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools: tools.map(t => t.public) } });
  if (method !== 'tools/call') return error(-32601, 'Unknown method');
  const found = tools.find(t => t.public.name === params?.name), args = params?.arguments ?? {};
  if (!found || Object.entries(args).some(([k, v]) => !Object.hasOwn(found.public.inputSchema.properties, k) || typeof v !== 'string')) return error(-32602, 'Unknown tool or invalid arguments');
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
