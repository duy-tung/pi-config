import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {joinRole, splitRole} from './model-roles.mjs';

/**
 * Gộp ba chiều cho file cấu hình JSON và file role của installer (bản cài chép file này vào <root>/bin cho
 * pi-doctor). Các hàm gộp không đọc/ghi file; planConfigFile và writeConfigPlan ở cuối file làm việc với file.
 * base: mặc định installer ghi lần trước (<root>/state/defaults); next: mặc định mới; current: file hiện tại,
 * mà Pi và người dùng có thể đã sửa (Pi ghi lại settings.json khi đổi model, thinking, theme...).
 * Giá trị undefined nghĩa là thiếu khóa. Không có base thì gộp cộng dồn: giữ mọi giá trị hiện có, chỉ thêm phần thiếu.
 */


// Mảng dạng tập hợp, theo tên file: gộp theo phần tử và giữ thứ tự của file hiện tại. Mảng khác là một giá trị.
const SET_PATHS = {
  'settings.json': {paths: new Set(['permissions.allow', 'permissions.ask', 'permissions.deny', 'enabledModels', 'skills', 'themes', 'prompts', 'extensions', 'packages'])},
  // Hai danh sách provider của pi-web-access đi theo cặp (providerListsLoad). Gộp theo phần tử để provider mặc định mới
  // bỏ thì rời cả hai danh sách, kể cả khi người dùng đã sửa một trong hai.
  // ordered: thứ tự là thứ tự ưu tiên và danh sách là allowlist, nên danh sách chưa sửa nhận nguyên mặc định mới, còn
  // khi chưa có base thì giữ danh sách hiện có thay vì cộng dồn (provider người dùng đã bỏ không tự quay lại).
  // loads: file đang nạp được thì sau khi gộp hai danh sách vẫn phải nạp được (mergeConfig).
  'web-search.json': {paths: new Set(['webSearch.allowedProviders', 'searchRouting.providers']), ordered: true, loads: providerListsLoad},
};
/** Các mảng dạng tập hợp của một file cấu hình (theo tên file); undefined khi file không có mảng nào như vậy. */
export const setPathsOf = file => Object.hasOwn(SET_PATHS, path.basename(file)) ? SET_PATHS[path.basename(file)] : undefined;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => isObject(object) && Object.hasOwn(object, key) ? object[key] : undefined;
// Gán như thuộc tính riêng: khóa "__proto__" từ JSON không được đổi prototype.
const assign = (object, key, value) => Object.defineProperty(object, key, {value, enumerable: true, writable: true, configurable: true});

/**
 * pi-web-access không nạp web-search.json (mất mọi web tool) khi một danh sách provider rỗng hoặc trùng mục, khi có
 * searchRouting mà thiếu providers, hay khi searchRouting.providers hoặc provider cố định (provider/searchProvider) trỏ
 * tới provider ngoài webSearch.allowedProviders. Nó so tên sau khi bỏ khoảng trắng và đổi về chữ thường; không có
 * allowlist thì mọi provider đều được phép. Chỉ đọc phần liên quan tới các danh sách đó.
 */
function providerSelections(config) {
  const normal = item => typeof item === 'string' ? item.trim().toLowerCase() : item;
  const names = value => Array.isArray(value) && value.length > 0 && new Set(value.map(normal)).size === value.length ? value.map(normal) : undefined;
  const webSearch = own(config, 'webSearch'), routing = own(config, 'searchRouting');
  const restricted = isObject(webSearch) && Object.hasOwn(webSearch, 'allowedProviders');
  const allowed = restricted ? names(webSearch.allowedProviders) : undefined;
  const routed = routing === undefined ? [] : names(own(routing, 'providers'));
  let valid = (!restricted || allowed !== undefined) && routed !== undefined;
  const fixed = [];
  for (const key of ['searchProvider', 'provider']) {
    const value = own(config, key);
    if (Array.isArray(value)) { const list = names(value); if (list) fixed.push(...list); else valid = false; }
    else if (typeof value === 'string' && !['', 'auto', 'all'].includes(normal(value))) fixed.push(normal(value));
  }
  return {valid: valid && (!allowed || routed.every(name => allowed.includes(name))), allowed, fixed};
}
/**
 * value nạp được hay không, xét theo file hiện tại: provider cố định chỉ tính khi allowlist của current đang cho phép
 * nó (pi-web-access coi tên lạ là auto, và lỗi có sẵn của file không tính cho lần gộp).
 */
function providerListsLoad(value, current = value) {
  const now = providerSelections(value), before = providerSelections(current);
  const fixed = now.fixed.filter(name => !before.allowed || before.allowed.includes(name));
  return now.valid && (!now.allowed || fixed.every(name => now.allowed.includes(name)));
}

export function deepEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => deepEqual(item, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
}

const canonical = value => JSON.stringify(value, (key, item) => isObject(item)
  ? Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]])) : item);
// packages: chuỗi và {source, extensions} cùng source là một mục (người dùng có thể lọc extension của package).
function itemKey(setPath, item) {
  if (typeof item === 'string') return `s:${item}`;
  if (setPath === 'packages' && typeof item?.source === 'string') return `s:${item.source}`;
  return `j:${canonical(item)}`;
}
const itemLabel = item => typeof item === 'string' ? item : typeof item?.source === 'string' ? item.source : canonical(item);

// Kết quả = current + mục next thêm so với base (nối cuối) − mục next bỏ so với base; không có base thì là hợp.
function mergeSet(path, base, next, current, context) {
  const setPath = path.join('.');
  const index = list => new Map((Array.isArray(list) ? list : []).map(item => [itemKey(setPath, item), item]));
  const before = index(base), after = index(next), mine = index(current);
  const value = [], added = [], removed = [];
  const conflict = (item, currentItem, nextItem) => context.conflicts.push({path, item: itemLabel(item), current: currentItem, next: nextItem});
  for (const item of current) {
    const key = itemKey(setPath, item), old = before.get(key), fresh = after.get(key);
    if (!before.has(key) || deepEqual(old, fresh)) {
      // Mục người dùng tự thêm hoặc mục mặc định không đổi. Mục mặc định mới trùng source nhưng khác nội dung: giữ của người dùng.
      if (!before.has(key) && after.has(key) && !deepEqual(item, fresh)) conflict(item, item, fresh);
      value.push(item);
    } else if (deepEqual(item, old)) {
      // Mặc định mới bỏ hoặc đổi mục người dùng chưa sửa.
      if (!after.has(key)) removed.push(item);
      else { value.push(fresh); context.changes.push({type: 'set', path, item: itemLabel(item), from: item, to: fresh}); }
    } else {
      if (!deepEqual(item, fresh)) conflict(item, item, fresh);
      value.push(item);
    }
  }
  for (const [key, item] of after) {
    if (mine.has(key)) continue;
    if (!before.has(key)) { value.push(item); added.push(item); }
    // Người dùng đã bỏ một mục mặc định: vẫn bỏ, kể cả khi mặc định mới đổi nội dung mục đó (báo xung đột).
    else if (!deepEqual(before.get(key), item)) conflict(item, undefined, item);
  }
  return finishSet(path, value, added, removed, context);
}

// Luật riêng của settings.json sau khi gộp: pi-auto-mode nạp sau cùng
// để duyệt input cuối của mỗi tool call.
function finishSet(path, value, added, removed, context) {
  const setPath = path.join('.');
  let result = value;
  if (added.length || removed.length) context.changes.push({type: 'items', path, added, removed});
  if (setPath === 'extensions') {
    const exclusion = entry => typeof entry === 'string' && /^[!-]/u.test(entry.trim());
    const autoMode = entry => typeof entry === 'string' && !/^[!+-]/u.test(entry.trim()) && /(?:^|[\\/])pi-auto-mode[\\/]*$/u.test(entry.trim());
    const first = result.findIndex(autoMode);
    if (first >= 0 && result.slice(first).some(entry => !autoMode(entry) && !exclusion(entry))) {
      const moved = result.filter(autoMode);
      result = [...result.filter(entry => !autoMode(entry)), ...moved];
      context.changes.push({type: 'last', path, item: moved.at(-1)});
    }
  }
  return result;
}

const modelKeys = ['defaultProvider', 'defaultModel'];
function mergeLeaf(path, base, next, current, context) {
  if (deepEqual(current, next)) return current;
  if (context.customModel && path.length === 1 && modelKeys.includes(path[0]) && !deepEqual(next, base)) {
    context.conflicts.push({path, current, next});
    return current;
  }
  if (deepEqual(current, base)) {
    // Người dùng chưa đổi giá trị này: nhận mặc định mới (kể cả khi mặc định mới bỏ khóa).
    context.changes.push(current === undefined ? {type: 'add', path, value: next}
      : next === undefined ? {type: 'delete', path} : {type: 'set', path, from: current, to: next});
    return next;
  }
  if (deepEqual(next, base)) return current;
  context.conflicts.push({path, current, next});
  return current;
}

function mergeNode(path, base, next, current, context) {
  const setPath = path.join('.');
  // Lượt gộp lại của mergeConfig: danh sách (hoặc object chứa nó) mà file hiện tại không có thì không thêm.
  if (context.keepSets && current === undefined && [...context.sets.paths].some(item => item === setPath || item.startsWith(`${setPath}.`))) {
    if (next !== undefined) context.conflicts.push({path, current, next});
    return undefined;
  }
  if (context.sets?.paths.has(setPath) && Array.isArray(next) && Array.isArray(current)) {
    // Lượt gộp lại của mergeConfig: giữ danh sách của người dùng, báo xung đột nếu khác mặc định mới.
    if (context.keepSets) { if (!deepEqual(current, next)) context.conflicts.push({path, current, next}); return current; }
    if (context.sets.ordered && (!Array.isArray(base) || deepEqual(current, base))) return mergeLeaf(path, base, next, current, context);
    return mergeSet(path, Array.isArray(base) ? base : undefined, next, current, context);
  }
  if (!isObject(next) || !isObject(current)) return mergeLeaf(path, base, next, current, context);
  // Hai bên đều là object: gộp theo khóa, giữ thứ tự khóa của file hiện tại, khóa mới thêm vào cuối.
  const result = {};
  for (const key of Object.keys(current)) {
    const value = mergeNode([...path, key], own(base, key), own(next, key), current[key], context);
    if (value !== undefined) assign(result, key, value);
  }
  for (const key of Object.keys(next)) {
    if (Object.hasOwn(current, key)) continue;
    const value = mergeNode([...path, key], own(base, key), next[key], undefined, context);
    if (value !== undefined) assign(result, key, value);
  }
  return result;
}

/**
 * base undefined: gộp cộng dồn cho bản cài trước khi có base (giữ mọi giá trị hiện có, thêm khóa và mục còn thiếu).
 * sets: các mảng dạng tập hợp của file (setPathsOf); settings: true là cách viết gọn cho settings.json, gồm cả luật
 * thứ tự extension. sets.loads: các danh sách đó đi theo cặp; gộp cho ra file không nạp được từ một file đang nạp
 * được (vd mọi provider người dùng định tuyến đều bị mặc định mới bỏ) thì gộp lại: giữ nguyên các danh sách đang có
 * (danh sách file không có thì không thêm) và báo xung đột.
 */
export function mergeConfig({base, next, current, settings = false, sets = settings ? SET_PATHS['settings.json'] : undefined}) {
  // Provider và model xác định một lựa chọn. Không ghép hai nửa từ hai hồ sơ.
  const customModel = sets === SET_PATHS['settings.json'] &&
    modelKeys.every(key => typeof current?.[key] === 'string' && typeof base?.[key] === 'string') &&
    modelKeys.some(key => current[key] !== base[key]);
  const run = keepSets => {
    const context = {sets, keepSets, customModel, changes: [], conflicts: []};
    return {value: mergeNode([], base, next, current, context), changes: context.changes, conflicts: context.conflicts};
  };
  const merged = run(false);
  return sets?.loads && !sets.loads(merged.value, current) && sets.loads(current) ? run(true) : merged;
}

const stringify = value => `${JSON.stringify(value, null, 2)}\n`;

// Phần prompt (thân file) của file role là một giá trị khi gộp; tên này không thể là khóa frontmatter.
const PROMPT = '(prompt)';
const roleObject = role => ({...role.fields, [PROMPT]: role.body});

/**
 * Gộp ba chiều file role của pi-subagents (agents/*.md): mỗi khóa frontmatter (model, thinking, tools...) là một
 * giá trị, phần prompt là một giá trị. Sửa dòng model không còn giữ nguyên cả file: prompt mới vẫn vào được.
 * unedited như reconcileJson. Trả content undefined khi giữ nguyên file; invalid khi frontmatter không đọc được.
 */
export function reconcileRole({next, current, base, unedited = false}) {
  if (current === undefined) return {content: next, changes: [], conflicts: []};
  const mine = splitRole(current), fresh = splitRole(next);
  if (!mine || !fresh) return {invalid: true, changes: [], conflicts: []};
  if (deepEqual(roleObject(mine), roleObject(fresh))) return {changes: [], conflicts: []};
  const old = base === undefined ? undefined : splitRole(base);
  if ((old && deepEqual(roleObject(mine), roleObject(old))) || (!old && unedited)) return {content: next, changes: [], conflicts: []};
  const merged = mergeConfig({base: old && roleObject(old), next: roleObject(fresh), current: roleObject(mine)});
  const {[PROMPT]: body = '', ...fields} = merged.value;
  return {
    content: deepEqual(merged.value, roleObject(mine)) ? undefined : joinRole({fields, body}),
    changes: merged.changes, conflicts: merged.conflicts, additive: !old,
  };
}

/**
 * Quyết định nội dung mới của một file cấu hình JSON khi cài lại (chuỗi vào, chuỗi ra).
 * unedited: file khớp checksum installer ghi lần trước, chỉ dùng khi chưa có base.
 * Trả content undefined khi giữ nguyên file; invalid khi file hiện tại không phải JSON.
 */
export function reconcileJson({next, current, base, unedited = false, settings = false, sets = settings ? SET_PATHS['settings.json'] : undefined}) {
  const nextValue = JSON.parse(next);
  if (current === undefined) return {content: next, changes: [], conflicts: []};
  let currentValue, baseValue;
  try { currentValue = JSON.parse(current.replace(/^\uFEFF/u, '')); } catch { return {invalid: true, changes: [], conflicts: []}; }
  if (base !== undefined) { try { baseValue = JSON.parse(base); } catch { baseValue = undefined; } }
  if (deepEqual(currentValue, nextValue)) return {changes: [], conflicts: []};
  // File chưa sửa so với lần cài trước: nhận nguyên mặc định mới, như file installer tự quản lý.
  if (baseValue !== undefined && deepEqual(currentValue, baseValue)) return {content: next, changes: [], conflicts: []};
  if (baseValue === undefined && unedited) return {content: next, changes: [], conflicts: []};
  const merged = mergeConfig({base: baseValue, next: nextValue, current: currentValue, sets});
  return {
    content: deepEqual(merged.value, currentValue) ? undefined : stringify(merged.value),
    changes: merged.changes, conflicts: merged.conflicts, additive: baseValue === undefined,
  };
}

const formatPath = (path, item) => (path.map((key, i) => /^[A-Za-z_$][\w$]*$/u.test(key)
  ? `${i ? '.' : ''}${key}` : `[${JSON.stringify(key)}]`).join('') || '(toàn file)') + (item === undefined ? '' : `[${JSON.stringify(item)}]`);
const formatValue = value => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
};
const quote = value => formatValue(JSON.stringify(value) ?? 'undefined');

function formatChange(change) {
  if (change.path[0] === PROMPT) return 'cập nhật phần prompt theo bản mới';
  const where = formatPath(change.path, change.type === 'last' ? undefined : change.item);
  if (change.type === 'add') return `thêm ${where} = ${quote(change.value)}`;
  if (change.type === 'delete') return `bỏ ${where} (mặc định mới không còn khóa này)`;
  if (change.type === 'set') return `${where}: ${quote(change.from)} → ${quote(change.to)}`;
  if (change.type === 'last') return `đưa ${formatValue(change.item)} về cuối ${where} (pi-auto-mode phải nạp sau cùng)`;
  return [change.added.length ? `thêm vào ${where}: ${change.added.map(formatValue).join(', ')}` : '',
    change.removed.length ? `bỏ khỏi ${where}: ${change.removed.map(formatValue).join(', ')}` : ''].filter(Boolean).join('; ');
}

function formatConflict(conflict, additive) {
  if (conflict.path[0] === PROMPT) {
    return `xung đột: ${additive ? 'giữ phần prompt hiện có, khác bản mới' : 'giữ phần prompt bạn đã sửa; bản mới cũng đổi phần này'}` +
      ' (muốn nhận bản mới: đổi tên file rồi cài lại)';
  }
  const where = formatPath(conflict.path, conflict.item);
  const kept = additive ? 'giữ giá trị hiện có' : 'giữ giá trị của bạn';
  if (conflict.current === undefined) return `xung đột: giữ việc bạn bỏ ${where}; mặc định mới là ${quote(conflict.next)}`;
  if (conflict.next === undefined) return `xung đột: ${kept} cho ${where}; mặc định mới đã bỏ khóa này`;
  return `xung đột: ${kept} cho ${where}; mặc định mới là ${quote(conflict.next)}`;
}

/** Dòng báo cáo tiếng Việt cho một file đã gộp; rỗng khi không có gì để báo. */
export function describeMerge({file, changes = [], conflicts = [], additive = false}) {
  if (!changes.length && !conflicts.length) return [];
  const header = additive
    ? `Chưa có mặc định của lần cài trước cho ${file}: giữ mọi giá trị hiện có${changes.length ? ', thêm phần mặc định mới còn thiếu' : ''}:`
    : changes.length ? `Đã gộp mặc định mới vào ${file}, giữ phần bạn đã sửa:` : `Giữ phần bạn đã sửa trong ${file}:`;
  return [header, ...changes.map(change => `  - ${formatChange(change)}`), ...conflicts.map(conflict => `  - ${formatConflict(conflict, additive)}`)];
}

/** SHA-256 hex; dùng chung cho installer và doctor. */
export const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');

/** Base (mặc định đã ghi lần cài trước) của một file được gộp, theo đường dẫn tuyệt đối; giữ đuôi của file. */
export const defaultsFile = (root, file) => path.join(root, 'state', 'defaults', `${sha256(file).slice(0, 24)}${path.extname(file) || '.json'}`);

export function writeAtomic(file, bytes, mode) {
  fs.mkdirSync(path.dirname(file), {recursive: true, mode: 0o700});
  const temporary = `${file}.${process.pid}.install-tmp`;
  fs.writeFileSync(temporary, bytes, {mode});
  fs.renameSync(temporary, file);
  if (process.platform !== 'win32') fs.chmodSync(file, mode);
}

/** Chép file sắp bị ghi đè vào <root>/backups/<thời điểm>/, theo đường dẫn so với root. */
export function backupFile(root, file) {
  const target = path.join(root, 'backups', new Date().toISOString().replaceAll(':', '-'), path.relative(root, file).replaceAll('..', 'parent'));
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.copyFileSync(file, target);
}

/**
 * Kế hoạch cập nhật một file cấu hình JSON hoặc file role, chưa ghi gì: gộp mặc định mới (content) với file hiện tại
 * theo base. recorded là checksum installer ghi lần trước, dùng khi chưa có base. Giữ nguyên (preserved) file không
 * đọc được (JSON hỏng, frontmatter không phải dạng key: value) và file có sẵn trước khi cài mà installer chưa từng
 * ghi (không có base lẫn checksum).
 * Kết quả: content là nội dung mới (undefined: giữ file), base là mặc định cần lưu (undefined: base đã đúng), recorded
 * là checksum của mặc định mới, không phải của file sau khi gộp: file còn phần người dùng sửa không bao giờ khớp nó,
 * nên vẫn là "đã sửa" khi mất base và không bị lưu trữ khi installer thôi quản lý file.
 */
export function planConfigFile({root, file, content, recorded}) {
  const exists = fs.existsSync(file);
  if (exists && fs.lstatSync(file).isSymbolicLink()) throw new Error(`Không ghi đè symlink: ${file}`);
  const current = exists ? fs.readFileSync(file) : undefined;
  const baseFile = defaultsFile(root, file);
  const base = fs.existsSync(baseFile) ? fs.readFileSync(baseFile, 'utf8') : undefined;
  const kept = reason => ({file, preserved: reason, changes: [], conflicts: []});
  if (current !== undefined && base === undefined && recorded === undefined && sha256(current) !== sha256(content)) return kept('foreign');
  const unedited = current !== undefined && sha256(current) === recorded;
  const text = current?.toString('utf8');
  const plan = path.extname(file) === '.md'
    ? reconcileRole({next: content, current: text, base, unedited})
    : reconcileJson({next: content, current: text, base, unedited, sets: setPathsOf(file)});
  if (plan.invalid) return kept('invalid');
  return {
    file, baseFile, content: plan.content, base: base === content ? undefined : content,
    recorded: sha256(content), changes: plan.changes, conflicts: plan.conflicts, additive: plan.additive === true,
  };
}

/** Ghi kế hoạch của planConfigFile: backup file cũ trước khi ghi đè, rồi lưu mặc định mới làm base. */
export function writeConfigPlan(plan, {backup = () => {}} = {}) {
  if (plan.content !== undefined) {
    if (fs.existsSync(plan.file)) backup(plan.file);
    writeAtomic(plan.file, Buffer.from(plan.content), 0o600);
  }
  if (plan.base !== undefined) writeAtomic(plan.baseFile, Buffer.from(plan.base), 0o600);
}

/** planConfigFile rồi writeConfigPlan (installer). */
export function reconcileConfigFile({root, file, content, recorded, backup = () => {}}) {
  const plan = planConfigFile({root, file, content, recorded});
  if (plan.preserved) return {preserved: plan.preserved, written: false, changes: [], conflicts: []};
  writeConfigPlan(plan, {backup});
  return {recorded: plan.recorded, written: plan.content !== undefined, changes: plan.changes, conflicts: plan.conflicts, additive: plan.additive};
}
