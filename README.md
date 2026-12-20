# pi-config

[![Kiểm thử cài đặt](https://github.com/duy-tung/pi-config/actions/workflows/test.yml/badge.svg)](https://github.com/duy-tung/pi-config/actions/workflows/test.yml)

Bộ cài **Pi 1.10.0** cho **macOS, Linux và Windows**: model theo vai trò, context riêng cho agent, native web search của Claude (không gửi truy vấn cho bên thứ ba), quota Claude trong footer, permission kiểu Claude Code (manual, accept edits, auto mode và bypass) và giao diện Rosé Pine. Không kèm skill nào. Dependency và bản vá được ghim để tái lập cấu hình.

## Cài đặt

macOS / Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/duy-tung/pi-config/main/install.sh | bash
```

Windows PowerShell 5.1 trở lên:

```powershell
& ([scriptblock]::Create((Invoke-RestMethod 'https://raw.githubusercontent.com/duy-tung/pi-config/main/install.ps1').TrimStart([char]0xFEFF)))
```

Bootstrap chuẩn bị Node **24.15.0** theo user và Git Bash trên Windows khi cần, kiểm SHA256 rồi chạy installer. Mở terminal mới và chạy `pi`. Không cần đăng nhập GitHub hoặc quyền quản trị để cài.

Hai lệnh trên lấy bản mới nhất của nhánh `main`. Để cài đúng một bản đã kiểm chứng, thay `main` trong URL bằng commit đó và đặt `PI_CONFIG_REF` cùng commit, vd `curl -fsSL https://raw.githubusercontent.com/duy-tung/pi-config/<commit>/install.sh | PI_CONFIG_REF=<commit> bash` ([platforms.md](docs/platforms.md)).

Chi tiết kiến trúc CPU, công cụ hệ thống và tùy chọn đường dẫn: [docs/platforms.md](docs/platforms.md). Có thể xem [install.sh](install.sh), [install.ps1](install.ps1) và [install.mjs](install.mjs) trước khi chạy.

## Đăng nhập dịch vụ

1. Chạy `pi`, dùng `/login` và chọn **Anthropic** (gói Pro/Max), hoặc đặt `ANTHROPIC_API_KEY`. Mọi vai mặc định là Claude: parent và worker Opus 5.5, researcher Sonnet 5.5, reviewer Fable 5.1, bộ phân loại của auto mode Sonnet 5.5. Xem [docs/claude-setup.md](docs/claude-setup.md).
2. Tuỳ chọn: model của OpenCode Go (vd GLM) dùng được sau khi `/login` → **OpenCode Go** hoặc đặt `OPENCODE_API_KEY`.

Một cấu hình Pi dùng auth của agent directory. Repo không chứa credential, token hay dữ liệu phiên của người dùng; không nhập key vào chat hoặc commit vào Git.

## Một phiên Pi, các slash command

Chạy `pi` để mở Claude Opus 5.5/high với toàn bộ công cụ. Các workflow được điều khiển trong cùng phiên:

| Công việc | Lệnh |
|---|---|
| Shell job nền | `/bg --name "Dev server" npm run dev`, `/jobs`, `/logs`, `/kill` |
| Rewind code/hội thoại | `Esc Esc`, `/rewind`, `/redo`; `/clear` mở phiên mới |
| Permission | `/permissions` (đổi mode manual / accept edits / auto / [bypass], model phân loại, lệnh bị chặn, luật, `test <lệnh>`), `/add-dir` |
| Model và reasoning | `/model`, `/thinking`, `Shift+Tab` (hoặc `Alt+T`) đổi mức thinking |
| Công cụ và giao diện | `/agents`, `/claude-usage`, `/open-tui` |

Khi hai lần thử cùng thất bại hoặc cần phản biện độc lập, giao `reviewer` đọc bằng chứng và kiểm tra một giả thuyết cụ thể. Parent quyết định có thử tiếp trong phạm vi được giao hay dừng và báo vướng mắc.

Background cung cấp shell jobs. Khi job kết thúc (xong, lỗi hoặc bị dừng), thông báo `<background-task-notification>` tự mở lượt mới cho phiên chính, nên model kết thúc lượt thay vì chờ hay hỏi trạng thái liên tục; không cần gửi tin để nó làm tiếp. Với dev server, watcher hoặc job không cần xử lý khi xong, model đặt `triggerOnCompletion:false`: thông báo vẫn vào hội thoại nhưng không đánh thức model. Model delegation dùng `Agent`.

Rewind (`pi-rewind`, extension của repo) theo giao diện `/rewind` của Claude Code: mỗi prompt có checkpoint; `Esc Esc` hoặc `/rewind` mở danh sách prompt kèm số dòng đã đổi, rồi chọn khôi phục code, hội thoại, cả hai, hoặc tóm tắt từ/đến prompt đó. File do `edit`/`write` sửa luôn được theo dõi; file do `bash`/`Agent` và lệnh `!` của bạn sửa được theo dõi trong git worktree. `/tree` và `/fork` của Pi cũng hỏi có khôi phục code về cùng điểm không. Mục Redo trong menu (hoặc `/redo`) hoàn tác lần rewind gần nhất, và ngay sau Redo có mục Undo redo để lấy lại việc đã làm sau lần rewind. `/clear` mở phiên mới như `/new`, và menu của phiên mới có mục quay lại phiên cũ. Nếu Pi thoát giữa lúc khôi phục code, menu cho hoàn tất hoặc hoàn tác lần khôi phục đó. Chi tiết và giới hạn: [docs/rewind.md](docs/rewind.md).

Permission (`pi-auto-mode`, extension của repo) có bốn mode như Claude Code. **Auto** là mặc định: thao tác đọc, lệnh chỉ đọc và sửa file trong project chạy ngay; đọc file ngoài project chỉ hỏi một lần đầu; lệnh khác qua bộ phân loại hai giai đoạn.
- Giai đoạn 1 là Claude Sonnet 5.5 với mức suy luận thấp nhất (`low`, vì Sonnet 5.5 không tắt được suy luận), trả lời trong vài token; lệnh nó cho qua chạy luôn.
- Giai đoạn 2 cũng là Sonnet 5.5, có suy luận, chỉ xét lệnh bị gắn cờ. Cả hai chỉ thấy tin nhắn của người dùng cùng lệnh của agent, không thấy lời agent hay kết quả tool.
- Lệnh bị chặn trả lý do cho agent để đi đường an toàn hơn; 3 lần chặn liên tiếp hoặc 20 lần trong phiên thì hỏi người dùng.

**Manual** (mode default của Claude Code) quyết định như auto nhưng hỏi bạn thay cho bộ phân loại, kể cả khi sửa file và đọc ngoài workspace (cho đọc cả thư mục tới hết phiên); không gọi model nào, không có UI thì chặn. Hộp hỏi có Yes; Yes, and don't ask again (lệnh shell lưu luật theo tiền tố cho repo, dùng chung mọi worktree, ngoài repo; sửa file thì chuyển sang accept edits); Yes, and switch to auto mode (lệnh shell); No (dừng lượt); No, and tell Pi what to do differently. **Accept edits** như manual nhưng sửa file và `mkdir`/`touch`/`rm`/`rmdir`/`mv`/`cp`/`sed -i` trong workspace chạy ngay.

**Bypass** có thể chọn khi mở bằng `--dangerously-skip-permissions`, `--permission-mode bypass`, `--allow-dangerously-skip-permissions` hoặc khi `permissions.defaultMode` là `bypass`. Chế độ này bỏ qua bộ phân loại, vẫn giữ luật deny và ask. `rm` vào `/`, `~` hay thư mục làm việc thì hỏi bạn trước, ở auto và bypass có đếm ngược 2 phút. Không có lớp chặn riêng cho git phá huỷ: auto để bộ phân loại xét, manual hỏi, bypass chạy. Mode đổi trong `/permissions` (không có phím tắt; `Shift+Tab` là phím đổi mức thinking của Pi); `/add-dir` thêm thư mục làm việc. `/permissions` là menu duy nhất: đổi mode, model phân loại, xem trạng thái, duyệt lại lệnh bị chặn, xem luật và chạy thử một lệnh. Chi tiết: [docs/auto-mode.md](docs/auto-mode.md).

Mọi model dùng context của catalog Pi (Opus 5.5 1M). Theme Rosé Pine Moon.

## Phiên dài và skill cài riêng

Phiên chính mặc định tự làm và tự kiểm. [Giao việc](docs/subagents.md#giao-việc) khi người dùng hoặc dự án yêu cầu, khi cần khảo sát rộng, kiểm độc lập hoặc có phần việc lớn đáng chạy song song. Với shell job dài, đặt `timeoutSeconds` trong ngân sách còn lại. Khi dừng, đối chiếu các ID trong `/agents` và `/jobs`. Một thông báo muộn có thể đánh thức phiên chính nhưng không cấp thêm ngân sách.

Quy trình và hồ sơ tiến độ thuộc skill của người dùng. Bộ cài hoạt động độc lập với các skill này. Khi nâng cấp, đối chiếu `AGENTS.md` đã tuỳ chỉnh với [bản mặc định](assets/AGENTS.md). Nếu từng dùng file hướng dẫn phân việc riêng, chuyển những tuỳ chỉnh còn cần vào prompt của vai tương ứng và bỏ tham chiếu cũ trong `APPEND_SYSTEM.md`. Installer giữ nguyên các file cá nhân.

## Agent

Pi dùng `Agent` của **@tintinweb/pi-subagents**:

| Role | Model/effort | Phạm vi |
|---|---|---|
| `researcher` | Claude Sonnet 5.5/high | Đọc code trong workspace, tra docs/log/web và lịch sử git, thu thập bằng chứng; chỉ đọc (bash cho lệnh đọc) |
| `worker` | Claude Opus 5.5/high | Triển khai và kiểm thử phần việc đã chốt; sửa lỗi: tái hiện, tìm nguyên nhân, sửa và kiểm hồi quy |
| `reviewer` | Claude Fable 5.1/high | Review độc lập; chỉ đọc, bash để chạy diff, test và script thử |

Parent Claude Opus 5.5/high giữ thiết kế, quyết định quan trọng và nghiệm thu cuối. Reviewer dùng Fable 5.1, khác model với worker.

Bảng trên là cấu hình mặc định. Đổi model và thinking bằng giao diện có sẵn: phiên chính bằng `/model`, researcher/worker/reviewer trong `/agents` → Agent types → chọn vai → Model/Thinking. Muốn một vai dùng GLM thì đăng nhập OpenCode Go rồi đổi tại đây. Cài lại giữ giá trị bạn đã đổi. Xem [docs/models.md](docs/models.md). Model phân loại của auto mode (mặc định Claude Sonnet 5.5/low) không phải một vai: đổi trong `/permissions` → Classifier.

```text
@researcher Tìm luồng xử lý timeout và báo file/dòng.
@researcher Tra changelog của thư viện HTTP về timeout mặc định.
@worker Triển khai phần đã chốt, chạy kiểm thử liên quan.
@worker Tái hiện lỗi và sửa với regression test.
@reviewer Review diff, nêu lỗi có bằng chứng.
```

Agent có context riêng. Mỗi lần chạy hoặc resume, researcher có 20 lượt, worker 50, reviewer 25, cộng 2 lượt kết thúc. Tối đa 3 agent nền và 2 foreground khi giao việc mới. Parent chọn rõ `run_in_background` cho worker, làm phần độc lập trong lúc chờ và kiểm bản ghép sau khi worker dừng ghi. Mỗi worktree chỉ nên có một người ghi. Gõ `@role nội dung` để giao thẳng việc nền. Xem [quyền và vòng đời](docs/subagents.md). Dùng `pi-doctor` để xem permission mode mặc định của người dùng.

## Công cụ và mặc định

- Web: `web_search` dùng native search của Claude khi model hiện tại là Claude (provider `anthropic`, bản vá pi-web-access); không có provider dự phòng: model khác không tìm được, và lỗi của native search được báo lại cho agent. `fetch_content` tải thẳng trang đích và trích nội dung tại chỗ; khi tải thẳng lỗi (ví dụ trang chặn máy bạn) thì dùng `web_fetch` của Claude qua một request phụ bằng Haiku 5.5. pi-config không cấu hình dịch vụ trích xuất bên thứ ba nào (trang dựng bằng JavaScript có thể trả về ít nội dung); `get_search_content` đọc kho kết quả. Phiên mới hiện `web_enable` để model bật web tools. Chi tiết: [docs/claude-setup.md](docs/claude-setup.md).
- MCP: không cài. MCP, codemode và `tool_search` dựng sẵn của Pi được tắt trong `extensions` của settings (`-builtin:mcp`, `-builtin:codemode`, `-builtin:tool-search`); provider llama.cpp dựng sẵn cũng tắt (`-builtin:llama.cpp`). Khi cần một server, bật MCP trong `pi config` (Built-in), thêm server bằng `pi mcp add` (ghi `<agent-dir>/mcp.json`) với `"exposure": "direct"`; mỗi tool là `mcp__<server>__<tool>` và đi qua cổng permission như tool khác.
- Giao diện fullscreen (mặc định từ Pi 1.0): cuộn bằng chuột/trackpad trong Pi (số dòng mỗi nấc theo `fullscreenWheelScrollLines` của Pi, mặc định `auto`), tìm trong transcript bằng **Alt+S** (Ctrl+Shift+F là ô tìm của WezTerm), khi thoát in lại transcript. Muốn giữ scrollback bình thường của terminal thì đặt `"tuiMode": "regular"` trong `settings.json` (cài lại vẫn giữ).
- Pi tự nén hội thoại theo cấu hình `compaction`. Footer hiển thị số token đã dùng và dung lượng context của model. Thời điểm nén còn phụ thuộc `reserveTokens` và các giá trị riêng trong `compaction.modelOverrides`.
- Cache warming ở mức `idle` (mặc định của Pi): khi phiên nghỉ, Pi làm mới prompt cache trước khi hết hạn 5 phút, tối đa 30 phút, để lượt kế tiếp không phải ghi lại cả context; tắt bằng `"cacheWarming": "off"` trong `settings.json` ([docs/claude-setup.md](docs/claude-setup.md#giữ-ấm-prompt-cache)). Background follow-up chỉ chạy theo thao tác/cấu hình đã chọn.
- pi-open-tui quản lý header, footer và editor. Footer đặt [quota Claude còn lại và thời gian tới lần reset](docs/claude-setup.md#quota-trong-footer-và-claude-usage) cạnh model và mức thinking. Dùng `/claude-usage` để xem chi tiết. Palette terminal theo theme của phiên và được phục hồi khi thoát.
- Hai tiện ích cài riêng có thể bổ sung thông tin. `/usage` của `@tmustier/pi-usage-extension` tổng hợp token và chi phí từ lịch sử các phiên. `/context` của `pi-context-view` ước tính phần context mà từng nguồn chiếm trong phiên đang mở. Bộ cài không yêu cầu hai tiện ích này.
- Dán ảnh: `@pi-archimedes/image-paste`, dùng **Ctrl+V** trên macOS/Linux hoặc **Alt+V** trên Windows. Copy ảnh vào clipboard, dán để có marker `[Image #1]`, rồi gửi cùng prompt. Xóa marker để bỏ ảnh; giới hạn 20 MiB/ảnh. Preview chỉ hiện trong UI, ảnh được gửi tới model đúng một lần. Clipboard không có ảnh thì phím này dán đường dẫn file hoặc text. Phím dán ảnh tích hợp của Pi được tắt trong `keybindings.json` để tránh xử lý trùng.
- Ảnh đọc qua clipboard native của pi-tui. Linux cần desktop X11/Wayland; `wl-clipboard`/`xclip` là các reader thay thế. Terminal không hỗ trợ ảnh inline vẫn gửi được ảnh, chỉ thiếu preview. Chỉ nạp image-paste; phần giao diện của bộ Archimedes không được nạp.
- Phím trùng phím mặc định của WezTerm được đổi: bảng hoạt động web **Alt+W** (thay Ctrl+Shift+W), thu gọn todo **Alt+O** (thay Ctrl+Shift+T; đặt trong `~/.config/rpiv-todo/config.json`, file của rpiv-todo nằm ngoài agent dir nên installer không ghi).
- Hàng đợi tin nhắn: `Enter` khi Pi đang chạy để chỉnh hướng, `Alt+Enter` để xếp follow-up, `Alt+Up` để lấy lại tin đang chờ.

`pi-doctor` kiểm dependency và checksum bản vá, in model/thinking đang có hiệu lực của mọi vai (kèm file quyết định giá trị đó và kết quả kiểm catalog của Pi) cùng trạng thái auto mode (model phân loại theo `settings.json`), và báo lỗi khi hai danh sách provider trong `web-search.json` lệch nhau (pi-web-access sẽ không nạp web tools). `pi-test` kiểm workflow và Agent bằng provider giả trong thư mục tạm, không gọi model trả phí.

Auto mode là lớp duyệt bằng model, không thay thế sandbox hệ điều hành: bộ phân loại có thể sai. Luật `permissions.deny` (file bí mật, `sudo`...) áp dụng ở mọi mode như Claude Code: chặn tool file và đường dẫn ghi rõ trong lệnh shell; glob, đọc cả cây (`grep -r`, `tar`) và biến không được quét, tool `grep` của Pi bỏ các dòng thuộc file bị deny khỏi kết quả. Chương trình tùy ý (`node`, `python -c`...) vẫn tự mở được file; xem [deny đường dẫn](docs/auto-mode.md#deny-đường-dẫn-với-lệnh-shell). Project cần được trust trước khi dùng cấu hình của project; settings của project không bật được bypass hay thêm luật allow. Nguồn web là dữ liệu để tham khảo, không phải instruction.

## Dấu cấu hình

Chạy `pi-doctor --fingerprint` khi cần đối chiếu môi trường giữa hai lần chạy. Lệnh chỉ đọc tệp cục bộ và trả một dòng JSON với `schema` bằng 1. Khi dữ liệu bắt buộc thiếu hoặc hỏng, lệnh trả mã khác 0 và không in JSON. Chạy `pi-doctor` riêng để chẩn đoán.

- `revision` là HEAD của repo nguồn lúc cài. Giá trị là `null` nếu cài từ ZIP hoặc không xác định được commit. Thay đổi chưa commit và tuỳ chỉnh sau khi cài không thể hiện ở trường này.
- `roles` ghi model và mức suy luận theo cấu hình sau khi gộp. Mức của classifier áp dụng ở bước hai. `session` lấy từ `PI_PROVIDER`, `PI_MODEL` và `PI_REASONING_LEVEL` trong shell do Pi mở. Ngoài phiên, giá trị thường là `null`. Model phiên có thể khác mặc định hoặc model thực tế của agent con.
- `profile` là SHA-256 của các trường đã chọn về vai, prompt, chế độ quyền mặc định, giới hạn đọc và agent, tuyến tìm kiếm (kể cả `retrievalOnly` trong tệp hoặc qua `PI_WEB_ACCESS_RETRIEVAL_ONLY`), lựa chọn extension và skill nhận diện được. `hash` tính thêm phiên bản Pi, các gói đã biết, mã runtime và thông tin phiên. Nên so sánh trong cùng loại phiên.
- `extensions` ghi phiên bản thực tế của gói đã biết. Gói npm chưa được tải có phiên bản `null`. `untracked` đếm nguồn package chưa nhận diện. `untrackedSkills` đếm các mục `settings.skills` ngoài thư mục được hỗ trợ.

Nếu cài [work](https://github.com/duy-tung/work) bằng `pi install git:github.com/duy-tung/work` hoặc `pi install ~/skills/work`, dấu tính cả nội dung `SKILL.md` của bộ này. Lệnh cũng nhận diện đường dẫn tuyệt đối đến `~/.local/share/pi-work/source/skills` trong `settings.skills`. Bộ cài Pi không tự cài skill.

Kết quả có tên model và phiên bản gói. Lệnh không xuất nội dung prompt, đường dẫn cài đặt hoặc lịch sử, không đọc tệp đăng nhập và không truy cập mạng. Dấu chỉ hỗ trợ đối chiếu, không kiểm toàn vẹn mọi tệp, luật theo dự án, mã extension tuỳ chỉnh hoặc tài liệu tham chiếu của skill.

## Phiên bản

| Thành phần | Phiên bản |
|---|---|
| Pi (`@earendil-works/pi-coding-agent`, `pi-ai`, `pi-agent-core`, `pi-tui`) | 1.10.0 |
| `@tintinweb/pi-subagents` | 0.27.0 |
| `@gotgenes/pi-anthropic-auth` | 3.9.0 |
| `pi-web-access` | 0.49.0 |
| `@juicesharp/rpiv-ask-user-question`, `rpiv-todo` | 2.16.0 |
| `pi-background-tasks` | 2.6.10 |
| `pi-open-tui` | 0.4.10 |
| `@pi-archimedes/image-paste` | 2.16.0 |

Các manifest và lockfile nằm trong [manifests](manifests). pi-background-tasks có peer range chưa gồm Pi 1.10.0 nên được đóng gói lại, chỉ bổ sung đúng phiên bản này vào metadata; source/integrity upstream và SHA256 tarball nằm trong manifest. Đây là cấu hình tương thích được kiểm thử bởi pi-config, không phải tuyên bố hỗ trợ của upstream. Bản vá tương thích có source hash, kết quả hash và điều kiện phiên bản tại [assets/patches.json](assets/patches.json). Quy trình nâng phiên bản (vendor, lockfile, tính lại checksum bản vá): [docs/upgrade.md](docs/upgrade.md).

## Quản lý cấu hình

Mặc định: runtime ở `~/.local/share/pi-platform`, main agent ở `~/.pi/agent`, launcher ở `~/.local/bin`. Windows dùng các thư mục tương ứng trong user profile.

Khi cài lại, giữ đúng `root`, `agent-dir` và `bin-dir` ghi trong `install-state.json`. Bộ cài từ chối liên kết tượng trưng ở tệp này và yêu cầu `auth.json` là tệp thường nếu đã có. Nếu thư mục đích đang chứa dữ liệu khác, chọn đường dẫn riêng.

```sh
node install.mjs --root /duong-dan/platform --agent-dir /duong-dan/agent --bin-dir /duong-dan/bin --no-path
```

Role, subagents và cấu hình công cụ cùng nằm trong agent directory. Một runtime Pi duy nhất ở `runtimes/current`.

Khi chạy lại, bộ cài dựng lại runtime nếu lockfile hoặc kết quả bản vá đổi, hoặc khi thiếu một dependency trực tiếp hay phiên bản của nó khác manifest. Nếu không thể chuyển runtime mới vào vị trí, bộ cài khôi phục thư mục runtime cũ. Bản runtime và nguồn cũ được chuyển vào `<root>/backups` trong lúc cài và xoá khi cài xong (muốn quay lại thì cài lại commit cũ của repo); 3 lần gỡ tài nguyên gần nhất được giữ lại, bản sao file cấu hình trước khi ghi đè giữ 20 bản mới nhất cho mỗi file.

File JSON cấu hình trong agent directory, kể cả `settings.json` mà Pi ghi lại khi đổi model hay thinking, được gộp ba chiều với mặc định của lần cài trước (lưu ở `<root>/state/defaults`):
- Giá trị bạn chưa đổi nhận mặc định mới; giá trị bạn đã đổi được giữ. Nếu mặc định mới cũng đổi chính giá trị đó, installer giữ của bạn và báo xung đột kèm mặc định mới.
- Danh sách của `settings.json` (`permissions.allow/ask/deny`, `enabledModels`, `skills`, `themes`, `prompts`, `extensions`, `packages`) gộp theo từng mục: mục bạn thêm hoặc bỏ và loại trừ extension `-` được giữ, mục mặc định mới được thêm, `pi-auto-mode` luôn nạp sau cùng. Hai danh sách provider của `web-search.json` (`webSearch.allowedProviders`, `searchRouting.providers`) cũng gộp theo từng mục, để provider mặc định mới bỏ rời cả hai danh sách dù bạn đã sửa một trong hai: thứ tự của bạn được giữ, provider mặc định mới thêm nằm cuối (ưu tiên thấp nhất), danh sách bạn chưa sửa nhận nguyên mặc định mới. pi-web-access không nạp khi một danh sách rỗng hoặc `searchRouting.providers` có provider ngoài `webSearch.allowedProviders`; `provider` cố định cũng phải nằm trong danh sách được phép. Nếu gộp như vậy làm file đang nạp được thành không nạp được (vd bạn chỉ định tuyến tới provider vừa bị bỏ), hoặc bản cài chưa lưu mặc định, installer giữ nguyên hai danh sách đang có trong file và báo xung đột. Bộ skill riêng cài bằng `pi install <thư mục>` (vd `~/skills/work`) là mục `packages` của bạn nên cài lại vẫn giữ.
- Bản cài chưa lưu mặc định (trước khi có cơ chế này): file chưa sửa nhận mặc định mới như trước; file đã sửa lần đầu chỉ được thêm khóa và mục còn thiếu, mọi giá trị hiện có được giữ và giá trị khác mặc định mới được báo.
- File role `agents/*.md` cũng được gộp: mỗi khóa frontmatter (`model`, `thinking`, `tools`...) là một giá trị, phần prompt là một giá trị. Sửa một dòng không làm file đứng yên; prompt mới vẫn vào được.
- Installer in phần đã gộp và từng xung đột, backup file trước khi ghi lại; lần chạy không có gì mới thì không ghi gì.

Model và thinking của từng vai nằm thẳng trong các file trên (`settings.json`, `agents/*.md`) và được gộp như mọi giá trị khác. `model-roles.json` của bản trước được chuyển vào backups ở lần cài đầu sau khi nâng cấp, giữ model đang chạy ([docs/models.md](docs/models.md#chuyển-từ-model-rolesjson)).

Bản mới bỏ `pi-advisor-flow` khỏi runtime. Trước khi gỡ đường dẫn cũ, installer lưu bản sao `settings.json`. Cấu hình riêng của bạn được giữ theo [quy tắc chuyển đổi Advisor](docs/models.md#chuyển-từ-advisor).

Bản trước còn cài Firecrawl CLI và skill của nó. Lần cài đầu sau khi nâng cấp gỡ runtime và nguồn skill đó (vào backups rồi xoá khi cài xong, như runtime cũ), bỏ lệnh `firecrawl`, skill, luật deny, provider và key mặc định của nó khỏi cấu hình. Phần bạn đã sửa (vd `AGENTS.md` của agent directory, key bạn tự đặt) được giữ nguyên; installer liệt kê từng chỗ còn nhắc tới Firecrawl để bạn tự xoá. Thư mục credential của Firecrawl CLI không thuộc pi-config nên không bị đụng tới.

File khác đã tùy chỉnh (`AGENTS.md`) được giữ và báo đường dẫn. Tài nguyên do installer quản lý, không còn được yêu cầu và chưa chỉnh sửa, được lưu vào backup; tài nguyên còn được cấu hình tham chiếu được giữ. Auth và file riêng của người dùng không thuộc danh sách tài nguyên được dọn.

`npm ci` của installer được tối đa 30 phút (lệnh khác 10 phút). Mạng tới registry npm chậm thì tăng bằng `PI_CONFIG_NPM_TIMEOUT_MINUTES`, ví dụ `PI_CONFIG_NPM_TIMEOUT_MINUTES=60 node install.mjs` (PowerShell: `$env:PI_CONFIG_NPM_TIMEOUT_MINUTES=60`); chạy lại cũng nhanh hơn vì gói đã tải nằm trong cache của npm.

Dừng các phiên Pi trước khi cập nhật. Dùng revision đã qua CI thay vì chạy `pi update` hoặc `npm update` trên runtime ghim. `.install.lock` còn sót từ lần cài bị ngắt được installer tự gỡ khi tiến trình ghi trong đó đã dừng; tiến trình còn chạy thì báo PID.

## Phát triển và kiểm thử

```sh
npm run check
npm test
npm run smoke
```

CI chạy trên Ubuntu và macOS (Windows không còn trong CI, xem [docs/platforms.md](docs/platforms.md)): kiểm repo, cấu hình, request payload, cài sạch, các lệnh slash và Agent trong cùng phiên bằng provider giả, cài lại gộp mặc định mới mà vẫn giữ tùy chỉnh, và bootstrap với đường dẫn có khoảng trắng. Bản vá file `.ts` không được thêm lỗi kiểu: smoke biên dịch source đã vá và bản gốc (dựng lại bằng cách đảo bản vá, kiểm `originalSha256`) bằng TypeScript ghim riêng (`manifests/typecheck`, chỉ cài khi kiểm thử, không nằm trong runtime) trên type của Pi đã cài. Test không dùng credential thật hoặc gọi model trả phí. Đây là kiểm chứng runtime và bộ cài; chất lượng model và quyền truy cập tài khoản được đánh giá riêng.

Nguồn và giấy phép: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Mã riêng của dự án dùng [MIT](LICENSE).
