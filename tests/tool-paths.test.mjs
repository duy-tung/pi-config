import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {toolPaths} from '../assets/extensions/pi-auto-mode/lib/paths.ts';
import {resolveToolPath, writtenCandidates} from '../assets/extensions/pi-rewind/lib/paths.ts';

// Cổng quyền và rewind tự tính file mà tool của Pi sẽ mở, vì Pi không export hàm đó. Pi đổi luật thì test này đỏ:
// sửa hai file paths.ts trước khi nâng, nếu không luật deny xét nhầm file và rewind chụp nhầm file.
const root = process.env.PI_CONFIG_TEST_ROOT;
test('cổng quyền và rewind tính đường dẫn như tool file của Pi đang cài', {skip: !root}, async () => {
  const file = path.join(root, 'runtimes/current/node_modules/@earendil-works/pi-coding-agent/dist/core/tools/path-utils.js');
  const {readCandidates, resolveToCwd} = await import(pathToFileURL(file).href);
  const cwd = path.resolve('/w/dự án');
  for (const input of [
    'src/a.ts', '../b.ts', '/abs/y', '~', '~/x y.md', '@types/a.d.ts', '@~/x', '@file:///bad%2Fname', "it's.md", 'Ảnh 1.02.03 PM.png', 'a\u3000b.md', '\u3000',
    "\u00a0it's\u202fx 1 am.md", pathToFileURL(path.join(cwd, 'a b.md')).href, pathToFileURL(path.join(cwd, "it's\u00a0x.md")).href, '%20.md',
  ]) {
    const real = readCandidates(input, cwd).map(item => item.absolutePath);
    assert.equal(resolveToolPath(input, cwd), resolveToCwd(input, cwd), input);
    assert.equal(toolPaths(input, cwd, undefined, false).paths[0], resolveToCwd(input, cwd), input);
    assert.deepEqual(writtenCandidates(input, cwd), real, input);
    assert.deepEqual(toolPaths(input, cwd).named.slice(0, real.length), real, input);
  }
});
