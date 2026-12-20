import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [action='main',...args]=process.argv.slice(2);
const readState=()=>JSON.parse(fs.readFileSync(path.join(root,'install-state.json'),'utf8'));
// Node chuẩn hoá đường dẫn launcher (ví dụ /var thành /private/var trên macOS).
// Chỉ dùng cách viết trong settings khi đó chính là thư mục đang chạy.
function installedRoot(state){
  const dir=state.root??root;
  if(!path.isAbsolute(dir) || fs.realpathSync(dir)!==fs.realpathSync(root))throw new Error('Root của bản cài không khớp.');
  return dir;
}
if(action==='doctor' && args.includes('--fingerprint')){
  try{
    if(args.length!==1)throw new Error();
    const {fingerprint}=await import('./fingerprint.mjs');
    const state=readState();
    console.log(JSON.stringify(fingerprint(installedRoot(state),state)));
  }catch{
    console.error('Không lấy được fingerprint. Kiểm tra bản cài với pi-doctor.');
    process.exitCode=1;
  }
}else if(action==='doctor'){
  process.env.PI_CONFIG_ROOT=root;await import('./doctor.mjs');
}else if(action==='test'){
  const state=readState(),dir=installedRoot(state);
  const {spawnSync}=await import('node:child_process');
  // Các fixture gọi cả node qua shell. Dùng Node do bootstrap cài dù shell chưa có nó.
  const env={...process.env};
  const key=Object.keys(env).find(k=>k.toUpperCase()==='PATH')??'PATH';
  env[key]=[path.dirname(state.nodePath),env[key]].filter(Boolean).join(path.delimiter);
  for(const script of ['config-integration.mjs','agent-integration.mjs']){
    const result=spawnSync(state.nodePath,[path.join(dir,'tests',script),dir],{stdio:'inherit',env});
    if(result.status!==0){process.exitCode=result.status??1;break;}
  }
}else{
  if(action!=='main')throw new Error(`Lệnh không hợp lệ: ${action}`);
  const state=readState();
  const modules=path.join(root,'runtimes','current','node_modules');
  const env={...process.env,
    PI_CODING_AGENT_DIR:state.agentDir,
    PI_BG_DISABLE_UPDATE_CHECK:'1',
  };
  const parts=[path.dirname(state.nodePath),path.join(modules,'.bin')];
  if(state.shellPath){parts.push(path.dirname(state.shellPath),path.resolve(path.dirname(state.shellPath),'../cmd'));}
  const oldPath=env.PATH ?? env.Path ?? '';
  if(process.platform==='win32')for(const key of Object.keys(env))if(key.toLowerCase()==='path')delete env[key];
  env.PATH=[...new Set(parts),oldPath].join(path.delimiter);
  const entry=path.join(modules,'@earendil-works/pi-coding-agent/dist/cli.js');
  const child=spawn(state.nodePath,[entry,...args],{env,stdio:'inherit',windowsHide:false});
  child.on('error',()=>{console.error('Không chạy được runtime; thử pi-doctor.');process.exitCode=1;});
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{try{child.kill(signal);}catch{}});
  child.on('exit',(code)=>{process.exitCode=code ?? 1;});
}
