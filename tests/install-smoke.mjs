import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {run,npmCli,npmTimeout,readJson,writeJson,sha256,sourceRevision} from '../lib/system.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'pi-config-smoke-'));
const root=path.join(temporary,'platform with spaces'),agentDir=path.join(temporary,'agent'),binDir=path.join(temporary,'bin');
const args=[path.join(repo,'install.mjs'),'--root',root,'--agent-dir',agentDir,'--bin-dir',binDir,'--no-path'];
// Kiểm tra cả liên kết đứt trước khi tạo state hay ghi tệp đăng nhập.
if(process.platform!=='win32'){
  for(const [dir,name] of [[root,'install-state.json'],[agentDir,'auth.json']]){
    const file=path.join(dir,name),outside=path.join(temporary,'unrelated');
    fs.mkdirSync(dir,{recursive:true});
    fs.symlinkSync(outside,file);
    const denied=spawnSync(process.execPath,args,{encoding:'utf8'});
    assert.equal(denied.status,1);
    assert.ok(denied.stderr.includes(name),denied.stderr);
    assert.ok(!fs.existsSync(outside)&&fs.lstatSync(file).isSymbolicLink());
    fs.unlinkSync(file);
    assert.ok(!fs.existsSync(path.join(root,'install-state.json')));
  }
}
// Lần cài đầu chạy npm ci cho runtime, tối đa npmTimeout() (registry chậm trên runner Windows).
await run(process.execPath,args,{timeout:npmTimeout()+600000});
await run(process.execPath,[path.join(root,'bin/launch.mjs'),'main','--version']);
// Launcher trong bin-dir chạy được; Node ghim trong launcher bị gỡ thì báo cách sửa thay vì lỗi "not found".
{
  const windows=process.platform==='win32';
  const launcherPath=path.join(binDir,windows?'pi.cmd':'pi');
  const exec=(file,arg='--version')=>windows?spawnSync('cmd.exe',['/d','/c',file,arg],{encoding:'utf8'}):spawnSync(file,[arg],{encoding:'utf8'});
  const ok=exec(launcherPath);
  assert.equal(ok.status,0,ok.stdout+ok.stderr);
  const result=exec(path.join(binDir,windows?'pi-doctor.cmd':'pi-doctor'),'--fingerprint');
  assert.equal(result.status,0,result.stderr);
  assert.ok(!result.stdout.includes(temporary));
  const fingerprint=JSON.parse(result.stdout);
  const {dependencies}=readJson(path.join(repo,'manifests/current/package.json'));
  assert.equal(fingerprint.revision,sourceRevision(repo));
  assert.equal(fingerprint.pi,dependencies['@earendil-works/pi-coding-agent']);
  assert.equal(fingerprint.extensions['pi-web-access'],dependencies['pi-web-access']);
  assert.equal(fingerprint.untracked,0);
  assert.match(fingerprint.hash,/^[0-9a-f]{64}$/u);
  const broken=path.join(temporary,windows?'broken.cmd':'broken');
  fs.writeFileSync(broken,fs.readFileSync(launcherPath,'utf8').replaceAll(process.execPath,path.join(temporary,'gone','node'+(windows?'.exe':''))),{mode:0o755});
  const gone=exec(broken);
  assert.equal(gone.status,windows?9009:127,gone.stdout+gone.stderr);
  assert.match(gone.stderr,windows?/Node not found at .*Run install\.ps1 again/u:/không thấy Node tại .*Chạy lại installer/u);
}
// Cài lại không được đi qua thư mục đích đã bị thay bằng liên kết.
if(process.platform!=='win32'){
  for(const name of ['patches','runtimes/current/node_modules']){
    const dir=path.join(root,name),outside=path.join(temporary,'outside');
    fs.renameSync(dir,outside);
    fs.symlinkSync(outside,dir,'dir');
    const denied=spawnSync(process.execPath,args,{encoding:'utf8'});
    assert.equal(denied.status,1);
    assert.ok(denied.stderr.includes(dir),denied.stderr);
    assert.ok(fs.lstatSync(dir).isSymbolicLink());
    fs.unlinkSync(dir);
    fs.renameSync(outside,dir);
  }
}
// Model của các vai nằm thẳng trong file gốc: không tạo model-roles.json.
const legacyPath=path.join(agentDir,'model-roles.json');
assert.equal(fs.existsSync(legacyPath),false);
// pi-doctor báo lỗi khi searchRouting.providers có provider ngoài webSearch.allowedProviders (pi-web-access sẽ không nạp).
const webSearchPath=path.join(agentDir,'web-search.json'),webSearchBytes=fs.readFileSync(webSearchPath);
const mismatched=readJson(webSearchPath);mismatched.searchRouting.providers.push('parallel-mcp');writeJson(webSearchPath,mismatched);
const doctor=spawnSync(process.execPath,[path.join(root,'bin/launch.mjs'),'doctor'],{encoding:'utf8'});
fs.writeFileSync(webSearchPath,webSearchBytes);
assert.equal(doctor.status,1,doctor.stdout+doctor.stderr);
assert.match(doctor.stderr,/parallel-mcp có trong searchRouting\.providers nhưng không có trong webSearch\.allowedProviders/u);
// Installer không sinh models.json (message threads theo mặc định của Pi).
assert.equal(fs.existsSync(path.join(agentDir,'models.json')),false);
// Thiếu package trong runtime: doctor báo từng package bằng một dòng, không ném ENOENT.
const advisorPath=path.join(agentDir,'advisor.json');
assert.ok(!fs.existsSync(advisorPath));
assert.ok(!fs.existsSync(path.join(root,'runtimes','current','node_modules','pi-advisor-flow')));
const webDir=path.join(root,'runtimes','current','node_modules','pi-web-access'),webAside=`${webDir}.aside`;
fs.renameSync(webDir,webAside);
const missing=spawnSync(process.execPath,[path.join(root,'bin/launch.mjs'),'doctor'],{encoding:'utf8'});
assert.equal(missing.status,1,missing.stdout+missing.stderr);
assert.match(missing.stderr,/^current\/pi-web-access: chưa cài \(thiếu /mu);
assert.doesNotMatch(missing.stderr,/ENOENT|at file:/u);
// Lockfile không đổi nhưng thiếu package trực tiếp, phải dựng lại runtime.
assert.match(install(),/current: cài dependency từ lockfile/u);
assert.equal(readJson(path.join(webDir,'package.json')).version,readJson(path.join(repo,'manifests/current/package.json')).dependencies['pi-web-access']);
assert.ok(!fs.existsSync(webAside));
// Package người dùng thêm: npm:/git: do Pi tự cài khi mở phiên nên doctor không báo; đường dẫn không tồn tại thì báo.
const userSettings=path.join(agentDir,'settings.json'),settingsBytes=fs.readFileSync(userSettings);
const withPackages=readJson(userSettings);
withPackages.permissions.defaultMode='bypass';
withPackages.packages.push({source:'git:github.com/example/skills@v1.0.0',skills:['!skills/misc/**']},'npm:@example/pi-tools@1.0.0',path.join(temporary,'no-such-package'));
writeJson(userSettings,withPackages);
const userPackages=spawnSync(process.execPath,[path.join(root,'bin/launch.mjs'),'doctor'],{encoding:'utf8'});
fs.writeFileSync(userSettings,settingsBytes);
assert.match(userPackages.stdout,/permissions.defaultMode: bypass/u);
assert.equal(userPackages.status,1,userPackages.stdout+userPackages.stderr);
assert.deepEqual(userPackages.stderr.split('\n').filter(line=>line.startsWith('Thiếu package')),[`Thiếu package: ${path.join(temporary,'no-such-package')}`]);
// TypeScript chỉ dùng để kiểm kiểu, không thuộc runtime: cài manifests/typecheck (ghim bằng lockfile) vào thư mục tạm.
const typecheck=path.join(temporary,'typecheck');
fs.cpSync(path.join(repo,'manifests','typecheck'),typecheck,{recursive:true});
await run(process.execPath,[npmCli(),'ci','--ignore-scripts','--no-audit','--no-fund'],{cwd:typecheck,timeout:npmTimeout()});
const tsc=path.join(typecheck,'node_modules','typescript','bin','tsc');
await run(process.execPath,['--test',...['extensions-typecheck','models','glm-wire','native-search-wire','retrieval-only-wire','claude-effort-wire','auto-mode-wire','permission-menu','rewind-session','rewind-hooks','tool-paths','subagent-markdown','quota-footer','patched-typecheck','model-roles','agent-models','extension-changelog'].map(name=>path.join(repo,`tests/${name}.test.mjs`))],{env:{...process.env,PI_CONFIG_TEST_ROOT:root,PI_CONFIG_TSC:tsc}});
await run(process.execPath,[path.join(repo,'tests/config-integration.mjs'),root]);
await run(process.execPath,[path.join(repo,'tests/agent-integration.mjs'),root]);
// Cài lại gộp ba chiều file JSON cấu hình: base là mặc định lần cài trước, lưu riêng trong <root>/state/defaults.
const defaultsOf=file=>path.join(root,'state','defaults',`${sha256(file).slice(0,24)}${path.extname(file)}`);
const settingsPath=path.join(agentDir,'settings.json'),settingsBase=defaultsOf(settingsPath);
assert.deepEqual(readJson(settingsBase),readJson(settingsPath));
const settings=readJson(settingsPath),base=readJson(settingsBase);
// Phiên bản cũ có Advisor trong runtime. Bộ lọc đã sửa phải được sao lưu, không giữ đường dẫn hỏng.
const retiredPackage=path.join(root,'runtimes','current','node_modules','pi-advisor-flow');
base.packages.push({source:retiredPackage,skills:[]});
settings.packages.push({source:retiredPackage,skills:['one']});
// Pi ghi lại settings.json khi người dùng đổi theme/model (không có newline cuối); người dùng thêm một luật deny.
Object.assign(settings,{theme:'rose-pine-dawn',defaultProvider:'opencode-go',defaultModel:'glm-5.3'});
settings.permissions.deny.push('Path(~/notes/private/**)');
// Mặc định của bản cũ hơn: chưa có luật deny ~/.gnupg/**, Esc Esc mở /tree, còn compaction và defaultProjectTrust (nay
// bỏ vì trùng mặc định của Pi). Người dùng chưa đổi các mục này nên nhận mặc định mới, khóa đã bỏ thì bỏ theo; riêng
// defaultProjectTrust người dùng đã đổi nên được giữ. defaultModel cũ khác cả giá trị người dùng lẫn mặc định mới:
// xung đột, giữ của người dùng.
const gnupg='Path(~/.gnupg/**)';
for(const value of [settings,base]){
  value.permissions.deny=value.permissions.deny.filter(rule=>rule!==gnupg);
  Object.assign(value,{doubleEscapeAction:'tree',compaction:{enabled:true,keepRecentTokens:10000},defaultProjectTrust:'ask'});
}
settings.defaultProjectTrust='always';
base.defaultModel='claude-opus-5';
fs.writeFileSync(settingsPath,JSON.stringify(settings,null,2));writeJson(settingsBase,base);
// Bản cài trước khi có base: open-tui.json người dùng đã sửa được gộp cộng dồn.
const openTuiPath=path.join(agentDir,'open-tui.json');fs.rmSync(defaultsOf(openTuiPath));
const openTui=readJson(openTuiPath);openTui.thinkingPeek.lines=2;delete openTui.cursorStyle;writeJson(openTuiPath,openTui);
const statePath=path.join(root,'install-state.json'),prior=readJson(statePath);
// Bản cũ ghim worker foreground. Khi nâng cấp phải gỡ ghim cả khi người dùng
// chỉnh prompt riêng, còn giữ chính xác tùy chỉnh đó.
const upgradedWorker=path.join(agentDir,'agents','worker.md');
const pinnedWorker=fs.readFileSync(upgradedWorker,'utf8').replace('max_turns: 50','run_in_background: false\nmax_turns: 50');
fs.writeFileSync(defaultsOf(upgradedWorker),pinnedWorker);
fs.writeFileSync(upgradedWorker,pinnedWorker+'\nLocal worker note.\n');
prior.files[upgradedWorker]=sha256(pinnedWorker);
const unused=path.join(root,'assets/unused-resource.json');
writeJson(unused,{fixture:'managed resource'});prior.files[unused]=sha256(fs.readFileSync(unused));
// File cấu hình bản cũ ghi mà bản này không ghi nữa (pi-goal-x và role debugger đã gỡ): chưa sửa thì được lưu vào backups.
const retiredConfig=path.join(agentDir,'pi-goal-x-settings.json'),retiredRole=path.join(agentDir,'agents','debugger.md');
writeJson(retiredConfig,{maxAutonomousRuns:10,oracle:{enabled:true}});
writeJson(advisorPath,{alwaysOn:true,advisor:'anthropic/claude-fable-5-1'});
prior.files[advisorPath]=sha256(fs.readFileSync(advisorPath));
fs.writeFileSync(retiredRole,fs.readFileSync(path.join(agentDir,'agents','worker.md'),'utf8').replace(/^name: worker$/mu,'name: debugger'));
for(const file of [retiredConfig,retiredRole])prior.files[file]=sha256(fs.readFileSync(file));
writeJson(statePath,prior);
const secret=path.join(root,'secrets/provider.env');
fs.mkdirSync(path.dirname(secret),{recursive:true});fs.writeFileSync(secret,'PROVIDER_API_KEY=synthetic-preservation-fixture\n',{mode:0o600});
const secretBefore=fs.readFileSync(secret);
const auth=path.join(agentDir,'auth.json');const authBefore=fs.readFileSync(auth);
function install(extra=[]){
  const result=spawnSync(process.execPath,[...args,...extra],{encoding:'utf8',maxBuffer:64*1024*1024,timeout:1800000});
  process.stdout.write(result.stdout ?? '');process.stderr.write(result.stderr ?? '');
  assert.equal(result.status,0,'Cài lại thất bại');
  install.stderr=result.stderr ?? '';
  return result.stdout;
}
const reinstall=install();
const merged=readJson(settingsPath);
const unpinned=fs.readFileSync(upgradedWorker,'utf8');
assert.doesNotMatch(unpinned,/^run_in_background:/mu);
assert.ok(unpinned.endsWith('Local worker note.\n'));
assert.ok(!merged.packages.some(item=>(item.source??item)===retiredPackage));
assert.doesNotMatch(reinstall,/xung đột: giữ .*pi-advisor-flow/u);
assert.match(reinstall,/Đã bỏ đường dẫn pi-advisor-flow/u);
const backups=path.join(root,'backups');
assert.ok(fs.readdirSync(backups,{recursive:true}).some(name=>path.basename(name)==='settings.json'&&
  readJson(path.join(backups,name)).packages.some(item=>item.source===retiredPackage&&item.skills.includes('one'))),
  'giữ bộ lọc đã chỉnh trong backup trước khi gỡ package runtime');
assert.deepEqual([merged.theme,merged.defaultProvider,merged.defaultModel],['rose-pine-dawn','opencode-go','glm-5.3']);
assert.ok(merged.permissions.deny.includes('Path(~/notes/private/**)'));
assert.ok(merged.permissions.deny.includes(gnupg),'luật deny mới của mặc định vào được file người dùng đã sửa');
assert.deepEqual([merged.doubleEscapeAction,merged.compaction,merged.defaultProjectTrust],['none',undefined,'always']);
assert.ok(merged.extensions.filter(entry=>!entry.startsWith('-')).at(-1).endsWith('pi-auto-mode'));
for(const name of ['mcp','codemode','tool-search'])assert.ok(merged.extensions.includes(`-builtin:${name}`),`thiếu -builtin:${name}`);
const settingsDefault=readJson(settingsBase);
assert.deepEqual([settingsDefault.defaultModel,settingsDefault.compaction,settingsDefault.permissions.deny.includes(gnupg)],['claude-opus-5-5',undefined,true]);
assert.ok(reinstall.includes(`Đã gộp mặc định mới vào ${settingsPath}, giữ phần bạn đã sửa:`),reinstall);
assert.ok(reinstall.includes(`  - thêm vào permissions.deny: ${gnupg}`),reinstall);
assert.ok(reinstall.includes('  - xung đột: giữ giá trị của bạn cho defaultModel; mặc định mới là "claude-opus-5-5"'),reinstall);
assert.ok(reinstall.includes('  - doubleEscapeAction: "tree" → "none"'),reinstall);
assert.ok(reinstall.includes('  - bỏ compaction (mặc định mới không còn khóa này)'),reinstall);
assert.ok(reinstall.includes('  - xung đột: giữ giá trị của bạn cho defaultProjectTrust; mặc định mới đã bỏ khóa này'),reinstall);
const tui=readJson(openTuiPath);
assert.deepEqual([tui.thinkingPeek.lines,tui.cursorStyle],[2,'bar']);
assert.ok(reinstall.includes('  - xung đột: giữ giá trị hiện có cho thinkingPeek.lines; mặc định mới là 0'),reinstall);
assert.ok(fs.existsSync(defaultsOf(openTuiPath)));
assert.equal(fs.existsSync(unused),false);
for(const [file,archived] of [[advisorPath,'advisor.json'],[retiredConfig,'pi-goal-x-settings.json'],[retiredRole,path.join('agents','debugger.md')]]){
  assert.equal(fs.existsSync(file),false,file);
  assert.ok(!Object.hasOwn(readJson(statePath).files,file),file);
  assert.ok(fs.readdirSync(path.join(root,'backups')).some(name=>name.startsWith('resources-')&&fs.existsSync(path.join(root,'backups',name,'4',archived))),`${archived} nằm trong backups`);
}
assert.match(reinstall,/Đã lưu \d+ tài nguyên ngoài cấu hình hiện tại tại /u);
assert.deepEqual(fs.readFileSync(secret),secretBefore);
await run(process.execPath,[path.join(repo,'tests/agent-integration.mjs'),root]);
assert.deepEqual(fs.readFileSync(auth),authBefore);
// Bản trước có model-roles.json (mặc định + ghi đè, /models): installer sinh file gốc và base từ ghi đè, checksum theo
// base. Giả lập file role mang model chỉ Claude như vậy; người dùng sửa dòng
// tools của worker. Cài lại chuyển model-roles.json vào backups và giữ model đang chạy.
const modelRoles=await import(pathToFileURL(path.join(repo,'runtime','model-roles.mjs')).href);
const claude={...modelRoles.loadModelDefaults(repo),researcher:{model:'anthropic/claude-sonnet-5-5',thinking:'max'},
  worker:{model:'anthropic/claude-opus-5-5',thinking:'high'},reviewer:{model:'anthropic/claude-fable-5-1',thinking:'high'}};
const legacyState=readJson(statePath);
for(const [kind,name] of modelRoles.SUBAGENT_ROLES.map(role=>[role,path.join('agents',`${role}.md`)])){
  const file=path.join(agentDir,name),baseFile=defaultsOf(file);
  const base=modelRoles.rebaseModels(kind,fs.readFileSync(baseFile,'utf8'),claude);
  fs.writeFileSync(baseFile,base);fs.writeFileSync(file,base);legacyState.files[file]=sha256(base);
}
writeJson(statePath,legacyState);
writeJson(legacyPath,{preset:'claude',roles:{researcher:{model:'anthropic/claude-sonnet-5-5'},debugger:{thinking:'low'}}});
const workerPath=path.join(agentDir,'agents','worker.md');
fs.writeFileSync(workerPath,fs.readFileSync(workerPath,'utf8').replace(/^tools: .*$/mu,'tools: "read, grep, find, ls, bash"'));
// Bản trước còn cài Firecrawl: runtime riêng ở tools/firecrawl, nguồn skill trong sources/, launcher `firecrawl`, helper
// đọc khoá, skill và luật deny trong settings.json, provider và key trong web-search.json. Giả lập đúng bố cục đó (mặc
// định cũ nằm ở cả base lẫn file đang dùng) rồi cài lại: mọi thứ phải được gỡ, không chỉ thôi cài mới. Người dùng đã
// sửa ba chỗ: đổi thứ tự searchRouting.providers, tự đặt firecrawlApiKey, thêm ghi chú vào AGENTS.md (còn phần Firecrawl cũ).
const oldTool=path.join(root,'tools','firecrawl'),oldSource=path.join(root,'sources','firecrawl-cli-source');
fs.mkdirSync(path.join(oldTool,'node_modules','firecrawl-cli'),{recursive:true});
fs.mkdirSync(path.join(oldSource,'skills','firecrawl'),{recursive:true});
fs.mkdirSync(path.join(root,'.downloads'),{recursive:true});
fs.writeFileSync(path.join(oldSource,'skills','firecrawl','SKILL.md'),'---\nname: firecrawl\ndescription: fixture\n---\n');
const oldState=readJson(statePath);
oldState.runtimes.firecrawl='fixture-hash';oldState.sources['firecrawl-cli-source']='fixture-sha';
const oldLauncher=path.join(binDir,process.platform==='win32'?'firecrawl.cmd':'firecrawl'),oldHelper=path.join(root,'bin','firecrawl-key.cjs');
for(const file of [oldLauncher,oldHelper]){fs.writeFileSync(file,'fixture\n');oldState.files[file]=sha256('fixture\n');}
writeJson(statePath,oldState);
const oldCredentials=path.join(temporary,'firecrawl-cli').replaceAll('\\','/');
for(const file of [settingsPath,settingsBase]){
  const value=readJson(file);
  value.skills.push(path.join(oldSource,'skills','firecrawl'));
  value.permissions.deny.push(`Path(${oldCredentials})`,`Path(${oldCredentials}/**)`,'Bash(*firecrawl-key.cjs*)');
  writeJson(file,value);
}
const webPath=path.join(agentDir,'web-search.json');
for(const file of [webPath,defaultsOf(webPath)]){
  const value=readJson(file);
  // Bản cài cũ: hai danh sách còn openai (đứng đầu) và firecrawl (đứng cuối).
  for(const list of [value.webSearch.allowedProviders,value.searchRouting.providers]){list.unshift('openai');list.push('firecrawl');}
  Object.assign(value,{fetchRouting:{providers:['firecrawl'],allowRemoteHostedProviders:true},firecrawlBaseUrl:'https://api.firecrawl.dev',firecrawlApiKey:'!fixture-helper',firecrawlFreshScrape:true});
  writeJson(file,value);
}
{
  const value=readJson(webPath);
  value.searchRouting.providers=['firecrawl','anthropic','openai'];value.firecrawlApiKey='fc-user-secret-value';
  writeJson(webPath,value);
}
const agentsPath=path.join(agentDir,'AGENTS.md');
fs.appendFileSync(agentsPath,'\nGhi chú riêng của người dùng.\n\n## Web: native search và Firecrawl\n\nDùng `firecrawl` CLI để scrape.\n');
const agentsLines=fs.readFileSync(agentsPath,'utf8').split('\n');
const migrated=install();
assert.equal(fs.existsSync(legacyPath),false);
assert.match(migrated,/Runtime firecrawl không còn dùng: đã chuyển vào /u);
assert.match(migrated,/Nguồn firecrawl-cli-source không còn dùng: đã chuyển vào /u);
// Thư mục cha đã rỗng của runtime, nguồn và file tải về cũng được bỏ.
for(const gone of [oldTool,oldSource,oldLauncher,oldHelper,path.join(root,'tools'),path.join(root,'sources'),path.join(root,'.downloads')])assert.equal(fs.existsSync(gone),false,gone);
{
  const cleaned=readJson(statePath),web=readJson(webPath),current=readJson(settingsPath);
  // Người dùng đã sửa searchRouting.providers: openai và firecrawl vẫn rời cả hai danh sách (lệch nhau thì pi-web-access không nạp,
  // pi-doctor báo lỗi và lần cài thất bại), thứ tự của người dùng được giữ.
  assert.deepEqual([web.webSearch.allowedProviders,web.searchRouting.providers,web.fetchRouting],[['anthropic'],['anthropic'],{providers:['http','anthropic']}]);
  assert.ok(migrated.includes('  - bỏ khỏi searchRouting.providers: firecrawl, openai'),migrated);
  // Key người dùng tự đặt và AGENTS.md đã sửa được giữ; installer chỉ ra chỗ còn nhắc tới Firecrawl, không in giá trị.
  assert.equal(web.firecrawlApiKey,'fc-user-secret-value');
  assert.deepEqual(fs.readFileSync(agentsPath,'utf8').split('\n'),agentsLines);
  const mentioned=agentsLines.flatMap((line,index)=>/firecrawl/iu.test(line)?[index+1]:[]);
  assert.ok(migrated.includes(`còn nhắc tới Firecrawl; xoá nếu không còn dùng:\n  - ${webPath}: firecrawlApiKey\n  - ${agentsPath}: dòng ${mentioned.join(', ')}\n`),migrated);
  assert.ok(mentioned.length>=2&&!(migrated+install.stderr).includes('fc-user-secret-value'),migrated);
  // Người dùng dọn hai chỗ đó: AGENTS.md về bản mới, bỏ key.
  delete web.firecrawlApiKey;writeJson(webPath,web);
  fs.copyFileSync(path.join(repo,'assets','AGENTS.md'),agentsPath);
  assert.deepEqual([Object.hasOwn(cleaned.runtimes,'firecrawl'),cleaned.sources],[false,{}]);
  assert.ok(![oldLauncher,oldHelper].some(file=>Object.hasOwn(cleaned.files,file)));
  assert.deepEqual(current.skills,[]);
  assert.doesNotMatch(JSON.stringify([current,web]),/firecrawl/iu);
  // Luật deny người dùng tự thêm trước đó vẫn còn.
  assert.ok(current.permissions.deny.includes('Path(~/notes/private/**)'));
}
assert.match(migrated,/Đã chuyển .*model-roles\.json vào .*: model giữ nguyên như đang chạy; giờ đổi bằng \/model \(phiên chính\), \/agents/u);
const backedUp=fs.readdirSync(path.join(root,'backups'),{recursive:true}).filter(name=>path.basename(String(name))==='model-roles.json');
assert.equal(backedUp.length,1,'model-roles.json nằm trong backups');
const frontmatter=role=>fs.readFileSync(path.join(agentDir,'agents',`${role}.md`),'utf8').split('\n---\n')[0];
for(const [role,model,thinking] of [['worker','claude-opus-5-5','high'],['researcher','claude-sonnet-5-5','max'],['reviewer','claude-fable-5-1','high']]){
  assert.match(frontmatter(role),new RegExp(`^model: anthropic/${model}\\nthinking: ${thinking}$`,'mu'),role);
}
assert.match(frontmatter('worker'),/^tools: "read, grep, find, ls, bash"$/mu);
// Không ghi đè model đã chỉnh nếu cấu hình cũ còn executor khác. Kiểm cả trường hợp mất base.
const lostBase=readJson(settingsPath);
lostBase.packages.push(retiredPackage);
writeJson(settingsPath,lostBase);
fs.rmSync(settingsBase);
const orphan={alwaysOn:true,executor:'anthropic/claude-sonnet-5-5',executorEffort:'low'};
writeJson(advisorPath,orphan);
const previousInstall=readJson(statePath);
previousInstall.files[advisorPath]=sha256('old advisor defaults');
writeJson(statePath,previousInstall);
const withoutBase=install();
assert.match(withoutBase,/Kiểm tra executor cũ/u);
assert.deepEqual(readJson(advisorPath),orphan);
assert.deepEqual(readJson(settingsPath).packages,lostBase.packages.slice(0,-1));
assert.deepEqual([readJson(settingsPath).defaultProvider,readJson(settingsPath).defaultModel],['opencode-go','glm-5.3']);
const doctorModels=spawnSync(process.execPath,[path.join(root,'bin/launch.mjs'),'doctor'],{encoding:'utf8'});
assert.equal(doctorModels.status,0,doctorModels.stdout+doctorModels.stderr);
assert.match(doctorModels.stdout,/^model của các vai \(main đổi bằng \/model, researcher\/worker\/reviewer trong \/agents\)$/mu);
// Model của phiên chính chỉ theo settings.json.
const mainNow=readJson(path.join(agentDir,'settings.json'));
assert.ok(doctorModels.stdout.includes(`\n  main: ${mainNow.defaultProvider}/${mainNow.defaultModel} (high) theo settings.json\n`),doctorModels.stdout);
assert.match(doctorModels.stdout,/^ {2}reviewer: anthropic\/claude-fable-5-1 \(high\) theo agents\/reviewer\.md$/mu);
assert.doesNotMatch(doctorModels.stdout,/advisor/iu);
assert.ok(!fs.existsSync(path.join(agentDir,'agents','debugger.md')));
// Model sai tên trong file role (pi-subagents sẽ lặng lẽ dùng model của parent): pi-doctor báo lỗi kèm chỗ đổi.
const workerText=fs.readFileSync(workerPath,'utf8');
fs.writeFileSync(workerPath,workerText.replace(/^model: .*$/mu,'model: anthropic/claude-opus-5-55'));
const wrong=spawnSync(process.execPath,[path.join(root,'bin/launch.mjs'),'doctor'],{encoding:'utf8'});
fs.writeFileSync(workerPath,workerText);
assert.equal(wrong.status,1,wrong.stdout+wrong.stderr);
assert.match(wrong.stderr,/^worker: không có model anthropic\/claude-opus-5-55 trong catalog của Pi \(theo agents\/worker\.md; đổi bằng \/agents\)/mu);
// Lần cài cuối không có gì mới: không ghi file cấu hình, base hay backup, không báo gộp.
function snapshot(){
  const files={};
  const walk=dir=>{if(fs.existsSync(dir))for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);
    if(entry.isDirectory())walk(file);else files[file]=[sha256(fs.readFileSync(file)),fs.statSync(file).mtimeMs];
  }};
  for(const dir of [agentDir,path.join(root,'state','defaults'),path.join(root,'backups')])walk(dir);
  return files;
}
// Nguồn skill của bản cài cũ còn trong state (vd mattpocock-skills): lần cài sau chuyển thư mục vào backups và bỏ
// khỏi state.
const retiredSource=path.join(root,'sources','mattpocock-skills'),installState=path.join(root,'install-state.json');
fs.mkdirSync(path.join(retiredSource,'skills','engineering','tdd'),{recursive:true});
fs.writeFileSync(path.join(retiredSource,'skills','engineering','tdd','SKILL.md'),'---\nname: tdd\ndescription: old\n---\n');
writeJson(installState,{...readJson(installState),sources:{...readJson(installState).sources,'mattpocock-skills':'0'.repeat(64)}});
const retiring=install();
assert.match(retiring,/Nguồn mattpocock-skills không còn dùng: đã chuyển vào /u);
assert.deepEqual(readJson(advisorPath),orphan);
assert.equal(fs.existsSync(retiredSource),false);
assert.ok(!Object.hasOwn(readJson(installState).sources,'mattpocock-skills'));
const beforeThird=snapshot();
const third=install();
assert.match(third,/current: giữ runtime đã cài/u);
assert.deepEqual(snapshot(),beforeThird);
assert.doesNotMatch(third,/Đã gộp|Chưa có mặc định|xung đột|Giữ phần bạn đã sửa|Giữ nguyên các file/u);
const state=readJson(path.join(root,'install-state.json'));assert.deepEqual(state.sources,{});
// Không cài skill nào.
assert.ok(!fs.existsSync(path.join(root,'assets','skills')));
assert.deepEqual(readJson(path.join(agentDir,'settings.json')).skills,[]);
assert.equal(fs.existsSync(path.join(root,'.install.lock')),false);
console.log('PASS: cài sạch, một runtime Pi, không skill, auth/permission, type của bản vá, pi-doctor --fingerprint, tự sửa runtime thiếu package, giữ tùy chỉnh và secret giả, chuyển model-roles.json cũ vào backups, giữ model đang chạy, pi-doctor báo model sai tên, bỏ nguồn skills cũ, lần cuối không đổi gì.');
console.log(`Fixture: ${root}`);
if(process.env.GITHUB_ENV){
  fs.appendFileSync(process.env.GITHUB_ENV,`PI_CONFIG_SMOKE_ROOT=${root}\nPI_CONFIG_SMOKE_AGENT_DIR=${agentDir}\nPI_CONFIG_SMOKE_BIN_DIR=${binDir}\n`);
}
