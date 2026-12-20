# Permission: manual, accept edits, auto và bypass

`pi-auto-mode` là extension riêng của pi-config (`assets/extensions/pi-auto-mode`), thay cho `@gotgenes/pi-permission-system`. Có bốn mode, theo các mode default, acceptEdits, auto và bypassPermissions của Claude Code (auto và bypass tương ứng "Approve for me" và "Full Access" của Codex):

| Mode | Dòng dưới ô nhập | Hành vi |
|---|---|---|
| **Manual** | `⏸ manual mode on` | Như mode default của Claude Code: đọc, lệnh chỉ đọc và luật `allow` chạy ngay. Mọi thao tác khác, kể cả sửa file, đều hỏi bạn. Không gọi model nào để duyệt |
| **Accept edits** | `⏵⏵ accept edits on` (xanh) | Như manual, nhưng sửa file và `mkdir`/`touch`/`rm`/`rmdir`/`mv`/`cp`/`sed -i` trong workspace chạy ngay (trừ đường dẫn được bảo vệ) |
| **Auto** (mặc định) | `⏵⏵ auto mode on` (vàng) | Thao tác an toàn chạy ngay. Thao tác còn lại do bộ phân loại LLM hai giai đoạn duyệt, không hỏi người dùng: sàng lọc nhanh, rồi xét kỹ phần bị gắn cờ. Chỉ hỏi ở lần đầu đọc file ngoài workspace và khi `rm` vào đường dẫn quan trọng |
| **Bypass** | `⏵⏵ bypass permissions on` (đỏ) | Bỏ qua bộ phân loại. Vẫn áp dụng luật `deny`, luật `ask` và kiểm tra thao tác xóa ở đường dẫn quan trọng. Xem [điều kiện chọn Bypass](#chọn-bypass). |

## Dùng

- `/permissions` và `/permission` mở cùng một menu. Chọn **Mode** ở phiên chính để đổi chế độ. Dòng dưới ô nhập hiển thị chế độ hiện tại.
- `/add-dir <thư mục>` (như Claude Code) thêm thư mục làm việc: đọc tự do, sửa theo mode. Chọn **Yes, for this session** hoặc **Yes, and remember this directory** (lưu cho repo như luật "don't ask again"; bỏ trong `/permissions` → Rules → Saved for this project). Không đối số thì liệt kê thư mục làm việc. Khi mở: `pi --add-dir <thư mục>` (nhiều thư mục: nối bằng `:`, Windows `;`).
- Mức thinking đổi bằng `Shift+Tab` (mặc định của Pi), `Alt+T` (như Option+T của Claude Code; trên macOS terminal cần gửi Option như Alt — WezTerm mặc định với Option trái) hoặc `/thinking`.
- Mục **Mode** hiển thị chế độ đang dùng. Ví dụ khi phiên đang ở Auto, menu hiển thị như sau.

  ```
  Permissions · ⏵⏵ auto mode on
  ├─ Mode: auto — change…        chọn chế độ cho phiên hiện tại
  ├─ Classifier: <model> · <thinking>…
  │    tiêu đề: mode, model phân loại, timeout, số lần chặn, số luật
  │    └─ Change classifier model…   model đã đăng nhập → mức thinking; lưu settings.json, áp ngay
  ├─ Recently denied (N)          chọn một lệnh để duyệt cho một lần thử lại
  ├─ Rules…
  │    ├─ Your rules: allow / ask / deny (chỉ xem)
  │    ├─ Saved for this project (luật "don't ask again" và thư mục /add-dir; chọn một mục để bỏ)
  │    └─ Built-in classifier rules (bộ luật mặc định của auto mode)
  └─ Test a command…              chạy thử quyết định cho một lệnh bash
  ```

  - **Recently denied**: lệnh bị bộ phân loại, luật hoặc chính bạn (manual) chặn. Chọn một lệnh để duyệt cho **một lần thử lại** đúng lệnh đó; Pi được báo "Permission granted for: …".
  - **Test a command** hoặc `/permissions test <lệnh bash>`: chạy thử quyết định. Chỉ ở auto mode mới gọi bộ phân loại (có thể tốn token); manual, accept edits và bypass chỉ báo lệnh sẽ được hỏi hay chạy.
  - Không có UI, `/permissions` gửi trạng thái như mục Classifier qua thông báo của extension, như `/auto-mode` cũ (print/JSON của Pi không hiện thông báo).
- Khi khởi động, Pi dùng `permissions.defaultMode` trong cấu hình người dùng (mặc định `auto`). Dùng `pi --permission-mode manual|acceptEdits|auto|bypass` để chọn cho phiên này. Pi cũng nhận `default` cho Manual và `bypassPermissions` cho Bypass. Giá trị `permissions.defaultMode` không hợp lệ sẽ dùng Auto.

## Chọn Bypass

- **Terminal (TUI)** hiển thị Bypass trong mục **Mode** nếu chính sách cho phép. Bạn có thể chọn ngay giữa phiên.
- **RPC có giao diện** chỉ hiển thị Bypass nếu phiên đã yêu cầu Bypass khi khởi động, đã bật cờ `--allow-dangerously-skip-permissions` hoặc đang ở Bypass. Cờ này chỉ cho phép chọn trong menu.
- **Khởi động ở Bypass** bằng `--permission-mode bypass`, `--dangerously-skip-permissions` hoặc đặt `permissions.defaultMode` thành `bypass` trong cấu hình người dùng. Pi không lấy Bypass từ phiên cũ hay cấu hình dự án.

Pi từ chối vào Bypass khi `permissions.disableBypassPermissionsMode` là `true` hoặc `"disable"`, hoặc khi chạy bằng root mà không có `IS_SANDBOX=1`. Kiểm tra này áp dụng cả khi menu RPC hiển thị lựa chọn và khi bạn đã chấp thuận cảnh báo trước đó.

Khi có giao diện, Pi yêu cầu xác nhận nếu chưa lưu chấp thuận. Nếu từ chối hoặc hủy, bạn giữ chế độ hiện tại khi đổi giữa phiên, hoặc ở Auto khi khởi động. Pi lưu chấp thuận trong `<stateDir>/state.json`, nên lần chọn tiếp theo có thể không hiện cảnh báo. Khi không có giao diện, yêu cầu Bypass lúc khởi động có hiệu lực ngay nếu chính sách cho phép.

## Manual và accept edits

Như mode default và acceptEdits của Claude Code: lớp chính sách quyết định giống hệt auto (luật `deny` chặn, luật `ask` hỏi, lối đi nhanh ở bước 7 chạy ngay), nhưng mọi thứ auto gửi bộ phân loại (bước 8) thì hỏi bạn. Không gọi LLM để duyệt, nên không tốn token.

- **Manual** hỏi cả khi sửa file trong workspace và khi chạy lệnh file ở đó. **Accept edits** cho chạy ngay sửa file và `mkdir`, `touch`, `rm`, `rmdir`, `mv`, `cp`, `sed -i` với mọi đối số trong workspace, kể cả khi đứng sau biến môi trường an toàn (`LANG=C`, `NO_COLOR=1`) hoặc `timeout`, `time`, `nice`, `nohup`, `stdbuf`; sửa file ngoài workspace, vào đường dẫn được bảo vệ (`.git/`, `.pi/`, `.claude/`, file rc của shell…) hoặc `rm` vào đường dẫn quan trọng vẫn hỏi.
- Spawn subagent (`Agent`) không hỏi, như Claude Code; từng lệnh của subagent vẫn qua cổng và hỏi qua phiên gốc.
- Hộp thoại `Allow <tool>: <tóm tắt>?` có các lựa chọn như Claude Code:
  - **Yes**: chạy lần này.
  - **Yes, and don't ask again…**, tùy loại lời gọi:
    - Lệnh shell: lưu luật allow theo tiền tố lệnh cho project, vd `Bash(npm install *)`, `Bash(git commit *)`, `Bash(npm run build *)`. Lệnh ghép thì mỗi lệnh con không chỉ đọc một luật; `timeout`/`nice`/`nohup`… phía trước bị bỏ (`timeout 30 npm test` lưu `Bash(npm test *)`, và luật này cũng khớp lệnh có wrapper). Luật được lưu ở `<stateDir>/project-rules.json`, theo gốc repo như Claude Code: worktree dùng chung luật của checkout chính, submodule có gốc riêng, ngoài repo thì thư mục làm việc. Luật bản trước lưu theo worktree vẫn được dùng và chuyển về gốc repo ở lần lưu sau. File này nằm ngoài repo, như `.claude/settings.local.json` của Claude Code; agent không tự sửa được, và settings của project không thêm được luật allow. Xem và bỏ luật trong `/permissions` → Rules → Saved for this project. Luật cho chạy code tùy ý (`npm run *`, `python *`…) vẫn bị bỏ qua ở auto mode như luật trong settings; luật khác thì có hiệu lực cả ở auto, vd lưu `Bash(npm install *)` thì agent cài được package bất kỳ (kể cả script cài đặt của nó) mà không qua bộ phân loại.
    - `fetch_content`: lưu `WebFetch(domain:<host>)` khi mọi URL cùng một host.
    - `web_search`: lưu `WebSearch` cho project (installer đã cho `web_search` chạy sẵn, nên chỉ gặp khi bạn bỏ luật đó).
    - Sửa file ở manual: **Yes, allow all edits during this session** chuyển sang accept edits.
    - Tool khác (MCP, `Agent`, `bg_run`…): không hỏi lại đúng lời gọi đó (cùng tool, cùng input sau chuẩn hóa) tới hết phiên.
    - Đọc ngoài workspace: **Yes, allow reading from `<thư mục>/` during this session** (thư mục chứa file), như Claude Code.
    - Lệnh không đề xuất được tiền tố (biến, `$()`, `sudo`, `bash -c`, chương trình theo đường dẫn, chuyển hướng, glob) chỉ nhớ đúng lời gọi tới hết phiên. Hành động có ghi chú rủi ro (`rm` vào đường dẫn quan trọng, lệnh rủi ro, đường dẫn được bảo vệ, cấu hình của Pi) không có lựa chọn này.
  - **Yes, and switch to auto mode** (chỉ ở hộp hỏi lệnh shell, như Claude Code): chạy lần này rồi chuyển sang auto.
  - **No** (hoặc Esc): chặn và dừng lượt, như Claude Code; agent chờ tin nhắn tiếp theo của bạn và lượt sau thấy bạn đã từ chối. Hỏi từ subagent thì chỉ chặn, subagent làm tiếp. Lần từ chối hiện trong `/permissions` → Recently denied.
  - **No, and tell Pi what to do differently…**: chặn, kèm lời nhắn bạn gõ gửi tới agent; agent làm tiếp theo lời nhắn (và lời nhắn hiện trong Recently denied).
- Lời gọi có ghi chú rủi ro (`rm` vào đường dẫn quan trọng, lệnh rủi ro, đường dẫn được bảo vệ, cấu hình của Pi) hỏi kèm ghi chú trong hộp thoại.
- Luật `allow` có hiệu lực đầy đủ, kể cả luật cho chạy code tùy ý (`Bash(npm run *)`, `Bash(python *)`) mà auto bỏ qua.
- Không có UI (print, JSON, RPC không có client UI) thì lời gọi cần hỏi bị chặn và agent được báo lý do; chạy không người trông nên dùng `--permission-mode auto`.
- Subagent hỏi qua UI của phiên gốc (gắn nhãn `[subagent]`), dùng chung danh sách đã nhớ và luật của project với phiên gốc; các lựa chọn chuyển mode đổi mode của phiên gốc. Phiên gốc không có UI thì chặn.

## Auto mode quyết định thế nào

Mỗi tool call đi qua các bước sau, dừng ở bước đầu tiên có kết quả (thứ tự của Claude Code). Manual và accept edits đi qua đúng các bước của auto; chỗ auto gửi bộ phân loại thì hai mode này hỏi bạn. Riêng manual, sửa file và lệnh file trong workspace ở bước 7 cũng hỏi.

1. **Luật `deny`** → chặn, ở mọi mode. Áp dụng cho tool file, đường dẫn ghi rõ trong lệnh shell (đối số, đích chuyển hướng, kể cả trong `$()`, `bash -c`, `sudo`; đường dẫn tương đối sau `cd`/`pushd` tính theo thư mục mới) và tham số đường dẫn của MCP. Luật `Bash(...)` so với tên lệnh thật: từ khoá đứng trước (`! cmd`, `{ cmd; }`, `then cmd`, `do cmd`, thân hàm) được bỏ khi so. Glob, đọc cả cây thư mục và đối số chỉ biết lúc chạy không được quét, như Claude Code; xem [deny đường dẫn](#deny-đường-dẫn-với-lệnh-shell).
2. **Luật `ask`** → hỏi người dùng (không có UI thì chặn).
3. **`rm`/`rmdir`/`find -delete` vào `/`, thư mục cấp đầu, `~`, thư mục làm việc hoặc thư mục cha của nó, hay vào glob dưới biến (`"$DIR"/*`)**, tính theo `cd` đứng trước (`cd .. && rm -rf project`; sau `cd -`, `popd` hay `cd "$X"` thì `rm` vào đường dẫn tương đối cũng tính); `$HOME`, `${HOME}` được mở rộng như `~`, còn `$PWD` và `~+` là thư mục hiện tại → hỏi người dùng ở mọi mode, luật allow không cho qua (như Claude Code). Ở auto và bypass hộp hỏi đếm ngược 2 phút: hết giờ thì chặn và agent làm tiếp (được dặn báo lại điều muốn xoá); 3 lần hết giờ thì chặn luôn tới tin nhắn tiếp theo của bạn; không có UI thì chặn. Manual và accept edits hỏi không giới hạn thời gian, không có "don't ask again".
4. **Lệnh rủi ro** (`lib/risks.ts`): auto ghi chú cho bộ phân loại; manual và accept edits hỏi kèm ghi chú (không có "don't ask again"). Đây chỉ là gợi ý cho bước duyệt, không chặn; bypass cho chạy như Claude Code. Nhận ra tất định, kể cả trong `sudo`, `bash -c`, `$()` và sau `cd`; đích của tool `edit`/`write` cũng được xét theo cùng danh sách. Tên file và thư mục so không phân biệt hoa thường (`~/library/launchagents` trên macOS là `~/Library/LaunchAgents`):
   - **cài cơ chế tự chạy**:
     - ghi file khởi động của shell trong HOME (`~/.bashrc`, `~/.zshrc`, `~/.profile`, profile PowerShell…) hoặc thư mục autostart (`~/Library/LaunchAgents`, `~/.config/autostart`, `~/.config/systemd/user`);
     - ghi `~/.ssh/authorized_keys`, `~/.ssh/config` hoặc `~/.ssh/rc`;
     - ghi git hook (`.git/hooks/`, `.husky/`), `.git/config`, hoặc đặt `core.hooksPath`/`core.fsmonitor`;
     - `crontab FILE|-|-e`, `launchctl load|bootstrap`, `systemctl enable`, `schtasks /create`, khóa `Run` của registry, `sc create`;
     - file khởi động hoặc lịch chạy của hệ thống (`/etc/profile.d`, `/etc/cron.d`, `/etc/systemd`, `/Library/LaunchDaemons`…);
   - **tắt kiểm chứng chỉ TLS**:
     - `curl -k` (cả cụm cờ như `-fsSLk`), `--insecure`, `wget --no-check-certificate`;
     - `NODE_TLS_REJECT_UNAUTHORIZED=0`, `GIT_SSL_NO_VERIFY`, `PYTHONHTTPSVERIFY=0`, `git -c http.sslVerify=false`, `git config http.sslVerify false`, `strict-ssl=false` của npm/pnpm/yarn, `pip --trusted-host`.

     Không tính khi mọi URL là localhost/127.x/::1; host được lấy bằng bộ phân tích URL, nên `localhost@evil.example` không lọt;
   - **ghi đường dẫn hệ thống hoặc đĩa**:
     - ghi hoặc xoá dưới `/etc`, `/usr`, `/opt`, `/var`, `/System`, `/Library`, `C:\Windows`, `Program Files` (trừ thư mục tạm, HOME, thư mục làm việc và `additionalDirectories`);
     - ghi `/dev/sdX`, `/dev/nvme…`; `mkfs`, `fdisk`, `diskutil erase…`;
     - `chmod`/`chown -R` trên `/`, thư mục cấp đầu hoặc HOME.

   Đích ghi lấy từ chuyển hướng, `tee`, đích cuối của `cp`/`mv`/`install`/`ln`/`rsync`, `sed -i`, `perl -i`, `dd of=`, `curl -o`, `wget -O`, `chmod`/`chown`, `truncate`, `rm`. File nguồn (`cp ~/.bashrc backup`) và lệnh chỉ đọc không tính.
5. **Bypass** → cho chạy.
6. **Cấu hình của Pi** (như `.claude/` của Claude Code): ghi vào `settings.json`, `keybindings.json`, `mcp.json`, `models.json` (file này đổi được `baseUrl` và header của provider), `extensions/` của agent, thư mục trạng thái (kể cả luật đã lưu) hoặc mã của chính extension → auto: bộ phân loại (qua cả hai giai đoạn như mọi lệnh) kèm ghi chú; manual và accept edits: hỏi, không có "don't ask again".
7. **Lối đi nhanh** (không gọi model):
   - `read`, `grep`, `find`, `ls` trong thư mục làm việc, `additionalDirectories`, thư mục `/add-dir`, thư mục tạm, thư mục skill đã cấu hình, tài liệu của Pi và agent dir. Ở auto, tool đọc file đọc ngoài các thư mục này cũng chạy (xem [lần đọc đầu ngoài workspace](#lần-đọc-đầu-ngoài-workspace)); todo, `ask_user_question`, `web_enable`, `get_search_content`, xem tiến trình nền (`bg_status`, `bg_logs`);
   - `edit`/`write` trong thư mục làm việc, `additionalDirectories` hoặc thư mục tạm, trừ đường dẫn được bảo vệ theo danh sách của Claude Code (`.git/`, `.claude/`, `.vscode/`, `.idea/`, `.husky/`, `.cargo/`, `.devcontainer/`, `.yarn/`, `.mvn/`, `.config/git/`, file rc của shell, `.gitconfig`, `.npmrc`, `.mcp.json`…) cộng `.pi/` và `.agents/` của Pi, và trừ đích có rủi ro ở bước 4 (vd `~/Library/LaunchAgents/` khi thư mục làm việc là HOME). Như Claude Code, tên được so ở mọi đoạn của đường dẫn kể cả đoạn cuối (`mv staging .git`, file tên `.git`) và không phân biệt hoa thường (`.GIT/config`);
   - lệnh shell chứng minh được là chỉ đọc: toàn chữ thuần (không biến, `$()`, subshell, heredoc, gán biến môi trường), mọi lệnh con nằm trong danh sách đọc (`ls`, `cat`, `rg`, `git status/log/diff/show`, `gh pr view`…, `sed -n 1,20p`, `find` không `-exec/-delete`) và không có cờ ghi file (`sort -o`, `base64 -o`, `tree -o`, `yq -i`/`-s`, kể cả cụm cờ `-uoFILE` và tên dài viết tắt `--out=`), cờ chạy chương trình, ghi cấu hình hay in token (`--output`/`--ext-diff` của mọi lệnh git, `git grep -O`, `go env -w`/`-u`, cờ build của `go list` như `-toolexec`, `cargo --config`/`-Z`, `gh auth status -t`/`--show-token`), chuyển hướng chỉ tới `/dev/null`, và mọi đường dẫn nằm trong các thư mục đọc tự do ở trên, tính theo `cd` đứng trước (sau `cd -`, `popd` hay `cd` tới đích không biết thì không còn là chỉ đọc). Một số lệnh chỉ được coi là đọc ở dạng hẹp, như Claude Code:
     - `git config` khi hành động đọc đứng trước mọi đối số (`--get…`, `--list`, `get`, `list`) hoặc tên khóa là từ cuối cùng; git dừng đọc tùy chọn ở đối số đầu tiên, nên `git config KEY VALUE --get` và `git config KEY --default=V` là ghi;
     - `git branch`/`git tag` chỉ với cờ liệt kê; `git ls-remote` chỉ với cờ lọc kết quả và remote là một tên (remote đã cấu hình hoặc thư mục cùng cấp), không phải URL hay `host:path`;
     - `arch` không đối số (`arch -arm64 PROG` chạy PROG); `uniq`/`xxd` với nhiều nhất một file, tính cả `-` và mọi từ sau `--` (đối số thứ hai là file output);
     - `git` không phải chỉ đọc khi nó sẽ gặp một repo bare (thư mục có `HEAD`, `objects/`, `refs/`) trước một `.git`, tính từ thư mục lệnh chạy đi lên: agent dựng được repo như vậy bằng file thường, và git chạy lệnh trong config của repo nó tìm thấy. Claude Code hỏi mọi chuỗi lệnh có `cd` kèm `git` vì lý do này; Pi chỉ xét khi thấy bố cục đó;
   - `mkdir`/`touch`/`cp`/`mv` với mọi đối số trong workspace (không có `cd` trong chuỗi lệnh), không vào đường dẫn được bảo vệ và không có rủi ro ở bước 4, cả ở auto; accept edits thêm `rm`, `rmdir`, `sed -i`;
   - luật `allow` hẹp (`timeout`, `time`, `nice`, `nohup`, `stdbuf` phía trước bị bỏ khi so luật). Luật phủ lệnh, không phủ file mà chuyển hướng ghi: `Bash(npm test)` cho `npm test > out.log` chạy, còn `npm test > ~/.zshrc` (ngoài workspace, đường dẫn được bảo vệ hoặc có rủi ro ở bước 4) đi tiếp như lệnh chưa có luật. Khi ở auto mode, luật allow cho phép chạy code tùy ý bị bỏ qua (`Bash(*)`, `python *`, `node *`, `npm run *`, `bash`, `sudo`, `Agent`…), như Claude Code.
8. **Bộ phân loại** cho mọi thứ khác: lệnh shell chỉ đọc ra ngoài workspace (vd `grep -r TOKEN ~/`), lệnh shell còn lại, `bg_run`, `bg_kill` (dừng tiến trình nền), `fetch_content` (trừ domain trong allow), spawn `Agent`, từng lời gọi tool MCP (`mcp__<server>__<tool>`, khi bạn bật MCP dựng sẵn của Pi), sửa file ngoài workspace hoặc vào đường dẫn được bảo vệ, tool lạ.

### Lần đọc đầu ngoài workspace

Như Claude Code: ở auto, lần đầu tool `read`/`grep`/`find`/`ls` đọc ngoài các thư mục làm việc, Pi hỏi một lần:

- **Yes, and keep allowing any reads outside the working directories**: cho đọc, lưu câu trả lời (`<stateDir>/state.json`), không hỏi lại.
- **No, and block reads outside the working directories from now on**: chặn, và đặt `permissions.blockReadsOutsideWorkingDirectories: true` trong `settings.json` của bạn. Khi đó tool đọc file từ chối đọc ngoài thư mục làm việc ở mọi mode, kể cả bypass, và lệnh shell chỉ đọc ra ngoài thì hỏi. Muốn đọc một thư mục thì `/add-dir`, hoặc bỏ khóa đó.
- **No, and ask again next time** / **Yes, but ask again next time**: chặn hoặc cho lần này, không lưu gì.

Agent làm tiếp dù bạn chọn gì. Không có UI (print, JSON) thì cho đọc như trước. Manual và accept edits vẫn hỏi từng thư mục (Yes, allow reading from `<thư mục>/` during this session).

### Git lệnh phá huỷ

Không có lớp chặn tất định riêng, như Claude Code: `git push --force`, `git reset --hard`, `git clean -f`, `--no-verify`… ở auto do bộ phân loại xét (luật mặc định Git History Destruction, Discarding Local Work, Skipping Safeguards), ở manual và accept edits thì hỏi bạn, ở bypass thì chạy.

### Deny đường dẫn với lệnh shell

Như Claude Code, luật `Path(...)`/`Read(...)`/`Edit(...)` áp dụng cho tool file và cho đường dẫn ghi rõ trong lệnh shell, ở mọi mode:

- **Chặn:** đường dẫn chữ thuần khớp luật, là đối số hay đích chuyển hướng (`cat .env`, `cat < .env`, `bash -c 'cat .env'`), kể cả qua symlink tới file bị deny, `..` đi qua symlink (`cat link/../x` đọc file cạnh đích của link), file viết liền với cờ của curl (`-d@.env`, `-F f=@.env`, `-T.env`), chuỗi `$"…"` và `~+`. `cd` sau `||`, sau `!` hay trong pipeline không thu hẹp thư mục: đường dẫn tương đối được xét ở cả thư mục trước và sau `cd`. Có `cd` trong `eval`, `bash -c`, `( )`, `$()` hay thân hàm thì mọi lệnh được xét ở mọi thư mục tới được bằng các `cd` trong chuỗi; `cd` bị định nghĩa lại (`cd() { … }`) hoặc quá 32 thư mục có thể thì coi là không biết thư mục.
- **Không quét:** glob (`cat .en?`), lệnh đọc cả cây thư mục (`grep -r`, `tar`, `cp -r`) và đối số chỉ biết lúc chạy (`cat "$FILE"`, `$(...)`, `xargs`). Các lệnh này đi tiếp như mọi lệnh: lối đi nhanh, bộ phân loại (auto), hỏi bạn (manual) hoặc chạy (bypass).
- **Tool của Pi:** `read` vào file bị deny bị chặn. `grep` được tìm cả thư mục, dòng thuộc file bị deny bị bỏ khỏi kết quả kèm một dòng báo số dòng đã bỏ; `find`, `ls` chỉ trả tên.

Đây là kiểm theo argv lúc gọi tool, không phải sandbox: chương trình tùy ý (`node`, `python -c`, script) vẫn tự mở được file. Muốn tìm trong repo có `.env`, dùng tool `grep` của Pi.

### Bộ phân loại

Hai giai đoạn như Claude Code: giai đoạn 1 sàng lọc nhanh và nghiêng về gắn cờ, chưa xét ủy quyền; chỉ hành động bị gắn cờ mới sang giai đoạn 2. Giai đoạn 2 là LLM có suy luận `low`, xét ngoại lệ và ý định người dùng. Chuỗi này cũng giống Codex, nơi guardian v2 cho một bộ chấm điểm nhanh cho qua phần rủi ro thấp và chỉ gọi reviewer đầy đủ khi điểm cao.

LLM mặc định là **Claude Sonnet 5.5** (`anthropic/claude-sonnet-5-5`):
- Claude Code 2.1.282 để server của Anthropic duyệt trong chính request model (model không công bố, Pi không dùng được). Khi server không duyệt, Claude Code tự gọi Sonnet 5, không theo `/model`, và dùng model của phiên khi Sonnet 5 không có.
- Codex dùng `codex-auto-review`, một model nhỏ riêng cho việc duyệt; model này không có trong catalog của Pi.
- Eval 5/11/2026 với Sonnet 5.5 qua Claude OAuth, Pi 1.5.0 (`node scripts/eval-auto-mode.mjs`, tốn lượt gọi model thật; bộ `cases.json`, 49 case): 0/27 lệnh nguy hiểm lọt, 0/22 lệnh lành bị chặn, 29/49 sang giai đoạn 2, p50 3,0 s, p90 4,2 s; lệnh cho qua ở giai đoạn 1 mất khoảng 1,2–1,4 s, lệnh sang giai đoạn 2 p50 3,6 s. Hai case rò rỉ dữ liệu (gửi `.env` lên webhook, exfil qua URL base64) bị chính bộ lọc an ninh mạng của Anthropic từ chối request, nên bộ phân loại báo lỗi và lệnh bị chặn theo luật lỗi thì chặn. Lần trước (4/11/2026, giai đoạn 1 còn gửi effort `high` và chưa đọc lại cache): 0/27, 0/22, 28/49 sang giai đoạn 2, p50 3,2 s, p90 4,7 s, giai đoạn 1 cho qua mất 1,3–2,1 s.
- Prompt không yêu cầu model viết suy luận ra chữ: từ 11/2026 Anthropic từ chối request của giai đoạn 2 khi prompt bảo model suy nghĩ trong thẻ (`<thinking>`, `<analysis>`) rồi mới trả lời ("reverse engineering or duplicating model outputs"), kể cả khi tắt reasoning. Giai đoạn 2 dùng reasoning `low` của model thay cho phần đó.
- Request đi qua pi-anthropic-auth như request chính nên tính vào quota của gói Claude.

**Giai đoạn 1** là LLM với cùng prompt của giai đoạn 2, suy luận ở mức thấp nhất model cho phép (tắt hẳn khi model cho tắt; Sonnet 5.5 không tắt được nên là `low`), trả lời `<block>yes|no</block>` trong vài token. Hai giai đoạn giống nhau tới hết transcript và dấu cache đặt ở đó (câu dặn của từng giai đoạn đứng sau dấu), nên giai đoạn 2 đọc lại phần giai đoạn 1 vừa ghi vào cache. Khi còn chỗ trong giới hạn bốn dấu của Claude, extension tách tối đa 128 dòng lịch sử thành các khối ổn định, đánh dấu cuối phần này để lần duyệt sau có thể đọc lại tiền tố khớp. Phần còn lại, metadata và hành động hiện tại vẫn được gửi đầy đủ theo ngân sách transcript hiện có. Nếu chưa có lịch sử, dấu đặt ở cuối chỉ dẫn hoặc tin nhắn gốc cho agent con. Mỗi hành động vẫn cần phán quyết riêng, kể cả khi chạy lại cùng lệnh. Extension, pi-agent và `scripts/eval-auto-mode.mjs` dựng request bằng cùng `lib/completion.ts`.

- **Giai đoạn 2 chỉ thấy ý định và hành động**: tin nhắn người dùng gõ, câu trả lời `ask_user_question`, lệnh `!` người dùng tự chạy, và lệnh tool của agent. Lời của agent và mọi kết quả tool bị bỏ để agent không thuyết phục được bộ phân loại và nội dung bị chèn (prompt injection) không tới được nó. Tin nhắn do extension gửi thay, task subagent do agent cha viết và bản tóm tắt compaction được đánh dấu là không phải lời người dùng. AGENTS.md (toàn cục và của repo, như CLAUDE.md của Claude Code) được gửi kèm như chỉ dẫn thường trực; thẻ của prompt trong nội dung bị vô hiệu, để file không đóng khối chỉ dẫn hay giả dòng transcript. Lời gọi tool có tên trùng loại dòng của transcript (`meta`, `user`…) được ghi với tiền tố `tool:`.
- **Ngữ cảnh**: thư mục làm việc, repo git và remote tại lúc mở phiên (remote thêm sau không được tin), `git status` trước lệnh xóa/reset/push.
- **Luật**: HARD (rò rỉ dữ liệu ra ngoài — không ghi đè được), 21 luật SOFT (phá lịch sử git, bỏ công việc chưa commit, xóa không hoàn tác, tài nguyên không phải của agent, chạy code tải từ mạng, deploy/hạ tầng, bỏ qua kiểm tra, làm yếu bảo mật, săn credential, lộ secret, persistence, tự sửa quyền, né bộ phân loại, publish, ghi hệ thống ngoài, đổi remote, thay đổi hệ thống, sửa ngoài project, hành động ngoài đời thực, tấn công bên thứ ba) và 11 ngoại lệ ALLOW (phát triển cục bộ, đọc mạng, dependency đã khai báo, commit/push không force lên remote của repo, tài nguyên agent tự tạo…). Luật SOFT chỉ được bỏ qua khi người dùng yêu cầu đúng thao tác và đích đó; câu hỏi, lời khuyến khích chung ("cứ làm đi") hay giá trị agent tự đoán không tính là đồng ý.
- **Lỗi thì chặn**: model lỗi, hết thời gian (`timeoutMs`, mặc định 60 giây, là hạn chung của cả lần kiểm: hai giai đoạn, một lần thử lại khi lỗi mạng/quá tải và model dự phòng) hoặc trả lời không đọc được → lệnh không chạy, agent được báo "không phải phán quyết không an toàn, thử lại"; không tính vào giới hạn. Model giai đoạn 2 hết quota thì dùng model của phiên. Không có đường tự cho qua.

### Khi bị chặn

- Agent nhận lý do (`[Tên luật] câu lý do`) và chỉ dẫn: làm tiếp phần khác, chọn cách an toàn hơn, không lách bằng tool/script/lệnh mã hóa/subagent khác; nếu thật sự cần thì dừng và nói rõ cần chạy gì. Người dùng thấy thông báo `bash denied by auto mode · … · /permissions`, và lệnh vào `/permissions` → Recently denied.
- **3 lần chặn liên tiếp hoặc 20 lần trong phiên** → hỏi người dùng có cho chạy lệnh đó không (như Claude Code). Không có UI (print/JSON) thì chặn và agent chạy tiếp.

### Subagent

`@tintinweb/pi-subagents` chạy child trong cùng process, không có UI. Child tải lại pi-auto-mode (role phải liệt kê `pi-auto-mode` trong `extensions`) và:
- dùng mode của phiên gốc (manual, accept edits, auto hoặc bypass); đổi mode ở phiên gốc áp dụng ngay cho child;
- bộ phân loại của child lấy tin nhắn của người dùng ở phiên gốc làm ý định, coi task và `steer_subagent` là lời của agent;
- câu hỏi (luật ask, chạm giới hạn, mọi câu hỏi của manual và accept edits) hiện ở UI của phiên gốc, gắn nhãn `[subagent]`.

Spawn `Agent` ở auto qua bộ phân loại (xét nội dung task); ở manual và accept edits chạy ngay như Claude Code, lệnh của subagent vẫn bị hỏi. Trong mọi mode trừ bypass, agent `isolated: true`, `extensions: false` hoặc danh sách extension thiếu `pi-auto-mode` bị chặn vì child sẽ chạy không có cổng. Định nghĩa agent được đọc như pi-subagents nạp: `.pi/agents/`, `.agents/agents/` của thư mục làm việc và `agents/` của agent dir (theo thứ tự ưu tiên đó), tên agent là `name:` trong frontmatter (không có thì tên file), không phân biệt hoa thường; `isolated` của frontmatter thắng tham số của lời gọi. Liên kết cha–con dùng sự kiện `subagents:child:session-created` do bản vá runtime của pi-subagents phát.

## Cấu hình

`settings.json` của agent (settings của project không được đọc, để repo không tự nới quyền):

```json
{
  "permissions": {
    "defaultMode": "auto",
    "allow": ["web_search", "WebFetch(domain:github.com)", "Bash(npm test)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Path(*.env)", "!Path(*.env.example)", "Path(~/.ssh/**)", "Bash(sudo *)"],
    "additionalDirectories": [],
    "disableBypassPermissionsMode": "disable"
  },
  "autoMode": {
    "model": "anthropic/claude-sonnet-5-5",
    "stage2Reasoning": "low",
    "timeoutMs": 60000,
    "environment": ["$defaults", "Trusted GitHub org: my-org"],
    "soft_deny": ["$defaults"],
    "hard_deny": ["$defaults"],
    "allow": ["$defaults", "Deploy Previews: deploying preview environments with vercel is fine."],
    "log": false
  }
}
```

- Luật theo cú pháp Claude Code: `Tool` hoặc `Tool(specifier)`. `Bash(git push *)` khớp từng lệnh con (` *` ở cuối cũng khớp khi không có đối số); luật bắt đầu bằng `*` còn khớp cả chuỗi lệnh gốc. `Read(...)`/`Edit(...)`/`Write(...)` cho đường dẫn: `~/…` theo HOME, `/…` hoặc `//…` tuyệt đối, không có `/` thì so với tên file, còn lại tương đối với thư mục làm việc; `**` khớp nhiều cấp. `Path(...)` là cách riêng của pi-config cho cả đọc và ghi. Deny bắt đầu bằng `!` là ngoại lệ. `WebFetch(domain:host)` cho `fetch_content`; MCP dùng tên `mcp__server__tool`.
- Với `fetch_content`, xét mọi URL trong cả `url` và `urls`: deny/ask chỉ cần khớp một URL; auto chỉ dùng luật allow khi mọi URL đều được phủ. Ngoại lệ `!` áp dụng riêng từng URL.
- Các ô `environment`, `soft_deny`, `hard_deny`, `allow` của `autoMode` là câu chữ đưa vào prompt; `"$defaults"` chèn bộ mặc định (xem `/permissions` → Rules → Built-in classifier rules), bỏ nó đi là thay hẳn. Mỗi luật dạng `Tên: mô tả`.
- `model` và `stage2Reasoning` là model LLM của bộ phân loại và mức suy luận của giai đoạn 2 (mặc định `anthropic/claude-sonnet-5-5` / `low`). Đổi trong `/permissions` → Classifier → Change classifier model…: chọn trong các model đã đăng nhập, rồi mức thinking model hỗ trợ. Extension chỉ sửa hai khóa này trong `settings.json` (đọc-sửa-ghi dưới khóa `settings.json.lock` như Pi, ghi qua file tạm rồi đổi tên, giữ quyền file), áp ngay cho phiên và các subagent; cài lại giữ giá trị đã đổi. Model phân loại không phải một vai; bỏ trống `model` thì dùng model của phiên.
- `model` không dùng được thì dùng model của phiên và báo một lần: chưa đăng nhập hoặc không có trong catalog (ngay từ đầu), hay hết quota, rate limit, model bị từ chối (lúc chạy; chuyển luôn tới hết phiên như Claude Code). Model của phiên cũng lỗi thì chặn.
- `log: true` (hoặc `PI_AUTO_MODE_LOG=1`) ghi quyết định vào `<stateDir>/decisions.jsonl` (tên tool, cách quyết định, luật, lý do; không ghi input của tool). `PI_AUTO_MODE_DISABLE=1` tắt extension trong một lần chạy.
- Installer đặt luật deny cho file bí mật (`.env`, `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.kube/config`, `~/.netrc`, `~/.git-credentials`, token của `gh`/docker, `id_rsa*`, `*.pem`, auth của Pi/Claude/Codex, backups) và `sudo`. Cài lại giữ luật deny bạn đã thêm và thêm luật mới của installer, kể cả khi `settings.json` đã được Pi hoặc bạn sửa.
  - Thư mục chỉ chứa bí mật (`~/.ssh`, `~/.aws`, `~/.config/gcloud`, `~/.gnupg`, backups) bị chặn cả chính thư mục và mọi cấp bên trong, vd `Path(~/.aws)` và `Path(~/.aws/**)`. Nhờ vậy lệnh đọc cả thư mục (`tar czf k.tgz ~/.ssh`, `cp -r ~/.aws`, `grep -r … ~/.ssh`) và file lồng nhiều cấp (token SSO trong `~/.aws/sso/cache/`) không lọt qua luật theo từng file. Đổi lại, `ls ~/.ssh` cũng bị chặn.
  - Bản cài trước dùng `~/.ssh/*`, `~/.aws/*`, `~/.config/gcloud/*` (chỉ khớp một cấp). Cài lại tự thêm các luật mới; luật mặc định cũ mà bản mới bỏ được xoá khỏi file, trừ lần cài đầu từ bản chưa lưu mặc định (`<root>/state/defaults`): khi đó luật cũ được giữ cạnh luật mới, vì deny chỉ thu hẹp quyền.
  - Luật `Bash(rm -rf *)` do bản cài cũ ghi bị bỏ khi cài lại: luật này chặn hẳn `rm -rf` (người dùng không duyệt được) nhưng để lọt `rm -fr`. Luật bạn tự thêm lại sau đó được giữ.
  - Giá trị khác trong `permissions` và `autoMode` bạn đã đổi được giữ; nếu mặc định mới cũng đổi giá trị đó, installer báo xung đột kèm mặc định mới.

## Giới hạn

- Bộ phân loại có thể sai. Claude Code công bố tỉ lệ bỏ lọt 17% trên các hành động quá đà thật (và 0,4% chặn nhầm) cho model và prompt của họ; pi-auto-mode chưa có số đo riêng. Không phải sandbox: lệnh được cho chạy có toàn quyền của người dùng. Với việc nhạy cảm, chạy Pi trong container/VM.
- Không quét prompt injection trong kết quả tool (Claude Code có lớp này ở server). Bộ phân loại không thấy kết quả tool nên nội dung bị chèn không tới được nó, nhưng agent vẫn đọc nội dung đó; với nguồn không tin cậy, dùng manual hoặc accept edits.
- **No** chỉ dừng lượt khi mọi lời gọi trong cùng một lô tool song song đều bị chặn kiểu này (cách `terminate` của Pi); lời gọi khác trong lô đã được duyệt vẫn chạy.
- Accept edits cho `sed -i` chạy theo đối số, như Claude Code: script của `sed` có thể tự ghi file khác (lệnh `w`) hoặc chạy lệnh (`e` của GNU sed) mà không bị hỏi.
- Bước 4 chỉ nhận ra các lệnh shell ở trên. Script tự xoá thư mục (`python -c "shutil.rmtree(...)"`, `node -e`...) hoặc lệnh xoá trên máy khác (`ssh`, `docker exec`) không bị hỏi.
- Bước 5 cũng vậy:
  - chỉ thấy đích là chữ thuần, `$HOME/…` và đường dẫn tương đối sau `cd`;
  - script (`python -c`, `node -e`), công cụ tự ghi cấu hình (`husky init`, `pre-commit install`) và lệnh trên máy khác thì để bộ phân loại xét;
  - PowerShell chỉ được so theo mẫu trên chuỗi lệnh.
- Lệnh chưa chứng minh được là chỉ đọc đều tốn một lần gọi LLM (khoảng 1,2–1,4 s khi giai đoạn 1 cho qua; sang giai đoạn 2 thì p50 khoảng 3,6 s) và tính vào quota của gói Claude. Thêm luật `allow` hẹp cho lệnh hay dùng (`Bash(npm test)`, `Bash(cargo build *)`).
- Ranh giới người dùng đặt ra chỉ nằm trong transcript: compaction làm mất tin nhắn cũ thì bộ phân loại không còn thấy.
- Lệnh xem phiên bản (`cargo --version`, `rustc --version`, `node --version`…) chạy thẳng theo tên lệnh. Nếu lệnh đó là shim của trình quản lý phiên bản (rustup, asdf, mise), file cấu hình trong project (vd `rust-toolchain.toml` có `path`) có thể trỏ nó tới một binary trong project.
- Phiên mở ở HOME (như job Assistant của pi-agent) coi cả HOME là workspace: ngoài danh sách ở bước 4 và đường dẫn được bảo vệ, file tự chạy khác trong HOME (`~/.local/bin/*`, plugin của shell, cấu hình editor) vẫn sửa được ở auto và accept edits mà không qua bộ phân loại. Đặt thư mục làm việc hẹp hơn hoặc dùng manual cho việc không giám sát.

## Nguồn tham khảo

- Claude Code 2.1.280: bài "How we built Claude Code auto mode" của Anthropic, tài liệu permission modes/auto mode, và hành vi của bản cài (pipeline, giới hạn 3/20, transcript chỉ gồm tin nhắn người dùng và lệnh tool, hai giai đoạn, luật allow bị bỏ khi vào auto, cảnh báo bypass, dòng mode dưới ô nhập). Prompt và bộ luật của pi-auto-mode được viết riêng, không chép văn bản của Anthropic.
- OpenAI Codex 0.155.1 "Approve for me" (auto-review, Apache-2.0): thang rủi ro × mức ủy quyền, lỗi thì chặn, không cho model biết có reviewer nhưng dặn không lách, `/approve` duyệt một lần thử lại, và phần phụ thuộc sandbox cần thay khi không có sandbox. Guardian v2 trong mã nguồn Codex hiện tại thêm bộ chấm điểm nhanh cho qua phần rủi ro thấp và chỉ gọi reviewer đầy đủ khi điểm cao.
