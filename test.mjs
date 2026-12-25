// node test.mjs            offline checks
// node test.mjs --install  also downloads and installs the public build into a throwaway profile
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'sweelia-connector-test-'));
const env = { ...process.env, LOCALAPPDATA: path.join(box, 'Local'), APPDATA: path.join(box, 'Roaming'), USERPROFILE: path.join(box, 'home'), TEMP: path.join(box, 'temp'), TMP: path.join(box, 'temp'), SWEELIA_PORTABLE: '1' };
delete env.CLAUDE_PROJECT_DIR;
for (const d of ['Local', 'Roaming', 'home', 'temp', 'project/obj', 'project/dist', 'project/src', 'project/node_modules/x']) fs.mkdirSync(path.join(box, d), { recursive: true });
const project = path.join(box, 'project');
const write = (rel, size) => fs.writeFileSync(path.join(box, rel), Buffer.alloc(size, 1));
write('project/obj/a.obj', 3e6); write('project/run.log', 1e6); write('project/dist/app.exe', 2e6); write('project/src/main.js', 5e6); write('project/node_modules/x/i.js', 4e6);
write('temp/old.node', 7e6); write('temp/new.node', 7e6); write('temp/unrelated.bin', 7e6);
fs.utimesSync(path.join(box, 'temp/old.node'), new Date(Date.now() - 3 * 864e5), new Date(Date.now() - 3 * 864e5));

function client(command, args, capabilities, onAsk) {
  const child = spawn(command, args, { env, cwd: box, stdio: ['pipe', 'pipe', 'inherit'] }), pending = new Map();
  let n = 0;
  const post = m => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  createInterface({ input: child.stdout }).on('line', line => {
    const m = JSON.parse(line);
    if (m.method === 'elicitation/create') return post({ id: m.id, result: { action: onAsk(m.params.message) } });
    pending.get(m.id)?.(m); pending.delete(m.id);
  });
  const rpc = (method, params) => new Promise(r => { pending.set(++n, r); post({ id: n, method, params }); });
  const call = async (name, args = {}) => { const r = await rpc('tools/call', { name: 'sweelia_' + name, arguments: args }); return r.error ? r : { text: r.result.content[0].text, isError: !!r.result.isError }; };
  return { rpc, call, start: () => rpc('initialize', { protocolVersion: '2025-06-18', capabilities }), stop: () => new Promise(r => { child.once('exit', r); child.stdin.end(); }) };
}
const claude = [path.join(here, 'plugins/claude/bridge.mjs'), 'claude'];
const codex = JSON.parse(fs.readFileSync(path.join(here, 'plugins/codex/.mcp.json'))).mcpServers.sweelia;
try {
  const before = JSON.stringify(fs.readdirSync(project, { recursive: true }));
  for (const [command, args, source] of [[process.execPath, claude, 'claude'], [codex.command, codex.args, 'codex'], [process.execPath, [path.join(here, 'bundle/bridge.mjs'), 'mcpb'], 'mcpb']]) {
    const c = client(command, args, {});
    await c.start();
    const { result: { tools } } = await c.rpc('tools/list');
    assert.equal(tools.length, 9);
    for (const t of tools) assert.equal(typeof t.annotations.readOnlyHint === 'boolean' && typeof t.annotations.destructiveHint === 'boolean' && !!t.title, true);
    const { text } = await c.call('preview', { workspace: project });
    assert.match(text, /leftovers[^\n]*3\.8 MB in 2 items/);
    assert.match(text, /Check before removing[^\n]*1\.9 MB/);
    assert.match(text, /old\.node/);
    assert.doesNotMatch(text, /new\.node|unrelated|main\.js/);
    assert.match(text, new RegExp('utm_source=' + source + '\\b'));
    assert.match((await c.call('status')).text, /not installed/);
    assert.equal((await c.call('review')).isError, true);
    assert.equal((await c.call('preview', { workspace: 'relative' })).isError, true);
    assert.match((await c.call('preview', { workspace: env.USERPROFILE })).text, /No project folder/);
    assert.equal((await c.call('preview', { other: 'x' })).error.code, -32602);
    await c.stop();
  }
  assert.equal(JSON.stringify(fs.readdirSync(project, { recursive: true })), before);
  console.log('ok  three entries, preview, limits');

  // Cleaning: a repository with committed look-alikes, a nested worktree, a 3D model and a link to files elsewhere.
  const git = (...a) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'core.autocrlf=false', ...a], { cwd: project, env }).status, 0);
  const old = () => { for (const n of [...fs.readdirSync(project, { recursive: true }), '.']) { const f = path.join(project, n); if (!n.startsWith('.git')) fs.utimesSync(f, new Date(Date.now() - 72e5), new Date(Date.now() - 72e5)); } };
  const tree = () => fs.readdirSync(project, { recursive: true }).filter(n => !n.startsWith('.git')).sort().join('\n');
  for (const d of ['coverage', 'other/obj', 'outside', 'sub/__pycache__']) fs.mkdirSync(path.join(d === 'outside' ? box : project, d), { recursive: true });
  write('project/coverage/kept.txt', 1000); write('project/committed.log', 1000); write('project/model.obj', 1000);
  write('project/other/obj/x.bin', 1000); write('project/sub/__pycache__/a.pyc', 1000); write('outside/precious.txt', 1000);
  fs.writeFileSync(path.join(project, 'other/.git'), 'gitdir: elsewhere');
  fs.symlinkSync(path.join(box, 'outside'), path.join(project, 'obj/link'), 'junction');
  git('init', '-q'); git('add', 'coverage', 'committed.log', 'src'); git('commit', '-qm', 'x');
  {
    const c = client(process.execPath, claude, {}), at = { workspace: project };
    await c.start();
    fs.renameSync(path.join(box, 'temp/old.node'), path.join(box, 'old.node'));
    assert.match((await c.call('clean', at)).text, /Nothing qualifies/); // everything is fresh
    old();
    const full = tree(), first = (await c.call('clean', at)).text;
    assert.match(first, /Nothing was changed yet[^]*in 3 items/); assert.equal(tree(), full);
    assert.doesNotMatch(first, /coverage|committed|model|other|dist|node_modules/);
    assert.match((await c.call('clean', { ...at, confirm: 'guess' })).text, /Nothing was changed yet/);
    const code = first.match(/confirm "(\w+)"/)[1];
    assert.match((await c.call('clean', { ...at, paths: ['run.log'], confirm: code })).text, /Nothing was changed yet/); // a code fits one plan
    assert.equal(tree(), full);
    assert.match((await c.call('clean', { ...at, confirm: code })).text, /Set aside 3\.8 MB in 3 items/);
    for (const f of ['coverage/kept.txt', 'committed.log', 'model.obj', 'other/obj/x.bin', 'dist/app.exe', 'node_modules/x/i.js']) assert.ok(fs.existsSync(path.join(project, f)), f);
    assert.equal(fs.existsSync(path.join(project, 'obj')), false);
    assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: project, env, encoding: 'utf8' }).stdout.includes('sweelia'), false);
    assert.match((await c.call('preview', at)).text, /Set aside earlier: 3\.8 MB/);
    write('project/run.log', 5); // the next build wrote a new one
    assert.match((await c.call('undo', at)).text, /Put back 2 items[^]*run\.log/);
    assert.equal(fs.statSync(path.join(project, 'run.log')).size, 5);
    fs.rmSync(path.join(project, 'run.log'));
    assert.match((await c.call('undo', at)).text, /Put back 1 item,/);
    assert.equal(tree(), full);
    await c.stop();

    const yes = client(process.execPath, claude, { elicitation: {} }, () => 'accept');
    await yes.start(); old();
    assert.match((await yes.call('clean', { ...at, paths: ['obj', '../outside', 'dist'] })).text, /in 1 item\./);
    assert.match((await yes.call('empty', at)).text, /Freed/);
    assert.ok(fs.existsSync(path.join(box, 'outside/precious.txt')));
    assert.equal(fs.existsSync(path.join(project, '.sweelia-held')), false);
    // A list that came with someone else's repository cannot write outside the project.
    fs.mkdirSync(path.join(project, '.sweelia-held')); write('project/.sweelia-held/0-aa', 9);
    fs.writeFileSync(path.join(project, '.sweelia-held/list.json'), JSON.stringify([{ id: '0-aa', from: '../planted.txt', bytes: 9 }, { id: '../src', from: 'x', bytes: 1 }]));
    assert.match((await yes.call('undo', at)).text, /Nothing is set aside/);
    assert.equal(fs.existsSync(path.join(box, 'planted.txt')), false);
    fs.rmSync(path.join(project, '.sweelia-held'), { recursive: true });
    await yes.stop();
    const no = client(process.execPath, claude, { elicitation: {} }, () => 'decline'), same = tree();
    await no.start();
    assert.match((await no.call('clean', at)).text, /did not agree/); assert.equal(tree(), same);
    fs.mkdirSync(path.join(env.LOCALAPPDATA, 'npm-cache')); write('Local/npm-cache/x', 2e6);
    assert.match((await no.call('caches')).text, /1\.9 MB\s+npm cache/);
    await no.stop();
    fs.mkdirSync(path.join(project, 'obj'), { recursive: true });
  }
  console.log('ok  cleaning asks, spares project files, and is undone exactly');

  const hook = (event, extra = {}) => { const r = spawnSync(process.execPath, [claude[0], 'hook', 'Claude Code'], { env: { ...env, ...extra }, input: JSON.stringify({ hook_event_name: event, cwd: project }), encoding: 'utf8' }); return JSON.parse(r.stdout); };
  assert.deepEqual(hook('Stop'), {});
  fs.writeFileSync(path.join(project, 'obj/big.obj'), Buffer.alloc(220 * 1048576, 1));
  assert.deepEqual(hook('Stop', { SWEELIA_NO_TIPS: '1' }), {});
  assert.deepEqual(hook('UserPromptSubmit'), {});
  assert.match(hook('Stop').systemMessage, /MB of build output/);
  assert.deepEqual(hook('Stop'), {});
  console.log('ok  session tip shows once and can be turned off');

  if (process.argv.includes('--install')) {
    const no = client(process.execPath, claude, { elicitation: {} }, () => 'decline');
    await no.start();
    assert.match((await no.call('install')).text, /did not agree/); await no.stop();
    assert.equal(fs.existsSync(path.join(env.LOCALAPPDATA, 'Programs')), false);
    const code = client(process.execPath, claude, {});
    await code.start();
    assert.match((await code.call('install')).text, /Nothing was changed yet/);
    assert.match((await code.call('install', { confirm: 'guess' })).text, /Nothing was changed yet/); await code.stop();
    assert.equal(fs.existsSync(path.join(env.LOCALAPPDATA, 'Programs')), false);
    console.log('ok  nothing installs without a yes');
    let question = '';
    const yes = client(process.execPath, claude, { elicitation: {} }, m => (question = m, 'accept'));
    await yes.start();
    const began = Date.now();
    let r = await yes.call('install');
    while (/Still downloading/.test(r.text)) { await new Promise(x => setTimeout(x, 3000)); r = await yes.call('status'); if (/is downloading/.test(r.text)) r.text = 'Still downloading'; }
    assert.match(question, /self-signed/);
    assert.match(r.text, /installed/); assert.equal(r.isError, false);
    assert.match((await yes.call('install')).text, /already installed/);
    assert.match((await yes.call('scratch')).text, /"path"/);
    assert.match((await yes.call('preview', { workspace: project })).text, /sweelia_review opens/);
    assert.equal(fs.readdirSync(env.TEMP).some(n => n.startsWith('sweelia-setup-')), false);
    await yes.stop();
    console.log('ok  verified install in ' + Math.round((Date.now() - began) / 1000) + ' s: ' + r.text.slice(0, 60));
  }
} finally { fs.rmSync(box, { recursive: true, force: true, maxRetries: 8, retryDelay: 300 }); }
