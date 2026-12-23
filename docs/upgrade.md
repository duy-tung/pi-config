# Nâng phiên bản Pi và package

Mọi thứ cài vào runtime đều ghim: phiên bản trong `manifests/current/package.json`, integrity trong `package-lock.json`, tarball `vendor/*.tgz` theo sha256, và từng bản vá theo checksum source trước/sau (`assets/patches.json`). Nâng một package là cập nhật cả chuỗi này theo thứ tự dưới. Hai script làm phần tính toán; bước nào cũng chạy lại được.

## 1. Manifest

Sửa phiên bản trong `manifests/current/package.json` (`dependencies` và, với package vendor, `piPlatform.localPackages.<tên>`: `version`, `source`, `upstreamTarball`, `upstreamIntegrity` lấy từ `npm view <tên>@<phiên bản> dist.integrity`). Tên tarball vendor mang phiên bản Pi mà nó mở peer range, vd `pi-background-tasks-2.6.10-pi1110.tgz`; đổi Pi thì đổi hậu tố và đường dẫn `file:` trong `dependencies`.

## 2. Tarball vendor

Package có peer range `@earendil-works/pi-*` chưa gồm phiên bản Pi đang ghim được đóng gói lại, chỉ thêm `|| <phiên bản Pi>` vào peer metadata:

```sh
python3 scripts/rebuild-vendor.py --write
```

Script tải tarball upstream, kiểm integrity, sửa peer metadata, đóng gói lại tất định (cùng byte trên Python 3.11–3.13) và in `sha256` mới cho package đã đổi; chép số đó vào `localPackages.<tên>.sha256`. Không `--write` thì script chỉ kiểm, và CI chạy đúng bước kiểm này để chứng minh tarball trong repo tái tạo được từ upstream. Package upstream đã gồm phiên bản Pi thì bỏ khỏi `localPackages` và dùng bản npm.

## 3. Lockfile

Tạo lockfile trong thư mục tạm có cùng bố cục (`manifests/current` và `vendor` cạnh nhau), không cài vào repo:

```sh
tmp=$(mktemp -d) && mkdir -p "$tmp/manifests" && cp -r manifests/current "$tmp/manifests/" && cp -r vendor "$tmp/"
(cd "$tmp/manifests/current" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund)
cp "$tmp/manifests/current/package-lock.json" manifests/current/
```

Đọc diff của lockfile: chỉ các package định nâng và dependency của chúng được đổi.

Các mục `overrides` trong manifest giữ các dependency gián tiếp ở bản đã vá.

- Pi 1.11.0 ghim `semver` 7.8.5. Bộ cài dùng 7.8.6 để xử lý [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6).
- `pi-web-access` 0.49.0 yêu cầu `linkedom` ^0.16.0. Bộ cài dùng 0.18.15 để cả extension và `defuddle` dùng chung `css-select` 7.0.0 và `css-what` 8.1.0. Smoke test `native-search-wire` kiểm tra `fetch_content` trích nội dung HTML.

Sau khi nâng, bỏ từng override khi upstream đã cho phép dùng bản vá. Kiểm tra bằng `npm audit --package-lock-only --prefix manifests/current` và chạy lại smoke.

TypeScript 7.0.2 chỉ dùng trong smoke test. Khi nâng, tạo lockfile riêng ở bản sao tạm của `manifests/typecheck` chưa có `node_modules` để giữ các gói trình biên dịch cho mọi nền tảng.

## 4. Bản vá

```sh
node scripts/rehash-patches.mjs          # cài lockfile vào thư mục tạm, áp từng bản vá, báo neo không khớp
node scripts/rehash-patches.mjs --write  # ghi phiên bản và checksum mới vào assets/patches.json
```

`OK` là bản vá khớp như cũ; `NEW` là source đổi nhưng mọi neo `before` vẫn khớp đúng số lần, checksum mới được tính; `FAIL` là neo không còn khớp: đọc source mới, sửa `before`/`after` (hoặc file trong `assets/patches/`) rồi chạy lại. Bản vá upstream đã sửa thì xoá spec. `--modules <node_modules>` dùng một runtime có sẵn chưa vá.

Khi nâng phiên bản giao diện, thử trên bản cài tạm đã bỏ từng bản vá tương ứng. Gỡ bản vá khi package gốc đáp ứng các điều kiện sau và vẫn qua smoke test.

| Thành phần | Hành vi cần giữ | Kiểm thử |
|---|---|---|
| `pi-open-tui` · `footer.ts` | Quota hiện một lần cạnh model và mức thinking, kể cả khi nhúng vào editor. Trạng thái công cụ khác vẫn hiện riêng. | [quota-footer](../tests/quota-footer.test.mjs) |
| `pi-subagents` · `src/index.ts` | Kết quả mở rộng của `Agent`, thông báo hoàn thành và `get_subagent_result` hiển thị Markdown. Bản thu gọn giữ văn bản gốc. | [subagent-markdown](../tests/subagent-markdown.test.mjs) và kiểm thông báo trong phiên tương tác |
| `pi-subagents` · `agents-menu.ts` | Đổi model và mức thinking theo vai trong `/agents` mà vẫn giữ phần còn lại của file vai. | [agent-models](../tests/agent-models.test.mjs) |

## 5. Kiểm và tài liệu

- `npm run check`, `npm test` (gồm `patched-typecheck`: bản vá không thêm lỗi kiểu), `npm run smoke` (cài thật với provider giả).
- Rà breaking change trong CHANGELOG của Pi và từng package: API extension, tên tool, sự kiện, cấu hình mặc định.
- Khi nâng Pi, `tests/tool-paths.test.mjs` trong smoke đối chiếu đường dẫn cổng quyền và rewind với `core/tools/path-utils.js` của Pi. Nếu luật đổi, rà `lib/paths.ts` của cả hai extension; cổng quyền còn phải xét cách hiểu của tool cũ bỏ `@` đầu.
- Rà thay đổi dạng request tới Anthropic (`pi-ai/dist/api/anthropic-messages.js`): pi-anthropic-auth shape request qua `onPayload`, nên phần Pi sửa sau bước đó (vd message threads bỏ `system` ở lượt sau) không còn shaping; từ 3.6.0 pi-anthropic-auth gắn lại billing header cho lượt đó ở tầng transport. `tests/claude-effort-wire.test.mjs` kiểm ba lượt liên tiếp; thay đổi như vậy cần một phiên thật vài lượt (xem header `anthropic-ratelimit-unified-*`) trước khi để mặc định.
- Changelog của package: Pi hiện mọi mục có số lớn hơn phiên bản đã xem rồi ghi lại phiên bản đang cài, nên một mục đánh số cao hơn phiên bản đang cài sẽ hiện ở mọi phiên mới. `tests/extension-changelog.test.mjs` (chạy trong smoke) bắt trường hợp này. Kiểm tra xem upstream đã bỏ mục sai chưa trước khi thêm bản vá.
- Cập nhật bảng phiên bản và đoạn về vendor trong README; `THIRD_PARTY_NOTICES.md` khi thêm/bỏ package hoặc vendor; `AGENTS.md` của repo và `docs/` khi hành vi đổi.
- Đẩy nhánh và chờ CI xanh trên Ubuntu và macOS.
