import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const root=process.env.PI_CONFIG_TEST_ROOT;

// Nạp extension đã cài. Chỉ mô phỏng UI và sự kiện phiên, không chạy công cụ hay gọi model.
test('menu quyền của pi-auto-mode', {skip:!root}, async t=>{
  const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'pi-menu-')));
  const agentDir=path.join(home,'agent'), stateDir=path.join(home,'state');
  const stateFile=path.join(stateDir,'state.json');
  fs.mkdirSync(agentDir);
  fs.mkdirSync(stateDir);
  const env={HOME:home,USERPROFILE:home,PI_CODING_AGENT_DIR:agentDir,PI_OFFLINE:'1',PI_TELEMETRY:'0'};
  const saved=Object.keys(env).map(key=>[key,process.env[key]]);
  t.after(()=>{
    for(const [key,value] of saved){
      if(value===undefined)delete process.env[key];
      else process.env[key]=value;
    }
    fs.rmSync(home,{recursive:true,force:true});
  });
  Object.assign(process.env,env);
  const sdk=path.join(root,'runtimes/current/node_modules/@earendil-works/pi-coding-agent/dist/index.js');
  const {DefaultResourceLoader}=await import(pathToFileURL(sdk));
  const permissions={defaultMode:'auto'};
  const save=()=>fs.writeFileSync(path.join(agentDir,'settings.json'),JSON.stringify({
    permissions,autoMode:{stateDir},packages:[],skills:[],
    extensions:[path.join(root,'assets/extensions/pi-auto-mode'),'-builtin:mcp','-builtin:codemode','-builtin:tool-search','-builtin:llama.cpp'],
  }));
  save();
  const loader=new DefaultResourceLoader({cwd:home,agentDir});
  await loader.reload();
  const {extensions,errors,runtime}=loader.getExtensions();
  assert.deepEqual(errors,[]);
  const menu=extensions.find(e=>e.commands.has('permissions'));
  assert.ok(menu);
  const screens=[],notices=[];
  let render;
  const ctx={cwd:home,hasUI:true,sessionManager:{getSessionId:()=> 'menu-test'},ui:{
    notify(message){notices.push(message);},
    setWidget(_key,create){render=create?.({},{fg:(_color,text)=>text}).render;},
  }};
  async function emit(type){
    for(const handler of menu.handlers.get(type))await handler({type},ctx);
  }
  async function start(mode,{optIn=false,disabled=false,accepted=false}={}){
    ctx.mode=mode;
    permissions.disableBypassPermissionsMode=disabled;
    save();
    fs.writeFileSync(stateFile,JSON.stringify({autoNoticeShown:true,bypassAccepted:accepted}));
    runtime.flagValues.set('allow-dangerously-skip-permissions',optIn);
    await emit('session_start');
  }
  async function inspect(command='permissions',pick=false,expected='auto'){
    screens.length=0;
    ctx.ui.select=async (_title,options)=>{
      screens.push(options);
      if(screens.length===1){
        assert.ok(options[0].startsWith('Mode: '+expected+' '));
        return options[0];
      }
      if(screens.length===2)return pick?options.find(s=>/bypass/i.test(s)):undefined;
      assert.match(options[0],/^No, keep auto/);
      return options[0];
    };
    await menu.commands.get(command).handler('',ctx);
    assert.equal(screens.length,pick==='decline'?3:2);
    assert.ok(screens[1].some(label=>label.includes(expected)&&label.endsWith('(current)')));
    return screens[1].some(label=>/bypass/i.test(label));
  }

  await t.test('hai lệnh mở cùng menu, nhãn terminal chỉ ghi mode',async()=>{
    await start('tui');
    assert.equal(menu.commands.get('permission')?.handler,menu.commands.get('permissions').handler);
    assert.deepEqual(render(),['⏵⏵ auto mode on']);
    assert.equal(await inspect('permission'),await inspect('permissions'));
    await emit('session_shutdown');
  });

  const rootBlocked=process.getuid?.()===0 && process.env.IS_SANDBOX!=='1';
  await t.test('terminal kiểm chính sách, từ chối cảnh báo giữ Auto',async()=>{
    await start('tui');
    assert.equal(await inspect(),!rootBlocked);
    if(!rootBlocked){
      await inspect('permission','decline');
      assert.equal(JSON.parse(fs.readFileSync(stateFile)).bypassAccepted,false);
      assert.equal(await inspect(),true);
    }
    await emit('session_shutdown');
    await start('tui',{disabled:true,accepted:true});
    assert.equal(await inspect(),false);
    await emit('session_shutdown');
  });

  await t.test('chấp thuận đã lưu chỉ có tác dụng sau khi chọn, phiên mới vẫn là Auto', {skip:rootBlocked},async()=>{
    await start('tui',{accepted:true});
    await inspect('permission','select');
    await inspect('permissions',false,'bypass');
    await emit('session_shutdown');
    await start('tui',{accepted:true});
    await inspect();
    await emit('session_shutdown');
  });

  await t.test('RPC cần cho phép từ đầu phiên, chấp thuận cũ không tự bật Bypass',async()=>{
    await start('rpc',{accepted:true});
    assert.equal(await inspect(),false);
    await emit('session_shutdown');
    await start('rpc',{optIn:true});
    assert.equal(await inspect(),true);
    await emit('session_shutdown');
    await start('rpc',{optIn:true,disabled:'disable',accepted:true});
    assert.equal(await inspect('permissions','select'),true);
    assert.match(notices.at(-1),/disabled by settings/);
    await inspect();
    await emit('session_shutdown');
    await start('rpc');
    assert.equal(await inspect(),false);
    await emit('session_shutdown');
  });
});
