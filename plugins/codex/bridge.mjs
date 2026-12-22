import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { spawnSync } from 'node:child_process';

const app = join(process.env.LOCALAPPDATA || '', 'Programs', 'Sweelia');
const site = 'https://tialla.org/sweelia';
const runtime = join(app, 'node.exe');
const info = { name: 'sweelia', version: '1.0.0' };
function installed() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) return null;
  try {
    const pkg = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
    if (pkg.name === '@tialla/sweelia' && ['node.exe','Sweelia.exe','bin/sweelia.mjs','hooks/lifecycle.mjs'].every(f=>existsSync(join(app,f)))) return pkg.version;
  } catch {}
  return null;
}
function run(script, args, input, timeout) {
  return spawnSync(runtime,[join(app,script),...args],{encoding:'utf8',input,timeout,windowsHide:true,maxBuffer:262144});
}
const commands = [
  ['sweelia_status','Check whether Sweelia Desktop is installed and show its version. Does not inspect files in the workspace.',true],
  ['sweelia_scratch','Create a disposable output directory on request. Do not put deliverables or secrets here. Desktop retention rules apply.',false],
  ['sweelia_review','Open the local Sweelia review window when requested. Does not select or delete files.',false],
];
const tools = commands.map(([name,description,readOnlyHint])=>({
  name,description,inputSchema:{type:'object',properties:{},additionalProperties:false},
  annotations:{title:name.replace('sweelia_', 'Sweelia '),readOnlyHint,destructiveHint:false,idempotentHint:readOnlyHint,openWorldHint:!readOnlyHint}
}));
function call(name) {
  const version=installed();
  if (name==='sweelia_status') return version ? 'Sweelia Desktop '+version+' detected. Check sign-in and hook permissions in the desktop app and host.' : 'Sweelia Desktop was not found. Windows setup instructions: '+site;
  if (!version) throw Error('Sweelia Desktop for Windows is required. Setup: '+site);
  const review=name==='sweelia_review';
  const result=run('bin/sweelia.mjs',[review?'review':'scratch'],'',20000);
  if(result.status!==0) throw Error('Desktop did not respond. Check your installation and account.');
  if(review) return 'Requested the Sweelia review window.';
  const data=JSON.parse(result.stdout);
  if (data.active===false) throw Error('Sign in to Sweelia Desktop and check your connection.');
  return JSON.stringify(data);
}
const send=obj=>console.log(JSON.stringify(obj));
function handle({id,method,params}) {
  if(id===undefined) return;
  const reply=result=>send({jsonrpc:'2.0',id,result});
  const error=(code,message)=>send({jsonrpc:'2.0',id,error:{code,message}});
  if(method==='initialize') return reply({protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(params?.protocolVersion)?params.protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:info});
  if(method==='ping') return reply({});
  if(method==='tools/list') return reply({tools});
  if(method!=='tools/call') return error(-32601,'Unknown method');
  if(!tools.some(t=>t.name===params?.name)||Object.keys(params.arguments??{}).length) return error(-32602,'Unknown tool or invalid arguments');
  try { reply({content:[{type:'text',text:call(params.name)}]}); }
  catch(e){ reply({isError:true,content:[{type:'text',text:e instanceof SyntaxError?'Unexpected desktop response':e.message}]}); }
}

function hook(host) {
  if(!installed() || !['Claude Code','Codex'].includes(host)) return {};
  const event=JSON.parse(readFileSync(0,'utf8'));
  const {session_id,cwd,hook_event_name,tool_name,goal_active,is_subagent,subagent_id,agent_type,agent_id}=event;
  if(!['SessionStart','UserPromptSubmit','PostToolUse','Stop','Interrupt'].includes(hook_event_name)) return {};
  const input={session_id,cwd,hook_event_name,tool_name,goal_active,is_subagent,subagent_id,agent_type,agent_id};
  if(/^\s*\/goal\b/i.test(event.prompt||'')) input.prompt=/^\s*\/goal\s+(clear|stop|off|cancel)\s*$/i.test(event.prompt)?'/goal stop':'/goal';
  if(event.tool_input) {
    input.tool_input=Object.fromEntries(['path','file_path','filePath','status','run_in_background'].filter(k=>['boolean','string'].includes(typeof event.tool_input[k])).map(k=>[k,event.tool_input[k]]));
  }
  const res=run('hooks/lifecycle.mjs',[hook_event_name,host],JSON.stringify(input),4500);
  if(res.status!==0) return {};
  const text=JSON.parse(res.stdout||'{}').hookSpecificOutput?.additionalContext;
  if(typeof text==='string' && hook_event_name==='UserPromptSubmit')
    return {hookSpecificOutput:{hookEventName:hook_event_name,additionalContext:text}};
  return {};
}
if(process.argv[2]==='hook') {
  try { send(hook(process.argv[3])); } catch { send({}); }
} else {
  for await (const line of createInterface({input:process.stdin})) {
    try { handle(JSON.parse(line)); } catch { send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}}); }
  }
}

