# Agent theo công việc

Pi dùng tool `Agent` của `@tintinweb/pi-subagents` 0.27.0. Parent Claude Opus 5.6/high phân tích yêu cầu, chốt thiết kế, chia việc và nghiệm thu.

| Role | Model/effort (mặc định) | Quyền và trách nhiệm |
|---|---|---|
| `researcher` | Claude Sonnet 5.5/high | Khảo sát code/docs/log, lịch sử git và web (`web_search`, `fetch_content`); chỉ đọc (bash cho lệnh đọc như `git log`, `rg`, `jq`) và trả bằng chứng |
| `worker` | Claude Opus 5.6/high | Triển khai phần việc đã chốt hoặc sửa lỗi (tái hiện, tìm nguyên nhân, sửa, kiểm hồi quy); sửa file và kiểm thử |
| `reviewer` | Claude Fable 5.1/high | Review độc lập, chỉ đọc; bash để chạy `git diff`, test sẵn có và script thử trong `/tmp` |

Mọi model dùng context của catalog Pi. File role nằm trong `agents/` của Pi. Đổi model/thinking của role trong `/agents` → Agent types → chọn role → Model/Thinking ([models.md](models.md)); cài lại giữ giá trị đã đổi. `pi-doctor` in model/thinking đang có hiệu lực của từng role và kiểm trong catalog.

## Giao việc

```text
@researcher Tìm luồng xử lý timeout và báo file/dòng.
@worker Thêm cơ chế retry theo thiết kế đã chốt, chạy test liên quan.
@worker Tái hiện lỗi reconnect, sửa và thêm regression test.
@reviewer Review diff, nêu lỗi có bằng chứng và mức nghiêm trọng.
```

Mặc định parent tự làm, kiểm thử và rà diff. Một tính năng ít rủi ro có thể gồm nhiều file mà vẫn chỉ cần một người làm. Chỉ tách phần triển khai lớn khi giao diện và phép kiểm đã rõ, có thể chạy độc lập và tiết kiệm đủ thời gian sau khi tính cả bàn giao và ghép. Dùng researcher cho câu hỏi lớn còn mở. Giao reviewer kiểm rủi ro cụ thể hoặc thực hiện review bắt buộc. Ưu tiên yêu cầu của người dùng, quy định dự án và hợp đồng chạy vắng mặt.

Kiểm tra giới hạn chia sẻ mã nguồn và nội dung chat của dự án trước khi giao việc, nhất là khi các vai dùng nhà cung cấp khác nhau. Mỗi lần gọi `Agent`, chọn `subagent_type` và viết brief ngắn, thường trong 600 ký tự. Nếu agent không đọc được tài liệu gốc, ghi đủ chi tiết cần thiết dù dài hơn. Nêu mục tiêu, phạm vi, ràng buộc, ngân sách và phép kiểm. Kiểm tra file và mục tham chiếu tồn tại, đọc được từ worktree đích. Bộ cài dùng `toolDescriptionMode: "compact"` để rút gọn mô tả của tool `Agent`. Mốc 600 ký tự là hướng dẫn viết, không cắt prompt. Parent kiểm diff và dùng lại kết quả nếu đúng đầu vào, môi trường và trạng thái cuối. Nếu cần kiểm chứng độc lập, reviewer vẫn tự chạy phép kiểm.

Ưu tiên `find`, `grep`, `read` để lấy phần hướng dẫn còn thiếu. Dùng lệnh đơn giản như `git diff --check` và đọc mã thoát trực tiếp. Vòng lặp shell dùng biến và lệnh thực thi code như `node --test` cần bộ phân loại trong auto mode.

Model/thinking ghim trong file role được ưu tiên hơn tham số tool. Model trong file role không dùng được thì pi-subagents lặng lẽ chạy role đó bằng model của parent; `pi-doctor` kiểm model trong catalog của Pi để bắt lỗi này, và danh sách Agent types của `/agents` đánh dấu `(unavailable, fallback: inherit)`. Chọn role theo công việc và kiểm model thực trong kết quả khi tùy chỉnh cấu hình.

`/agents` quản lý agent, kể cả đổi model/thinking của từng agent (bản vá: Model chọn trong catalog có ô tìm, Thinking chỉ các mức model hỗ trợ; chỉ ghi hai dòng đó của file); `get_subagent_result` lấy kết quả; `steer_subagent` gửi bổ sung theo ID. Khi mở rộng (`Ctrl+O`), kết quả của `Agent`, thông báo completion và `get_subagent_result` hiện dạng Markdown (tiêu đề, danh sách, code, bảng); dạng thu gọn, lỗi và agent đang chạy giữ văn bản thô như trước. Đây là bản vá `src/index.ts` của pi-subagents, chỉ đổi phần hiển thị, không đổi nội dung trả cho model. Package Pi có thể kèm agent riêng (`packageAgents`, bật sẵn); agent của package chỉ đọc trong `/agents` nên không có mục Model/Thinking.

Gõ `@role nội dung` ở prompt để giao việc thẳng cho role; agent đang chạy thì nhận tin nhắn đó. Agent khởi động ngay, task là đúng nội dung bạn gõ, không gọi model parent (`agentMentions: "direct"`). Agent không thấy hội thoại, nên nội dung cần tự đủ ý. Agent khởi động từ mention luôn chạy nền, kể cả worker, và kết quả về parent qua thông báo completion. Lời gọi `Agent` của mention không qua bộ phân loại vì chính người dùng đã gõ `@role`; agent con vẫn có cổng permission của role.

## Context và thực thi

Role dùng `inherit_context:false`, `prompt_mode:replace`, `isolated:false` và `persist_session:true`. Worker nhận prompt riêng; auth và cổng permission `pi-auto-mode` được giữ (role liệt kê `pi-auto-mode` trong `extensions`).

Từ 0.27.0, mặc định phiên con mới được lưu dưới thư mục mang ID của phiên cha. `/resume` và `pi --continue` ưu tiên phiên chính. Phiên con cũ giữ nguyên vị trí. Sau khi nạp lại, kiểm trạng thái agent theo ID hoặc tên trước khi giao tiếp. Pi có thể nhắc về tác vụ bị gián đoạn ở lượt sau. Thông báo này không tự khởi chạy lại công việc hoặc gia hạn hợp đồng.

Mỗi lần chạy hoặc resume, `max_turns` của role (researcher 20, worker 50, reviewer 25) được ưu tiên hơn tham số tool. Mặc định dự phòng là 30 khi cả hai không đặt. Đến ngưỡng, agent được nhắc kết thúc. Sau thêm `graceTurns: 2` lượt, runtime dừng agent. Kết quả bị ngắt cần được kiểm lại. Mỗi lần resume có bộ đếm mới. Parent phải tính cả lần thử trước vào ngân sách công việc. Dừng agent bằng `/agents` → chọn agent → `x` hai lần.

Parent chọn cách chạy ngay khi gọi `Agent`, kể cả với worker. Các vai của bộ cài không ghim `run_in_background`. Nếu file vai cá nhân hoặc của project ghim trường này, giá trị đó vẫn thắng tham số tool.

| Tham số khi giao việc mới | Kết quả |
|---|---|
| `run_in_background: false` | Foreground. Parent chờ kết quả trả trực tiếp trong lời gọi. Dùng khi bước kế cần kết quả này. |
| `run_in_background: true` | Chạy nền. Parent nhận ID và có thể làm phần độc lập, ví dụ chuẩn bị tích hợp. Khi agent xong, thông báo kèm trích đoạn đánh thức parent. Dùng `get_subagent_result` theo ID nếu cần toàn văn. |
| Bỏ trống | Theo `backgroundByDefault` (mặc định của pi-subagents là `true`). Chọn rõ `false` khi cần chờ. |

Mỗi phiên có hai hàng đợi riêng, tối đa 3 agent nền và 2 foreground khi giao việc mới. Resume foreground có thể nằm ngoài hàng đợi. Nhiều lời gọi foreground cùng lượt có thể chạy song song với nhau nhưng parent vẫn chờ. Thông báo nền đến ở ranh giới lượt và có thể gộp nhiều kết quả.

Mỗi worktree chỉ có một người ghi, kể cả parent. Muốn ghi song song, bố trí worktree riêng cho mỗi phần độc lập, xác nhận quyền, giao đúng đường dẫn tuyệt đối và kiểm kết quả sau khi ghép. Worker nền không tự có worktree riêng. Đừng bật `isolated: true` hoặc yêu cầu `isolation: "worktree"` của tool. Dùng checkpoint Git cho phần việc nền vì [Rewind](rewind.md) không theo dõi đầy đủ.

pi-subagents từ 0.26.0 kèm skill `workflow-authoring` (tài liệu viết script cho `SubagentWorkflow`). pi-config tắt workflow (`workflowsEnabled: false`) nên không nạp skill này: mục `packages` của pi-subagents trong `settings.json` có `skills: []`. Từ 0.26.1, agent được resume giữ model và thinking của lần chạy trước; đổi trong `/agents` → Model/Thinking có hiệu lực ở lần chạy mới.

Researcher nạp `pi-web-access`. Package này khai extension là thư mục `./dist`; bản vá pi-subagents cho entry thư mục khớp tên package, nếu không `extensions`/`ext:pi-web-access` của role không nạp được web tools.

## Quyền và nghiệm thu

Researcher và reviewer không có write/edit; shell của chúng dành cho lệnh đọc, chạy test và thu bằng chứng, và vẫn qua cổng permission. Worker dùng shell, write và edit qua cổng permission; chỉ commit khi brief cho phép rõ. Child dùng mode (manual/accept edits/auto/bypass) của phiên gốc; bộ phân loại của child lấy tin nhắn của người dùng ở phiên gốc làm ý định, coi task do parent viết là không phải lời người dùng. Khi cần hỏi (luật ask, chạm giới hạn chặn, câu hỏi của manual mode), câu hỏi hiện ở UI của phiên gốc. Trong mọi mode trừ bypass, `Agent` với `isolated:true` hoặc danh sách extension thiếu `pi-auto-mode` bị chặn vì child sẽ chạy không có cổng.

Parent cần tránh giao trùng việc hoặc để nhiều writer sửa chồng file. Dùng ID của agent đang chạy để lấy kết quả hay điều chỉnh; parent kiểm evidence và test trước khi kết luận.

Khi gặp blocker quyền/auth/quota, báo nguyên nhân và giữ ranh giới đã được duyệt. Permission là lớp kiểm soát công cụ, không phải OS sandbox.

Project có thể override role. Với `scopeModels:true`, lựa chọn ngoài scope từ tham số tool bị chặn; model ghim trong role ngoài scope sẽ cảnh báo nhưng vẫn được dùng. Cần xem lại role và model thực khi trust hoặc tùy chỉnh project.

## Kiểm thử

`pi-test` hoặc `tests/agent-integration.mjs <root>` dùng provider giả và chặn mạng để kiểm model/effort thực, context, quyền, web tools của researcher, shell chỉ đọc của researcher, reviewer không ghi được file, worker trả kết quả trực tiếp hoặc chạy nền có kiểm quyền, hàng đợi, giới hạn lượt khi tạo và resume agent, role không tồn tại và completion. Các test request payload kiểm provider OpenCode Go trên SDK đã ghim. Nghiệm thu chất lượng model trên công việc thật là bước riêng với ngân sách cụ thể.
