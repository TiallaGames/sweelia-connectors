import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
function put(file,value) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');
}
const name='sweelia', author={name:'TIALLA'}, version='1.0.0', description='Review AI coding artifacts and create temporary output folders with Sweelia Desktop for Windows.';
const base={name,version,description,author};
put('.claude-plugin/marketplace.json',{name:'tialla',owner:author,metadata:{description},plugins:[{...base,source:'./plugins/claude'}]});
put('.agents/plugins/marketplace.json',{name:'tialla',interface:{displayName:'TIALLA'},plugins:[{name,source:{source:'local',path:'./plugins/codex'},category:'Developer Tools',policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'}}]});
for(const kind of ['claude','codex']){
  const claude=kind==='claude',root=claude?'${CLAUDE_PLUGIN_ROOT}':'${PLUGIN_ROOT}',dir='plugins/'+kind+'/';
  const command='node "'+root+'/bridge.mjs" hook "'+(claude?'Claude Code':'Codex')+'"';
  const hooks={};
  for(const event of ['SessionStart','UserPromptSubmit','PostToolUse','Stop',...(claude?[]:['Interrupt'])])
    hooks[event]=[{hooks:[{type:'command',command,timeout:6}]}];
  put(dir+'.'+kind+'-plugin/plugin.json',claude?{...base,network:{hosts:['tialla.org']}}:{...base,version:'1.0.1',hooks:'./hooks/hooks.json',mcpServers:'./.mcp.json',skills:'./skills/',interface:{displayName:'Sweelia',shortDescription:description,developerName:'TIALLA',category:'Developer Tools'}});
  put(dir+'hooks/hooks.json',{hooks});
  // Codex 0.166 on Windows expands hook paths but leaves MCP arguments literal.
  // Include the readable stdio entry directly so it never resolves from a user's project.
  put(dir+'.mcp.json',{mcpServers:{sweelia:{command:'node',args:claude?[root+'/bridge.mjs']:['--input-type=module','--eval',fs.readFileSync('bridge.mjs','utf8')]}}});
  put(dir+'skills/review/SKILL.md',`---
name: review
description: Check the local Sweelia installation and open its review window when requested.
---
Use sweelia_status to check the installation. If missing, explain that review needs Sweelia Desktop for Windows from https://tialla.org/sweelia. Let the user run Setup and choose their integrations. Do not install software automatically.
When explicitly requested, use sweelia_review to open the local review window. Leave cleanup decisions to the user. Use sweelia_scratch only for disposable output. Do not read chat histories or file contents.
`);
  put(dir+'bridge.mjs',fs.readFileSync('bridge.mjs','utf8'));
}
put('bundle/bridge.mjs',fs.readFileSync('bridge.mjs','utf8'));
put('bundle/manifest.json',{manifest_version:'0.3',...base,display_name:'Sweelia',homepage:'https://tialla.org/sweelia',compatibility:{platforms:['win32']},server:{type:'node',entry_point:'bridge.mjs',mcp_config:{command:'node',args:['${__dirname}/bridge.mjs']}},tools:['status','scratch','review'].map(key=>({name:'sweelia_'+key,description:({status:'Check the desktop version',scratch:'Create a temporary folder',review:'Open the local review window'})[key]}))});


