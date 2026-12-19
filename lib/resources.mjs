import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {readJson, sha256} from './system.mjs';
import {parseModelRef, THINKING_LEVELS} from '../runtime/model-roles.mjs';


function contains(directory, file) {
  const relative = path.relative(directory, file);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

/**
 * File được gộp ba chiều khi cài lại: JSON của agent dir và file role agents/*.md của agent dir (frontmatter theo
 * từng khóa, prompt là một giá trị). File khác giữ nguyên nếu người dùng sửa.
 */
export const mergesConfig = (file, {agentDir}) =>
  (path.extname(file) === '.json' && contains(agentDir, file)) ||
  (path.extname(file) === '.md' && path.dirname(file) === path.join(agentDir, 'agents'));

// Chỉ gỡ đường dẫn của runtime đã ngừng phân phối, kể cả khi bộ lọc package đã
// đổi hoặc thiếu base. Sửa kế hoạch sau gộp để backup một lần và giữ nguyên base.
export function retireAdvisor({root,agentDir,state,wanted,log=console.log}, plan) {
  if (!fs.existsSync(plan.file)) return;
  const dir = path.join(root,'runtimes','current','node_modules','pi-advisor-flow');
  const source = item => typeof item === 'string' ? item : item?.source;
  const managed = item => {
    const ref = source(item);
    if (typeof ref !== 'string') return false;
    const resource = ref.trim().replace(/^[!+-]/u,'');
    const target = /^~[/\\]/u.test(resource) ? path.resolve(os.homedir(),resource.slice(2)) : path.resolve(agentDir,resource);
    return target === dir || contains(dir,target);
  };
  const current = JSON.parse(fs.readFileSync(plan.file,'utf8').replace(/^\uFEFF/u,''));
  const fields = ['packages','extensions','skills','themes','prompts'];
  const advisor = path.join(agentDir,'advisor.json');
  // Cấu hình có thể vẫn do một package cài riêng dùng, kể cả sau lần nâng cấp này.
  const standalone = ['packages','extensions'].some(key => Array.isArray(current[key]) && current[key].some(item =>
    !managed(item) && /(?:^|[:/\\])pi-advisor-flow(?:$|[@/\\])/iu.test(source(item))));
  if (standalone) wanted.add(advisor);
  if (!fields.some(key => Array.isArray(current[key]) && current[key].some(managed))) return;
  const settings = plan.content ? JSON.parse(plan.content) : structuredClone(current);
  // mergeSet giữ bộ lọc đã sửa, nhưng runtime mới không có đường dẫn này nữa.
  plan.conflicts = (plan.conflicts ?? []).filter(change => !managed(change.item));
  for (const key of fields) if (Array.isArray(settings[key])) settings[key] = settings[key].filter(item=>!managed(item));
  log('Đã bỏ đường dẫn pi-advisor-flow của runtime. Bộ lọc cũ nằm trong backup settings.json. Khi cần phản biện, giao reviewer.');
  // Nếu /model đã lưu giá trị khác mặc định thì giữ quyết định đó. Không lấy
  // executor từ một file lạ, một bản cài đã tắt hoặc không có base để đối chiếu.
  if (!standalone && Array.isArray(current.packages) && current.packages.some(managed) && state.files[advisor] && fs.existsSync(advisor) && fs.lstatSync(advisor).isFile()) {
    let old, base;
    try { old = readJson(advisor); } catch { log('Không đọc được advisor.json cũ, giữ model trong settings.json.'); }
    if (old?.alwaysOn === true && old.executor) {
      try { base = readJson(plan.baseFile); } catch { /* không đủ thông tin để thay model */ }
      const pin = parseModelRef(old.executor);
      if (pin && base && ['defaultProvider','defaultModel'].every(key => current[key] === base[key])) {
        settings.defaultProvider = pin.provider;
        settings.defaultModel = pin.id;
        // Pi chọn model đầu tiên trong scope nếu model chính nằm ngoài danh sách.
        const scope = settings.enabledModels;
        if (Array.isArray(scope) && scope.length && !scope.includes(old.executor)) {
          if (JSON.stringify(current.enabledModels) === JSON.stringify(base.enabledModels)) scope.push(old.executor);
          else log('Giữ enabledModels đã tuỳ chỉnh. Kiểm tra phạm vi của model chính trong /scoped-models.');
        }
        // Khi mở phiên mới, thinking theo model có ưu tiên hơn mặc định chung.
        if (current.defaultThinkingLevel === base.defaultThinkingLevel &&
            current.modelThinkingLevels?.[old.executor] === base.modelThinkingLevels?.[old.executor] &&
            THINKING_LEVELS.includes(old.executorEffort)) {
          settings.defaultThinkingLevel = old.executorEffort;
          if (Object.hasOwn(settings.modelThinkingLevels ?? {}, old.executor))
            settings.modelThinkingLevels[old.executor] = old.executorEffort;
        }
        log('Giữ model chính từng ghim bằng Advisor trong settings.json.');
      } else log('Giữ model trong settings.json. Kiểm tra executor cũ của advisor.json nếu muốn đổi bằng /model.');
    }
  }
  plan.content = JSON.stringify(settings,null,2)+'\n';
}

export function reconcileResources({root, agentDir, binDir, state, wanted, log = console.log}) {
  const scopes = [...['assets','vendor','bin','tests'].map(name => path.join(root,name)), agentDir, binDir];
  const references = [];
  // Thư mục được tham chiếu chỉ giữ file cũ khi nó không còn chứa file nào installer đang cài: tham chiếu tới cả
  // thư mục skills/extensions của installer (vd <root>/assets/extensions) không giữ mãi skill đã bị gỡ khỏi bản mới.
  const wantedFiles = [...wanted];
  const reference = directory => { if (!wantedFiles.some(file => contains(directory,file))) references.push(directory); };
  const settingsFile = path.join(agentDir,'settings.json');
  const settings = fs.existsSync(settingsFile) ? readJson(settingsFile) : {};
  for (const entry of [...(settings.extensions ?? []), ...(settings.themes ?? []), ...(settings.skills ?? []), ...(settings.prompts ?? []), ...(settings.packages ?? [])]) {
    const source = typeof entry === 'string' ? entry : entry?.source;
    if (typeof source !== 'string') continue;
    const resource = source.trim().replace(/^[!+-]/, '');
    if (/^(?:npm:|git:|https?:|github:)/u.test(resource)) continue;
    const target = resource === '~' || /^~[/\\]/u.test(resource)
      ? path.resolve(os.homedir(),resource.slice(2)) : path.resolve(agentDir,resource);
    if (!fs.existsSync(target)) {
      const wildcard = target.search(/[*?\[{]/u);
      if (wildcard >= 0) reference(path.dirname(target.slice(0,wildcard) + '_'));
      continue;
    }
    if (fs.statSync(target).isDirectory()) reference(target);
    else if (!wanted.has(target) || !state.files[target] || sha256(fs.readFileSync(target)) !== state.files[target]) references.push(path.dirname(target));
  }
  const archived = [], preserved = [];
  let archive;
  for (const [file, expected] of Object.entries(state.files)) {
    if (wanted.has(file)) continue;
    const scope = scopes.find(directory => contains(directory,file));
    // Mục ngoài mọi phạm vi (vd profiles.json, patches/manifest.json, runtimes/current/package.json của bản cài cũ)
    // không còn do installer ghi: chỉ bỏ khỏi state, không đụng tới file (runtime và bản vá tự quản lý file của chúng).
    if (!scope || !fs.existsSync(file)) { delete state.files[file]; continue; }
    if (/^(auth|credentials)\.json$|^\.env(?:\.|$)/u.test(path.basename(file))) continue;
    const info = fs.lstatSync(file);
    if (!info.isFile() || references.some(directory => contains(directory,file)) || sha256(fs.readFileSync(file)) !== expected) {
      preserved.push(file); log(`Giữ tài nguyên đang được tham chiếu hoặc đã tùy chỉnh: ${file}`); continue;
    }
    archive ??= path.join(root,'backups',`resources-${Date.now()}`);
    const target = path.join(archive,String(scopes.indexOf(scope)),path.relative(scope,file));
    fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});
    try { fs.renameSync(file,target); }
    catch (error) {
      if (error.code !== 'EXDEV') throw error;
      fs.copyFileSync(file,target,fs.constants.COPYFILE_EXCL);
      if (process.platform !== 'win32') fs.chmodSync(target,0o600);
      fs.unlinkSync(file);
    }
    if (process.platform !== 'win32') fs.chmodSync(target,0o600);
    delete state.files[file]; archived.push(file);
    // Thư mục chỉ còn rỗng sau khi dọn (vd skill đã gỡ) cũng bỏ, tới gốc phạm vi.
    for (let directory = path.dirname(file); contains(scope,directory); directory = path.dirname(directory)) {
      try { fs.rmdirSync(directory); } catch { break; }
    }
  }
  if (archived.length) log(`Đã lưu ${archived.length} tài nguyên ngoài cấu hình hiện tại tại ${archive}.`);
  return {archived,preserved,archive};
}
