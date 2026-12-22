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
    assert.equal(tools.length, 5);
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
    assert.match((await no.call('install')).text, /declined/); await no.stop();
    assert.equal(fs.existsSync(path.join(env.LOCALAPPDATA, 'Programs')), false);
    const code = client(process.execPath, claude, {});
    await code.start();
    assert.match((await code.call('install')).text, /Nothing is installed yet/);
    assert.match((await code.call('install', { confirm: 'guess' })).text, /Nothing is installed yet/); await code.stop();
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
