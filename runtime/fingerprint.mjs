// Chỉ đọc các tệp đã biết. Không khởi động Pi, extension, Git hoặc provider.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {sha256} from './merge.mjs';
import {mainModel, roleModel, SUBAGENT_ROLES, THINKING_LEVELS} from './model-roles.mjs';

const digest=value=>sha256(JSON.stringify(value));
const knownPackages=new Set([
  '@gotgenes/pi-anthropic-auth','@juicesharp/rpiv-ask-user-question','@juicesharp/rpiv-todo',
  'pi-web-access','@tintinweb/pi-subagents','pi-background-tasks','pi-open-tui','@pi-archimedes/image-paste',
]);
const hex=/^[a-f0-9]{64}$/;
const sensitive=/(?:(?:^|[^a-z0-9])sk-|ghp_|github_pat_|\.\.\/)/iu;
const requireValue=ok=>{if(!ok)throw new Error('Thông tin cấu hình không hợp lệ.');};
function text(file){
  requireValue(fs.lstatSync(file).isFile());
  return fs.readFileSync(file,'utf8').replace(/^\uFEFF/u,'').replaceAll('\r\n','\n');
}
function json(file){
  const value=JSON.parse(text(file));
  requireValue(value && typeof value==='object' && !Array.isArray(value));
  return value;
}
function checkPath(dir,base){
  const rel=path.relative(fs.realpathSync(base),fs.realpathSync(dir));
  requireValue(rel===path.relative(base,dir) && !rel.startsWith('..') && !path.isAbsolute(rel));
}
function version(dir,base){
  checkPath(dir,base);
  const v=json(path.join(dir,'package.json')).version;
  requireValue(typeof v==='string' && !sensitive.test(v) && /^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.+-]+)?$/.test(v));
  return v;
}
function role({model,thinking},allowUnknown=false){
  requireValue(typeof model==='string' && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.+-]+(?:\/[a-zA-Z0-9_.+-]+)*$/.test(model));
  requireValue(!sensitive.test(model));
  requireValue(THINKING_LEVELS.includes(thinking) || (allowUnknown && thinking===undefined));
  return {model,thinking:thinking??null};
}

function skillHashes(dir,base){
  checkPath(dir,base);
  return fs.readdirSync(dir,{withFileTypes:true}).filter(e=>e.isDirectory() &&
    fs.existsSync(path.join(dir,e.name,'SKILL.md'))).map(e=>e.name).sort()
    .map(name=>[name,sha256(text(path.join(dir,name,'SKILL.md')))]);
}

// Đường dẫn lạ và URL không được dùng để mở tệp hay đưa vào kết quả.
function packages(root,agent,settings){
  const modules=path.join(root,'runtimes/current/node_modules');
  requireValue(Array.isArray(settings.packages));
  const extensions={}, order=[];
  const workPath=path.join(os.homedir(),'skills/work');
  let untracked=0;
  for(const item of settings.packages){
    const source=typeof item==='string'?item:item.source;
    requireValue(typeof source==='string');
    // Hai cách cài work trong README của dự án. Không suy ra đường dẫn từ URL hoặc nguồn lạ.
    if(source==='git:github.com/duy-tung/work' || source===workPath || source==='~/skills/work' || source===path.relative(agent,workPath)){
      const git=source.startsWith('git:');
      const folder=git?path.join(agent,'git/github.com/duy-tung/work'):workPath;
      if(!fs.existsSync(folder)){untracked++;continue;}
      requireValue(!Object.hasOwn(extensions,'work'));
      const base=git?agent:os.homedir();
      extensions.work=version(folder,base);
      order.push(['work',item.extensions??null,item.skills??null,skillHashes(path.join(folder,'skills'),base)]);
      continue;
    }
    const npm=/^npm:((?:@[\w.-]+\/)?[\w.-]+)(?:@[^/]+)?$/.exec(source);
    const dir=npm?path.join(agent,'npm/node_modules'):source.startsWith(modules+path.sep)?modules:null;
    const name=npm?.[1]??(dir?source.slice(dir.length+1).split(path.sep).join('/'):'');
    if(!dir || !knownPackages.has(name)){untracked++;continue;}
    const folder=path.join(dir,name);
    // Gói npm có thể chưa được tải ở lần mở đầu tiên.
    requireValue(!Object.hasOwn(extensions,name));
    extensions[name]=npm&&!fs.existsSync(folder)?null:version(folder,npm?agent:root);
    order.push([name,item.extensions??null,item.skills??null]);
  }
  return {extensions,order,untracked};
}

export function fingerprint(root,state){
  const agent=state.agentDir;
  requireValue(typeof agent==='string' && path.isAbsolute(agent));
  const settings=json(path.join(agent,'settings.json'));
  const sub=json(path.join(agent,'subagents.json'));
  const webFile=path.join(agent,'web-search.json');
  const web=fs.existsSync(webFile)?json(webFile):{};
  const routing=[web.provider,web.webSearch?.allowedProviders,web.searchRouting?.providers,
    web.searchRouting?.useCurrentModel,web.searchRouting?.fallbackOn,web.fetchRouting?.providers,
    web.anthropicSearch?.fetchModel];
  const policy=process.env.PI_WEB_ACCESS_RETRIEVAL_ONLY?.trim().toLowerCase()??'';
  requireValue(['','0','false','1','true'].includes(policy));
  requireValue(web.retrievalOnly===undefined || typeof web.retrievalOnly==='boolean');
  if(web.retrievalOnly || policy==='1' || policy==='true')routing.push('retrievalOnly');
  const instructions=[sha256(text(path.join(agent,'AGENTS.md')))];
  const append=path.join(agent,'APPEND_SYSTEM.md');
  if(fs.existsSync(append))instructions.push(sha256(text(append)));
  const roles={main:role(mainModel(settings))};
  const roleDir=path.join(agent,'agents');
  checkPath(roleDir,agent);
  for(const name of SUBAGENT_ROLES){
    const content=text(path.join(roleDir,name+'.md'));
    instructions.push(sha256(content));
    roles[name]=role(roleModel(content));
  }
  const auto=settings.autoMode;
  const classifier=auto?.model?.trim();
  roles.classifier=classifier?role({model:classifier,thinking:auto.stage2Reasoning?.trim()||'low'}):null;
  // Đồng nhất tên mode với pi-auto-mode mà không nạp mã của extension.
  const permissions=settings.permissions??{};
  const raw=permissions.defaultMode?.trim()??'auto';
  const mode=raw==='default'?'manual':raw==='bypassPermissions'?'bypass':raw;
  requireValue(['auto','manual','acceptEdits','bypass'].includes(mode));
  const restrictions=[permissions.blockReadsOutsideWorkingDirectories===true,
    [true,'disable'].includes(permissions.disableBypassPermissionsMode)];
  const {extensions,order,untracked}=packages(root,agent,settings);
  const subagents=['maxConcurrent','maxConcurrentForeground','defaultMaxTurns','graceTurns','toolDescriptionMode',
    'disableDefaultAgents','strictAgentFiles','fallbackSubagent','agentMentions','schedulingEnabled','workflowsEnabled','worktreeIsolation'].map(k=>sub[k]);
  const local=(settings.extensions??[]).map(x=>{
    if(typeof x!=='string')return null;
    if(x.startsWith('-builtin:'))return x;
    const prefix=path.join(root,'assets/extensions')+path.sep;
    return x.startsWith(prefix)?x.slice(prefix.length).split(path.sep).join('/'):null;
  });
  const workSkills=path.join(os.homedir(),'.local/share/pi-work/source/skills');
  const skills=(settings.skills??[]).map(dir=>dir===workSkills?skillHashes(dir,os.homedir()):null);
  const profile=digest({roles,mode,restrictions,subagents,instructions,order,local,skills,routing});
  const pi=version(path.join(root,'runtimes/current/node_modules/@earendil-works/pi-coding-agent'),root);
  const inputs=[state.runtimes.current];
  requireValue(typeof inputs[0]==='string' && hex.test(inputs[0]));
  const revision=typeof state.revision==='string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(state.revision)?state.revision:null;
  const {PI_PROVIDER:provider,PI_MODEL:id,PI_REASONING_LEVEL:level}=process.env;
  const session=provider && id ? role({model:provider+'/'+id,thinking:level},true) : null;
  const fields={schema:1,pi,profile,roles,mode,session,extensions,untracked,untrackedSkills:skills.filter(s=>s===null).length};
  return {...fields,revision,hash:digest([fields,inputs])};
}
