import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const runtime=fileURLToPath(new URL('../runtime/',import.meta.url));
const sha='a'.repeat(40),pi='@earendil-works/pi-coding-agent';
const save=(f,data)=>{
  fs.mkdirSync(path.dirname(f),{recursive:true});
  fs.writeFileSync(f,typeof data==='string'?data:JSON.stringify(data));
};
function setup(t){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'pi fingerprint ')));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const agentDir=path.join(root,'agent'),modules=path.join(root,'runtimes/current/node_modules');
  const pkg=path.join(modules,'pi-web-access'), launch=path.join(root,'bin/launch.mjs');
  fs.cpSync(runtime,path.dirname(launch),{recursive:true});
  const state={root,agentDir,revision:sha,runtimes:{current:'a'.repeat(64)}};
  save(path.join(root,'install-state.json'),state);
  save(path.join(modules,pi,'package.json'),{version:'1.10.0'});
  save(path.join(pkg,'package.json'),{version:'0.49.0'});
  save(path.join(agentDir,'npm/node_modules/pi-background-tasks/package.json'),{version:'2.6.10'});
  const settings={defaultProvider:'anthropic',defaultModel:'main',defaultThinkingLevel:'low',
    modelThinkingLevels:{'anthropic/main':'high'},autoMode:{model:'anthropic/classifier',stage2Reasoning:'low'},
    packages:[pkg,{source:'npm:pi-background-tasks@2.6.10',skills:[]}],permissions:{defaultMode:'auto'}};
  const put=(file,data)=>save(path.join(agentDir,file),data);
  put('settings.json',settings); put('subagents.json',{maxConcurrent:3});
  put('AGENTS.md','private instruction\n'); put('APPEND_SYSTEM.md','another private instruction');
  for(const role of ['researcher','worker','reviewer']){
    put('agents/'+role+'.md',`---\nname: ${role}\nmodel: example/worker-v1\nthinking: high\n---\nrole prompt\n`);
  }
  const invoke=(env={})=>spawnSync(process.execPath,[launch,'doctor','--fingerprint'],{
    cwd:root,encoding:'utf8',env:{PATH:process.env.PATH,HOME:root,USERPROFILE:root,...env},
  });
  const read=()=>{
    const r=invoke();
    assert.equal(r.status,0,r.stderr);
    assert.equal(r.stderr,'');
    assert.ok(!r.stdout.includes(root));
    assert.doesNotMatch(r.stdout,/private instruction|role prompt|DO_NOT_PRINT/);
    return JSON.parse(r.stdout);
  };
  return {root,agentDir,settings,pkg,state,invoke,put,read};
}

test('fingerprint ổn định qua hai HOME, đọc model sau khi gộp và phiên bản npm thực tế',t=>{
  const a=setup(t),b=setup(t);
  const v=a.read();
  assert.deepEqual(v,b.read());
  assert.equal(v.schema,1);
  assert.equal(v.pi,'1.10.0');
  assert.equal(v.revision,sha);
  assert.match(v.profile,/^[0-9a-f]{64}$/);
  assert.match(v.hash,/^[0-9a-f]{64}$/);
  assert.deepEqual(v.roles.main,{model:'anthropic/main',thinking:'high'});
  assert.deepEqual(v.roles.worker,{model:'example/worker-v1',thinking:'high'});
  assert.deepEqual(v.roles.classifier,{model:'anthropic/classifier',thinking:'low'});
  assert.equal(v.extensions['pi-web-access'],'0.49.0');
  assert.equal(v.extensions['pi-background-tasks'],'2.6.10');
  save(path.join(a.pkg,'package.json'),{version:'0.49.1'});
  assert.notEqual(a.read().hash,v.hash);
  assert.equal(a.read().profile,v.profile);
});

test('bỏ qua dữ liệu thiết bị, khóa riêng, thứ tự JSON, CRLF và thời điểm cài đặt',t=>{
  const f=setup(t),v=f.read();
  f.put('auth.json','DO_NOT_PRINT');
  f.put('models.json','DO_NOT_PRINT');
  f.put('AGENTS.md','private instruction\r\n');
  f.put('settings.json',{deviceId:'DO_NOT_PRINT',theme:'light',apiKey:'DO_NOT_PRINT',...Object.fromEntries(Object.entries(f.settings).reverse())});
  f.put('subagents.json',{maxConcurrent:3,token:'DO_NOT_PRINT'});
  save(path.join(f.root,'install-state.json'),{...f.state,installedAt:'later',revision:undefined});
  assert.deepEqual(f.read(),{...v,revision:null});
});

test('đổi vai, prompt, giới hạn hoặc mode thì đổi dấu cấu hình',t=>{
  const f=setup(t),v=f.read();
  f.put('agents/worker.md','---\nname: worker\nmodel: openai/other\nthinking: low\n---\nrole prompt\n');
  const r=f.read();
  assert.equal(r.roles.worker.model,'openai/other');
  assert.notEqual(r.hash,v.hash);
  assert.notEqual(r.profile,v.profile);
  f.put('AGENTS.md','new guidance');
  const p=f.read();
  assert.notEqual(p.profile,r.profile);
  f.put('subagents.json',{maxConcurrent:2});
  const q=f.read();
  assert.notEqual(q.hash,p.hash);
  f.put('settings.json',{...f.settings,permissions:{defaultMode:'manual'}});
  assert.notEqual(f.read().hash,q.hash);
});

test('dữ liệu sai không tạo dấu hợp lệ hoặc in nội dung tệp',t=>{
  const f=setup(t);
  for(const data of ['{"DO_NOT_PRINT":oops}',{...f.settings,defaultModel:'https://example.com/?token=DO_NOT_PRINT'}]){
    f.put('settings.json',data);
    const r=f.invoke();
    assert.notEqual(r.status,0);assert.equal(r.stdout,'');
    assert.doesNotMatch(r.stderr,/DO_NOT_PRINT|example\.com/);
  }
});

test('tách model phiên khỏi mặc định, không trả mã phiên hoặc đường dẫn riêng',t=>{
  const f=setup(t),v=f.read();
  assert.equal(v.session,null);
  const active=f.invoke({PI_PROVIDER:'example',PI_MODEL:'worker-v1',PI_REASONING_LEVEL:'medium',
    PI_SESSION_ID:'DO_NOT_PRINT',PI_SESSION_FILE:'DO_NOT_PRINT'});
  assert.equal(active.status,0,active.stderr);
  const data=JSON.parse(active.stdout);
  assert.deepEqual(data.session,{model:'example/worker-v1',thinking:'medium'});
  assert.deepEqual(data.roles,v.roles);
  assert.notEqual(data.hash,v.hash);
  assert.equal(data.profile,v.profile);
  assert.doesNotMatch(active.stdout,/DO_NOT_PRINT/);
});

test('không mở URL, đường dẫn tùy ý, khóa npm lạ hoặc in lỗi phân tích JSON',t=>{
  const f=setup(t);
  f.put('settings.json',{...f.settings,packages:[...f.settings.packages,
    'https://example.org/DO_NOT_PRINT','npm:DO_NOT_PRINT@1.0.0','npm:__proto__',
    path.join(f.root,'DO_NOT_PRINT')]});
  const v=f.read();
  assert.equal(v.untracked,4);
  assert.equal(Object.keys(v.extensions).length,2);
  save(path.join(f.root,'install-state.json'),'{DO_NOT_PRINT}');
  const r=f.invoke();
  assert.notEqual(r.status,0);
  assert.equal(r.stdout,'');
  assert.doesNotMatch(r.stderr,/DO_NOT_PRINT/);
});

test('thay đổi hướng dẫn away đã cài và thứ tự extension được nhận biết',t=>{
  const f=setup(t);
  const skills=path.join(f.root,'.local/share/pi-work/source/skills');
  save(path.join(skills,'away/SKILL.md'),'v1');
  f.put('settings.json',{...f.settings,skills:[skills]});
  const a=f.read();
  save(path.join(skills,'away/SKILL.md'),'v2');
  const b=f.read();
  assert.notEqual(a.hash,b.hash);
  f.put('settings.json',{...f.settings,skills:[skills],packages:f.settings.packages.toReversed()});
  assert.notEqual(b.hash,f.read().hash);
});

test('báo thiếu tệp thay vì tiếp tục bằng phiên bản ghi trong lockfile',t=>{
  const f=setup(t);
  fs.renameSync(f.pkg,f.pkg+'-missing');
  const r=f.invoke();
  assert.notEqual(r.status,0);
  assert.equal(r.stdout,'');
  assert.match(r.stderr,/fingerprint/);
});

test('model phiên thiếu mức suy luận vẫn phân biệt được với phiên mặc định',t=>{
  const f=setup(t);
  const r=f.invoke({PI_PROVIDER:'anthropic',PI_MODEL:'other'});
  assert.equal(r.status,0,r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).session,{model:'anthropic/other',thinking:null});
});

test('ghi nhận khác biệt tuyến tìm kiếm và giới hạn, bỏ qua khóa ngoài danh sách',t=>{
  const f=setup(t);
  const web={searchRouting:{providers:['anthropic','openai'],useCurrentModel:true}};
  f.put('web-search.json',web);
  const v=f.read();
  f.put('web-search.json',{...web,apiKey:'DO_NOT_PRINT'});
  assert.deepEqual(f.read(),v);
  f.put('web-search.json',{searchRouting:{...web.searchRouting,providers:['openai','anthropic']}});
  assert.notEqual(f.read().profile,v.profile);
});

test('không theo liên kết đến metadata ngoài runtime',t=>{
  const f=setup(t);
  const moved=f.pkg+'-outside';
  fs.renameSync(f.pkg,moved);
  fs.symlinkSync(moved,f.pkg,'dir');
  const r=f.invoke();
  assert.notEqual(r.status,0);
  assert.equal(r.stdout,'');
});

test('nguồn Git chính xác theo thư mục, không lấy commit từ repo cha hoặc môi trường',async t=>{
  const {sourceRevision}=await import('../lib/system.mjs');
  const {root}=setup(t);
  const git=(...args)=>{
    const r=spawnSync('git',['-c','user.name=Test','-c','user.email=offline@example.invalid',
      '-c','commit.gpgsign=false','-c','core.hooksPath='+path.join(root,'no-hooks'),...args],{cwd:root,encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);
    return r.stdout.trim();
  };
  git('init','-q');
  assert.equal(sourceRevision(root),null);
  git('commit','--allow-empty','-qm','fixture');
  const sha=git('rev-parse','HEAD');
  const linked=path.join(root,'linked');
  git('worktree','add','-q','--detach',linked,'HEAD');
  const previous=process.env.GIT_DIR;
  try{
    process.env.GIT_DIR=path.join(root,'wrong-dir');
    assert.equal(sourceRevision(root),sha);
    assert.equal(sourceRevision(linked),sha);
    assert.equal(sourceRevision(path.join(root,'bin')),null);
    fs.mkdirSync(path.join(root,'bin','.git'));
    assert.equal(sourceRevision(path.join(root,'bin')),null);
  }finally{
    if(previous===undefined)delete process.env.GIT_DIR;
    else process.env.GIT_DIR=previous;
  }
});

test('chuẩn hóa các mode tương thích và chỉ dẫn classifier như Auto mode',t=>{
  const f=setup(t);
  for(const [alias,mode] of [[' default ','manual'],['bypassPermissions','bypass'],[' acceptEdits ','acceptEdits']]){
    f.put('settings.json',{...f.settings,permissions:{defaultMode:alias},autoMode:{model:' anthropic/classifier ',stage2Reasoning:' low '}});
    const v=f.read();
    assert.equal(v.mode,mode);
    f.put('settings.json',{...f.settings,permissions:{defaultMode:mode}});
    assert.deepEqual(f.read(),v);
  }
});

test('phân biệt thay đổi runtime và thay đổi giới hạn quyền',t=>{
  const f=setup(t),a=f.read();
  save(path.join(f.root,'install-state.json'),{...f.state,runtimes:{current:'b'.repeat(64)}});
  const b=f.read();
  assert.equal(a.profile,b.profile);
  assert.notEqual(a.hash,b.hash);
  f.put('settings.json',{...f.settings,permissions:{defaultMode:'auto',blockReadsOutsideWorkingDirectories:true}});
  assert.notEqual(f.read().profile,b.profile);
});

test('không dùng model có đường dẫn máy hoặc khóa làm ID phiên',t=>{
  const f=setup(t);
  for(const id of ['/var/private/name','sk-proj-'+'DO_NOT_PRINT','sk-'+'DO_NOT_PRINT','../../.ssh']){
    const result=f.invoke({PI_PROVIDER:'openai',PI_MODEL:id,PI_REASONING_LEVEL:'high'});
    assert.notEqual(result.status,0);
    assert.equal(result.stdout,'');
    assert.ok(!result.stderr.includes(id));
  }
});

test('không theo thư mục vai liên kết và không trả phiên bản chứa khóa',t=>{
  const f=setup(t);
  save(path.join(f.pkg,'package.json'),{version:'1.2.3-sk-ant-'+'DO_NOT_PRINT'});
  const r=f.invoke();
  assert.notEqual(r.status,0);
  assert.doesNotMatch(r.stderr+r.stdout,/DO_NOT_PRINT/);
  save(path.join(f.pkg,'package.json'),{version:'1.2.3'});
  const dir=path.join(f.agentDir,'agents'),moved=path.join(f.root,'other');
  fs.renameSync(dir,moved);
  fs.symlinkSync(moved,dir,'dir');
  assert.notEqual(f.invoke().status,0);
});

test('bản cài tách rời theo dõi pi-work và không mở thư mục ngoài danh sách',t=>{
  const f=setup(t),skills=path.join(f.root,'.local/share/pi-work/source/skills');
  const other=path.join(f.root,'DO_NOT_PRINT');
  f.put('settings.json',{...f.settings,skills:[skills,other]});
  save(path.join(skills,'away/SKILL.md'),'one');
  const v=f.read();
  assert.equal(v.untrackedSkills,1);
  save(path.join(other,'away/SKILL.md'),'two');
  assert.deepEqual(f.read(),v);
  save(path.join(skills,'away/SKILL.md'),'three');
  assert.notEqual(f.read().hash,v.hash);
});

test('từ chối cấu trúc sai, không đọc tệp đăng nhập và không làm lộ giá trị lỗi',t=>{
  const f=setup(t);
  for(const [file,data] of [['settings.json',{...f.settings,packages:'DO_NOT_PRINT'}],
      ['subagents.json',[]],['web-search.json','"DO_NOT_PRINT"']]){
    const target=path.join(f.agentDir,file);
    const original=fs.existsSync(target)?fs.readFileSync(target,'utf8'):'{}';
    f.put(file,data);
    const r=f.invoke();
    assert.notEqual(r.status,0);
    assert.equal(r.stdout,'');
    assert.doesNotMatch(r.stderr,/DO_NOT_PRINT/);
    f.put(file,original);
  }
});

test('nhận diện work cài từ Git hoặc thư mục theo hướng dẫn, bỏ qua nguồn lạ',t=>{
  const f=setup(t);
  const git=path.join(f.agentDir,'git/github.com/duy-tung/work');
  const local=path.join(f.root,'skills/work');
  for(const folder of [git,local]){
    save(path.join(folder,'package.json'),{version:'0.8.0'});
    save(path.join(folder,'skills/away/SKILL.md'),'v1');
  }
  const set=source=>f.put('settings.json',{...f.settings,packages:[...f.settings.packages,source]});
  set('git:github.com/duy-tung/work');
  const v=f.read();
  assert.equal(v.extensions.work,'0.8.0');
  assert.equal(v.untracked,0);
  set(path.relative(f.agentDir,local));
  assert.deepEqual(f.read(),v);
  set(local);
  assert.deepEqual(f.read(),v);
  save(path.join(local,'skills/away/SKILL.md'),'v2');
  assert.notEqual(f.read().hash,v.hash);
  set('git:github.com/duy-tung/work/../../DO_NOT_PRINT');
  const unknown=f.read();
  assert.equal(unknown.untracked,1);
  assert.equal(unknown.extensions.work,undefined);
});

test('đổi retrievalOnly trong tệp hoặc môi trường làm thay đổi dấu tuyến tìm kiếm',t=>{
  const f=setup(t), baseline=f.read();
  f.put('web-search.json',{retrievalOnly:true});
  const restricted=f.read();
  assert.notEqual(restricted.profile,baseline.profile);
  f.put('web-search.json',{retrievalOnly:false});
  assert.deepEqual(f.read(),baseline);
  const env=f.invoke({PI_WEB_ACCESS_RETRIEVAL_ONLY:'1'});
  assert.equal(env.status,0,env.stderr);
  assert.deepEqual(JSON.parse(env.stdout),restricted);
  f.put('web-search.json',{retrievalOnly:'DO_NOT_PRINT'});
  assert.notEqual(f.invoke().status,0);
});

test('dùng đúng đường dẫn ghi khi cài nếu launcher chạy qua bí danh',t=>{
  const f=setup(t),expected=f.read();
  const alias=path.join(f.root,'alias');
  fs.symlinkSync(f.root,alias,'dir');
  save(path.join(f.root,'install-state.json'),{...f.state,root:alias});
  f.put('settings.json',{...f.settings,packages:[path.join(alias,path.relative(f.root,f.pkg)),f.settings.packages[1]]});
  assert.deepEqual(f.read(),expected);
});

test('không dùng root khác launcher hoặc đường dẫn agent tương đối',t=>{
  const f=setup(t);
  for(const change of [{root:f.agentDir},{agentDir:'agent'}]){
    save(path.join(f.root,'install-state.json'),{...f.state,...change});
    const r=f.invoke();
    assert.notEqual(r.status,0);
    assert.equal(r.stdout,'');
    assert.ok(!r.stderr.includes(f.root));
  }
});
