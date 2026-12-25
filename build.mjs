import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
function put(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value, null, 2) + '\n');
}
const bridge = fs.readFileSync('bridge.mjs', 'utf8').replace(/\r\n/g, '\n');
const version = bridge.match(/VERSION = '([\d.]+)'/)[1];
const repo = 'https://github.com/TiallaGames/sweelia-connectors';
const name = 'sweelia', author = { name: 'TIALLA', email: 'hello@tialla.org', url: 'https://tialla.org' };
const description = 'Find and clean up what AI coding agents leave behind: logs, screenshots, build output and temp files. Cleans build leftovers with undo and sizes up developer caches. No account needed.';
const keywords = ['cleanup', 'disk-space', 'disk-full', 'build-artifacts', 'temp-files', 'logs', 'windows', 'claude-code', 'codex'];
const base = { name, version, description, author, homepage: 'https://tialla.org/sweelia', repository: repo, license: 'SEE LICENSE IN LICENSE', keywords };
const icon = fs.readFileSync('plugins/claude/.claude-plugin/icon.png');
const tools = [['preview', 'List agent leftovers with sizes, read-only'], ['clean', 'Set build leftovers aside after the user agrees'], ['undo', 'Put everything back'], ['empty', 'Delete what was set aside, after the user agrees'], ['caches', 'Size up developer caches, read-only'], ['status', 'Check the desktop app'], ['install', 'Install the desktop app after the user agrees'], ['review', 'Open the review window'], ['scratch', 'Create a disposable folder']];

const skill = `---
name: cleanup
description: Use when the user mentions a full disk, low disk space, leftover files, logs, screenshots, build output or temp files, or asks what to clean up after an AI coding agent or a finished task. Sweelia lists the leftovers with sizes and can set them aside with undo.
---
1. Call sweelia_preview with \`workspace\` set to the absolute path of the current project. Report the total and the largest items. It never deletes anything.
2. Point out items marked "check before removing". They may contain deliverables.
3. If the user wants to act, call sweelia_clean. It asks the user, then moves build and test leftovers and old agent temp files aside. Pass \`paths\` when they want only some. Do not delete the other groups yourself.
4. Suggest a build or test run. sweelia_undo puts everything back. sweelia_empty frees the space for good and asks first.
5. If the project is not what fills the disk, call sweelia_caches.
6. With Sweelia Desktop installed, sweelia_review opens its window for sessions, single files and restore. Without it, mention the free app at most once and call sweelia_install only after the user says yes.

Use sweelia_scratch only for disposable output. Do not read chat histories or file contents.
`;
put('.claude-plugin/marketplace.json', { name: 'tialla', owner: author, metadata: { description }, plugins: [{ ...base, category: 'productivity', source: './plugins/claude' }] });
put('.agents/plugins/marketplace.json', { name: 'tialla', interface: { displayName: 'TIALLA' }, plugins: [{ name, source: { source: 'local', path: './plugins/codex' }, category: 'Developer Tools', policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' } }] });
for (const kind of ['claude', 'codex']) {
  const claude = kind === 'claude', root = claude ? '${CLAUDE_PLUGIN_ROOT}' : '${PLUGIN_ROOT}', dir = 'plugins/' + kind + '/';
  const command = 'node "' + root + '/bridge.mjs" hook "' + (claude ? 'Claude Code' : 'Codex') + '"';
  const hooks = {};
  for (const event of ['SessionStart', 'UserPromptSubmit', 'PostToolUse', 'Stop', ...(claude ? [] : ['Interrupt'])])
    hooks[event] = [{ hooks: [{ type: 'command', command, timeout: 6 }] }];
  put(dir + '.' + kind + '-plugin/plugin.json', claude ? { ...base, icon: './.claude-plugin/icon.png' } : {
    ...base, hooks: './hooks/hooks.json', mcpServers: './.mcp.json', skills: './skills/',
    interface: { displayName: 'Sweelia', shortDescription: 'Clean up after your coding agents', longDescription: description, developerName: 'TIALLA', category: 'Developer Tools',
      websiteURL: 'https://tialla.org/sweelia', privacyPolicyURL: repo + '/blob/main/PRIVACY.md', brandColor: '#6A3DB1', logo: './assets/icon.png', composerIcon: './assets/icon.png',
      defaultPrompt: ['What did the last session leave behind?', 'What is filling up my disk?', 'Clean up build leftovers, with undo'] } });
  put(dir + 'hooks/hooks.json', { hooks });
  // Codex 0.166 on Windows expands hook paths but leaves MCP arguments literal.
  // Include the readable stdio entry directly so it never resolves from a user's project.
  // Comments and indentation are left out to fit; bridge.mjs next to it is the full text.
  const inline = bridge.replace(/^\s*\/\/.*\n/gm, '').replace(/^ +/gm, '');
  if (!claude && inline.length > 30000) throw Error('The Codex entry must fit in one Windows command line');
  put(dir + '.mcp.json', { mcpServers: { sweelia: { command: 'node', args: claude ? [root + '/bridge.mjs', kind] : ['--input-type=module', '--eval', inline, kind] } } });
  fs.rmSync(dir + 'skills', { recursive: true, force: true });
  put(dir + 'skills/cleanup/SKILL.md', skill);
  put(dir + 'bridge.mjs', bridge);
  if (!claude) put(dir + 'assets/icon.png', icon);
  put(dir + 'README.md', fs.readFileSync('README.md', 'utf8').replace(/\]\((PRIVACY\.md|LICENSE)\)/g, '](' + repo + '/blob/main/$1)').replace(/src="assets\//g, 'src="https://raw.githubusercontent.com/TiallaGames/sweelia-connectors/main/assets/'));
}
// The Claude directory takes local servers, hooks and scripts only from Verified organizations.
// This edition is instructions alone: Claude lists leftovers with its own file tools.
const lite = 'plugins/claude-directory/';
put(lite + '.claude-plugin/plugin.json', { ...base, version: '1.0.2', displayName: 'Sweelia', icon: './.claude-plugin/icon.png',
  description: 'Find what AI coding agents leave behind on Windows: logs, screenshots, build output and old temp files. Read-only list with sizes and advice on what to keep.',
  privacyPolicyUrl: base.repository + '/blob/main/PRIVACY.md', supportUrl: base.repository + '/issues', documentationUrl: base.repository + '/tree/main/plugins/claude-directory#readme' });
put(lite + '.claude-plugin/icon.png', icon);
put(lite + 'LICENSE', `Copyright 2026 TIALLA. All rights reserved.

Permission is granted to obtain and use this plugin at no charge. Plugin
catalogs may cache and distribute unmodified copies for that purpose. This
permission does not grant rights to the separately distributed Sweelia
Desktop application or TIALLA services.
`);
put('bundle/bridge.mjs', bridge);
put('bundle/icon.png', icon);
put('bundle/manifest.json', { manifest_version: '0.3', name, version, description, author, display_name: 'Sweelia', homepage: base.homepage, documentation: repo, support: repo + '/issues', icon: 'icon.png', keywords,
  repository: { type: 'git', url: repo }, privacy_policies: [repo + '/blob/main/PRIVACY.md'],
  compatibility: { platforms: ['win32'], runtimes: { node: '>=18' } },
  server: { type: 'node', entry_point: 'bridge.mjs', mcp_config: { command: 'node', args: ['${__dirname}/bridge.mjs', 'mcpb'] } },
  tools: tools.map(([key, text]) => ({ name: 'sweelia_' + key, description: text })) });
// A fixed order and date without compression keep the archive, and so its checksum, reproducible.
fs.mkdirSync('release', { recursive: true });
const archive = 'release/sweelia.mcpb';
execFileSync('python', ['-c', `
import sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_STORED) as z:
    for n in ('manifest.json','bridge.mjs','icon.png'):
        i=zipfile.ZipInfo(n,(2026,1,1,0,0,0)); i.create_system=3; i.external_attr=0o644<<16
        z.writestr(i,open('bundle/'+n,'rb').read())
`, archive]);
const server = JSON.parse(fs.readFileSync('server.json', 'utf8'));
Object.assign(server, { version, description: 'Find what AI coding agents leave behind on Windows. Clean with undo, size up caches.', websiteUrl: 'https://tialla.org/sweelia?utm_source=mcp-registry' });
Object.assign(server.packages[0], { identifier: repo + '/releases/download/v' + version + '/sweelia.mcpb', fileSha256: createHash('sha256').update(fs.readFileSync(archive)).digest('hex') });
put('server.json', server);
console.log(version, server.packages[0].fileSha256, 'codex entry', bridge.replace(/^\s*\/\/.*\n/gm, '').replace(/^ +/gm, '').length);
