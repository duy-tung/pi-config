# Model và thinking của từng vai

Model và mức thinking của mỗi vai nằm thẳng trong file cấu hình mà Pi và package đọc. Đổi bằng giao diện có sẵn của Pi và từng package. Không có file cấu hình vai riêng hay lệnh riêng của pi-config.

| Vai | Dùng ở | Đổi bằng | File |
|---|---|---|---|
| `main` | Phiên chính (parent) | `/model` của Pi | `settings.json` |
| `researcher`, `worker`, `reviewer` | Agent của pi-subagents | `/agents` → Agent types → chọn vai → **Model** / **Thinking** | dòng `model:`/`thinking:` trong `agents/<vai>.md` |

- **Phiên chính.** `/model` của Pi đổi model cho phiên hiện tại; Ctrl+S trong `/model` (hoặc `/thinking`) lưu làm mặc định của phiên mới vào `settings.json`.
- **Subagent.** Bản vá của pi-subagents thêm hai mục vào menu của mỗi agent có file:
  - **Model:** ô tìm trên cả catalog; model đang dùng đứng đầu, rồi đến model của provider đã đăng nhập. Chọn xong thì chọn tiếp thinking trong các mức model đó hỗ trợ.
  - **Thinking:** chỉ đổi mức thinking.

  Mỗi lần chọn chỉ ghi lại hai dòng `model:`/`thinking:` của file, phần còn lại giữ nguyên, và có hiệu lực từ lần gọi `Agent` kế tiếp. Mục **Edit** vẫn mở cả file để sửa tay.

Model của bộ phân loại auto mode không phải một vai: đổi trong `/permissions` → Classifier → Change classifier model…, lưu vào `autoMode.model` và `autoMode.stage2Reasoning` của `settings.json` và áp ngay cho phiên. Mặc định là Claude Sonnet 5.5 / low. Xem [docs/auto-mode.md](auto-mode.md#cấu-hình).

## Mặc định

Installer ghi mặc định trong `assets/configs/model-defaults.json` vào các file trên. File này cập nhật theo bản phát hành.

| Vai | Mặc định |
|---|---|
| `main` | Claude Opus 5.6 / high |
| `researcher` | Claude Sonnet 5.5 / high |
| `worker` | Claude Opus 5.6 / high |
| `reviewer` | Claude Fable 5.1 / high |

`enabledModels` (danh sách của Ctrl+P) và `modelThinkingLevels` (mức thinking khi đổi sang một model) được suy ra từ các mặc định này, model của `main` đứng đầu. Đổi bằng `/scoped-models` của Pi.

Cài lại gộp ba chiều các file đó:
- Giá trị bạn đã đổi qua `/model` hoặc `/agents` được giữ.
- Vai bạn chưa đổi nhận mặc định mới.
- Nếu bạn đã đổi một vai mà bản mới cũng đổi mặc định của vai đó, installer giữ giá trị của bạn và báo xung đột kèm mặc định mới.

Mặc định chỉ cần đăng nhập Claude, kể cả model phân loại của auto mode (Sonnet 5.5). Reviewer dùng Fable 5.1, khác model với worker và phiên chính. Muốn một vai dùng GLM thì đăng nhập OpenCode Go rồi đổi vai như trên. Vai bạn đã đặt sang model của provider khác được giữ nguyên khi cài lại, với context của catalog Pi.

## Chuyển từ Advisor

Khi nâng cấp, installer bỏ các mục trỏ vào package `pi-advisor-flow` của runtime, kể cả khi bạn đã sửa bộ lọc hoặc thiếu mặc định cũ. Bản sao của `settings.json` trước khi chuyển nằm trong `<root>/backups`. Package cài riêng được giữ nguyên.

Nếu Advisor từng bật `alwaysOn` và ghim `executor`, installer chuyển model đó vào `settings.json` khi model chính vẫn theo mặc định cũ. Phiên mới ưu tiên `modelThinkingLevels` của model trước mức chung. Installer giữ mức đã tuỳ chỉnh, chỉ bổ sung model thiếu vào `enabledModels` nếu danh sách vẫn theo mặc định cũ. Nếu đã đổi danh sách, kiểm tra `/scoped-models` khi có cảnh báo. Khi model chính đã đổi hoặc không còn dữ liệu đối chiếu, installer giữ lựa chọn trong `settings.json` và báo để bạn kiểm tra bằng `/model`.

File `advisor.json` mặc định chưa sửa được chuyển vào bản sao lưu tài nguyên. Nếu bạn đã tùy chỉnh file hoặc vẫn dùng package cài riêng, installer giữ lại. `pi-doctor` đọc model chính từ `settings.json` kể cả khi có file cũ. Nếu đã chỉnh `AGENTS.md`, hãy thay các hướng dẫn gọi `ask_advisor` bằng câu hỏi cụ thể cho reviewer.

## Kiểm tra

`pi-doctor` in model đang có hiệu lực của mọi vai (kèm file quyết định giá trị đó) và kiểm trong catalog của Pi, không gọi mạng và không đọc `auth.json`. Catalog gồm model có sẵn, model khai báo trong `models.json` và catalog Pi đã tải về.
- **Model sai tên là lỗi, kèm chỗ đổi.** Sai tên rất tốn kém: pi-subagents sẽ lặng lẽ chạy vai đó bằng model của parent. Trong `/agents`, danh sách Agent types cũng đánh dấu model không dùng được là `(unavailable, fallback: inherit)`.
- **Mức thinking model không hỗ trợ chỉ là ghi chú,** kèm mức Pi sẽ dùng. Ví dụ GLM không có `medium` nên Pi dùng `high`.

Installer cũng kiểm các model mặc định trước khi ghi cấu hình.

## Chuyển từ model-roles.json

Bản trước có `<agent-dir>/model-roles.json` (mặc định + ghi đè, đổi bằng `/models`). Giá trị của file này đã nằm sẵn trong các file trên. Lần cài đầu sau khi nâng cấp, installer:
1. coi các giá trị đó là lựa chọn của bạn, nên chúng được giữ ở lần cài này và các lần sau;
2. chuyển `model-roles.json` vào `<root>/backups`;
3. in một dòng báo.

Bạn không cần làm gì thêm. Lệnh `/models` đã gỡ.

## File role

Installer gộp file `agents/*.md` theo từng khóa của frontmatter. Phần prompt được gộp như một giá trị:
- Sửa dòng `model`, `thinking` hay `tools` không làm installer giữ nguyên cả file. Prompt mới của bản phát hành vẫn được cập nhật.
- Nếu bạn sửa phần prompt và bản mới cũng đổi phần đó, installer giữ bản của bạn và báo lại. Muốn nhận prompt mới: đổi tên file rồi cài lại.

## Giới hạn

- Role của project (`.pi/agents/*.md`) và `.pi/settings.json` của project không theo mặc định của installer. `/agents` đổi model của chính file mà pi-subagents đang nạp, kể cả file của project.
- Model phân loại của auto mode (`autoMode.model`, đổi trong `/permissions`) và model tìm kiếm của pi-web-access không phải vai.
- `pi-test` kiểm cơ chế của bản cài với các model mặc định, vì provider giả chỉ có các model này. Model bạn chọn được `pi-doctor` kiểm trong catalog.
