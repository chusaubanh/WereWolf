# SPEC-14C · WereWolf Chronicles — The Table of Truth

**OPEN.** Baseline SPEC-14B visual polish `0c54e1b`. Replay dùng Chronicle V1 đã công bố từ đường đọc hiện tại. Gate Redis của 14A và nghiệm thu thực địa 14B tiếp tục độc lập.

## Audit và lựa chọn giao diện

- Đọc các spec liên quan và dùng Graphify truy vết từ FinishedGame qua Epilogue đến formatter và chapter model. `finishReview` vẫn đi qua recap quản trò, gồm legacy fallback riêng. Replay chỉ được mở qua Epilogue của snapshot đã công bố và qua kiểm tra cấu trúc. Không thêm route, mạng, bộ nhớ bền hay lưu hồ sơ ván.
- `npm test` baseline tại `0c54e1b` PASS 11 suite trước khi thêm Replay. Build baseline là production local đã qua full E2E trong báo cáo SPEC-14B và được dùng lại để đo đối chiếu.
- Đóng gói 46 log hết dùng trong `.handoff/superseded-test-logs-20261215.zip`; giữ log nghiệm thu, bằng chứng ảnh, gói ZIP đã gửi và storage còn mở. Graphify bỏ qua thư mục log/handoff và hai checkout Worker trùng lặp.
- Không tìm thấy HTML tham chiếu trong repo hoặc attachments. Hai prototype fixture-only cùng artwork thật, lựa chọn ghế trực tiếp. Circular từ fixture đổi vai 7 ghế giữ thứ tự theo chiều kim đồng hồ từ đỉnh. Compact ở 390×844 từ fixture 20 ghế cho nút rộng, đọc tên ghế dễ hơn. Dùng một giao diện responsive, bàn tròn trên desktop với tối đa 12 ghế, lưới trên màn hẹp hoặc bàn đông; có danh sách thay thế. [Circular](spec-14c-screenshots/prototype-circular.png) · [Compact](spec-14c-screenshots/prototype-compact.png).

Mở hai prototype HTML sau khi giải nén evidence cạnh cây source để tải artwork. [Circular HTML](spec-14c-screenshots/prototype-circular.html) · [Compact HTML](spec-14c-screenshots/prototype-compact.html).

## Dữ liệu và giới hạn

- `buildReplayModel` lập chỉ mục theo sequence và giữ danh sách biến đổi thưa theo từng ghế. Seek tìm lần ghi gần nhất bằng tìm kiếm nhị phân. Không nhân bản 20 ghế cho từng event và không dùng Role Engine để tái dựng.
- Lá chia, vai/phe quan sát gần nhất và kết quả cuối là ba nhóm riêng. Drunk có thể được chia Drunk, ghi nhận Villager → Guard giữa ván. Double Face giữ thứ tự hai lá. Vampire có thể chỉ có phe cuối; không tự ghi chuyển pha.
- Chỉ death/revive đổi quan sát trạng thái sống. Hai cái chết liền nhau hoặc cặp trước–sau không khớp đánh dấu khoảng trống. Lịch cắn và kết quả cắn hiển thị thành ghi nhận riêng; không ghép nguyên nhân khi dữ liệu không chứng minh. Không suy trạng thái từ morning, vote, Hunter, Martyr hay miễn xử. Anchor Win chỉ dùng kết quả cuối từ roster và winner seats.
- Một snapshot hợp lệ với setup + victory vẫn có thể phát lại hai bước, lịch sử giữa chúng là unknown. Khi có event lạ hoặc dữ liệu sai, fallback 14A/14B tiếp tục xử lý tại biên công bố.
- 14D có thể dùng cùng adapter khi có snapshot đã công bố hợp lệ. 14C không tạo đường nhập, lưu, truy xuất lịch sử hoặc tải về. Ảnh và phép đo chỉ dùng fixture tổng hợp.

## Acceptance

| ID | Trạng thái | Bằng chứng trên local |
|---|---|---|
| C01 | PASS | `FinishedGame` tách host preview. Browser từ chối discriminator preview ở finished, API hội nhập giữ ranh giới publish. |
| C02 | PASS | Fixture legacy hiển thị thông báo không có Replay, malformed event và schema lạ bị từ chối. |
| C03 | PASS | Unit và browser duyệt 11 fixture, 10 published, 1 legacy. |
| C04 | PASS | So projection forward với seek lại theo thứ tự ngược và JSON gốc; browser tua tới cuối rồi về đầu. |
| C05 | PASS | Drunk, Doppelgänger, Cursed trong fixture đổi vai. Vampire từ nguồn snapshot giữ assigned và final riêng. |
| C06 | PASS | Setup unknown, death → revive → death giữ mốc; stress có dead → dead và đánh dấu gap. |
| C07 | PASS | Đối chiếu roster/winner seats toàn bộ fixture, kể cả Cupid có người chết, solo và kết quả hòa tổng hợp. |
| C08 | PASS | Unit matrix và focus theo fact: target, outcome, transition tách riêng; actor chỉ có khi fact ghi holder. |
| C09 | PASS | Unit formatter chạy investigation và cả năm knowledge verdict, có/không holder. |
| C10 | PASS | Fixture Vampire cho thấy hẹn trước, outcome sau và death riêng; unit kiểm lịch có trước lúc biết kết quả. |
| C11 | PASS | Martyr, Hunter, immunity, lovers set/clear và delayed effects được định dạng theo kind. |
| C12 | PASS | Unit vote 1/2, target null, tally 0, abstention null; inspector ghi tally tổng hợp. |
| C13 | PASS | Unit giữ hand theo roster. Browser mở ghế Double Face và đối chiếu URL hai artwork theo thứ tự. |
| C14 | PASS | Fixture `missing` giữ đúng setup + finish, không dựng lại ngày/đêm hay thời lượng. |
| C15 | PASS | Chapter picker, Previous/Next, phím End trên scrubber, seek nhanh và anchor event ID. |
| C16 | PASS local | Browser dùng tốc độ 2×, chọn ghế/ẩn tab để ngắt timer; seek ngắt phát, kết thúc không lặp. |
| C17 | PASS | Browser mở đúng event từ Story và Highlight, quay lại đúng nút ở Story. |
| C18 | PASS | Mô phỏng response rematch ở Personal/Shared, vẫn giữ cursor và snapshot. Reload sang lobby bỏ bản giữ trong phiên. |
| C19 | PASS local | Chromium 360/390/844/1366/1440/1920, 200% text, tên dài, chuyển bố cục 12/13 ghế, bàn 20 ghế. |
| C20 | PASS local | Shared kiểm names toggle, không tên mặc định trong markup/nội dung, không nút rematch và có fullscreen fallback. |
| C21 | PARTIAL | Keyboard, focus, list view và reduced motion qua Chromium. TV, thiết bị thật và VoiceOver/TalkBack/NVDA chuyển [SPEC-13](spec-13-playtest-plan.md). |
| C22 | PASS local | VI/EN và role labels, tên có markup hiển thị literal, browser không có mutation từ Replay. Dữ liệu không ghi vào storage. |
| C23 | PASS local | Match production 14B/14C trước khi mở Replay, đo riêng chunk lười tải, 20 ghế/30 đêm và 10.000 event. |
| C24 | PASS local | 12 suite unit, TypeScript, production build, 16/16 suite full E2E, Epilogue browser và Chronicle API/Worker local. Production E2E bao gồm security, recovery và reliability. |

[Personal desktop](spec-14c-screenshots/personal-replay-1440.png) · [Personal mobile VI](spec-14c-screenshots/personal-replay-360-vi.png) · [Shared 20 ghế mặc định ẩn tên](spec-14c-screenshots/shared-replay-1920.png).

## Phép đo

- `tests/epilogue-performance.mjs` trên hai production build local, Chromium 1440×900, năm lượt cold context và warm reload cùng fixture 20 ghế/30 đêm. Trước khi mở Replay, tổng gzip JS được quan sát **269.603 → 270.900 B**. Cold median/p95 **266.695/275.125 → 248.369/276.761 B**. Warm median/p95 **0/0 → 0/0 B**. p95 đổi chương Epilogue **29 → 24 ms**. Tập chunk thu được có dao động theo lượt.
- `tests/replay-browser.mjs` đo thêm **4.821 B** JS encoded body khi mở Replay. Mười thao tác tua trên 20 ghế/30 đêm đạt p95 **28 ms**, còn 10.000 event đạt p95 **27–29 ms** qua lượt riêng và lượt cuối full E2E. Đo đến hai frame tiếp theo. Fixture stress đi trực tiếp qua fetch mock ở Chromium để kiểm giới hạn trình bày. Giới hạn kích thước room phía Worker vẫn áp dụng.
- Node kiểm 10.000 event: lập chỉ mục **20,2 ms**, 2.000 lần seek **16,0 ms**. Index giữ history thưa theo ghế, không dựng toàn bộ frame cho từng event.
- Thử nghiệm trước release phát hiện mô phỏng hidden-tab cần phát `visibilitychange` khi hiện lại để hệ thống polling cũ thấy rematch. Fixture 10.000 fact đầu tiên xen kẽ đêm/ngày trong cùng chương nên validator từ chối. Ca stress cuối nhóm pha đúng thứ tự, giữ nguyên validator và schema.

## Lệnh kiểm thử bản cuối

- `npm test`, `npx tsc --noEmit` và `npm run build` đều thoát `0`.
- `npm run test:e2e` trên production local `127.0.0.1:3279` thoát `0` với 16/16 suite. Reliability browser phục hồi đồng bộ polling trong **916 ms** ở ca lỗi giả lập.
- `node tests/replay-browser.mjs`, `node tests/epilogue-browser.mjs` và `node tests/chronicle-lifecycle.mjs` qua trên cùng production build. Worker integration qua trên Miniflare local với cả state legacy.
- `node tests/recovery-api.mjs` chạy riêng trên dev server local với `WEREWOLF_TRANSFER_TTL_MS=1500` qua cả REC-02. Code hết hạn trả HTTP 403, biến mất khỏi host view và quyền của quản trò hiện tại vẫn hợp lệ.

## Chỉnh tiêu đề hồi kết

- Tiêu đề VI trong Epilogue dùng Manrope có bộ ký tự tiếng Việt. Biểu tượng nét theo phe thay emoji trong tiêu đề của Personal và Shared, còn nhãn đã công bố giữ nguyên trong snapshot.
- Production build kèm TypeScript qua. Epilogue và Replay browser đều qua 11 fixture trên bản chỉnh. Kiểm tra tiêu đề tiếng Việt ở 360×640 và icon có `aria-hidden`. [Ảnh tiêu đề tiếng Việt](spec-14c-screenshots/verdict-360-vi.png).

## Visual polish Replay

- Dùng `2c5f787`, commit kế tiếp của `0741ff7`, làm bản trước để giữ bản sửa VI và icon Epilogue. Thiết kế lấy vị trí ghế từ Circular và kích thước ô từ Compact trong evidence. Bàn rộng tối đa 12 ghế bố trí theo vòng, với ô hẹp hơn cho 9–12 ghế. Bàn đông và màn hẹp dùng lưới, kèm dạng danh sách.
- Artwork trên ô ghế luôn minh họa lá bài được chia, Double Face giữ thứ tự hai ảnh. Nhãn vai đã ghi và vai cuối đọc từ quan sát và kết quả công bố tương ứng. Badge trên Inspector và icon ghế dùng bốn kiểu bằng chứng. Hiệu ứng chết hoặc hồi sinh chỉ xuất hiện ở sequence có fact cùng ghế và tắt chuyển động trong reduced motion.
- Thanh điều khiển icon có accessible name. Trên mobile, bàn và Inspector cuộn trong một vùng riêng, thanh điều khiển nằm dưới vùng đó nên không che nội dung. Một lựa chọn chương và một lựa chọn tốc độ giữ bố cục hai hàng. Phím mũi tên, Home và End hoạt động khi focus nằm trong Replay, còn thanh tab Epilogue và input/select giữ cách điều hướng sẵn có.
- Shared tận dụng khung trình chiếu 16:9, giữ mặc định ẩn tên và phiên xem qua rematch. C21 vẫn **PARTIAL** theo kế hoạch thực địa SPEC-13.

| Kịch bản | Trước | Sau |
|---|---|---|
| Personal 1440×900, đổi vai | [Ảnh](spec-14c-screenshots/polish-before-personal-replay-1440.png) | [Ảnh](spec-14c-screenshots/polish-after-personal-replay-1440.png) |
| Personal 360×640, Double Face VI | [Ảnh](spec-14c-screenshots/polish-before-personal-replay-360-vi.png) | [Ảnh](spec-14c-screenshots/polish-after-personal-replay-360-vi.png) |
| Personal 360×640 và 390×844, hồi sinh | [360](spec-14c-screenshots/polish-before-personal-life-360.png) · [390](spec-14c-screenshots/polish-before-personal-life-390.png) | [360](spec-14c-screenshots/polish-after-personal-life-360.png) · [390](spec-14c-screenshots/polish-after-personal-life-390.png) |
| Shared 1920×1080, mặc định ẩn tên | [20 ghế](spec-14c-screenshots/polish-before-shared-replay-1920.png) | [20 ghế](spec-14c-screenshots/polish-after-shared-replay-1920.png) · [Bàn tròn 7 ghế](spec-14c-screenshots/polish-after-shared-circular-1920.png) |
| Shared 16:9 thấp, thanh điều khiển nằm ngoài vùng cuộn | | [1366×768](spec-14c-screenshots/polish-after-shared-replay-1366.png) · [1280×720](spec-14c-screenshots/polish-after-shared-replay-1280.png) |

- `npm test`, Replay unit riêng, `npx tsc --noEmit`, production build và Replay browser đều thoát `0`. Browser kiểm 11 fixture, bàn 3/7/12/13/20 ghế, 12 vùng bấm không chồng nhau, bốn loại badge, sự kiện chết và hồi sinh, Play/Pause, rapid seek, rematch và reduced motion. Kiểm điều khiển chạm tối thiểu 44×44 CSS px ở 360×640 và 390×844. Cả bàn 7 và 20 ghế có thanh điều khiển nằm trong vùng hiển thị của Shared ở 1920×1080, 1366×768 và 1280×720.
- Full `npm run test:e2e` trên build cuối tại `127.0.0.1:3285` thoát `0`, qua 16/16 suite, gồm security API, recovery và reliability. Polling đồng bộ lại sau lỗi giả lập trong **490 ms**. `node tests/epilogue-browser.mjs` qua 11 fixture trên cùng build. Nhánh transfer hết hạn bằng TTL ngắn nằm ngoài cấu hình production của lượt E2E này.
- Hai build production local, Chromium 1440×900, 10 lần tua đo đến hai frame sau input. Bàn 20 ghế/30 đêm có p95 **34 → 26–30 ms** và ca 10.000 sự kiện **47 → 26–29 ms** qua lượt browser riêng và full E2E. Đây là các phép đo ngắn trên máy local, có dao động theo lượt chạy.
- Lượt đo bản cuối tải thêm **6.465 B JS** khi mở Replay, so với **4.821 B** ở lượt baseline đã ổn định trước khi mở. Hai ảnh duy nhất trong fixture stress truyền **6.706 B**. Ca tổng hợp 20 ảnh khác nhau ở Shared 1920×1080 truyền **252.758 B** ảnh khi cache Chrome trống. Ảnh dùng thumbnail theo viewport, tái sử dụng trong các bước tua và được tải lười theo vùng hiển thị.
- Hai lỗi được phát hiện khi kiểm giao diện. Tên dài làm cột tự tăng chiều rộng và khiến ô ghế chồng nhau trên bàn tròn. Tỉ lệ khung theo chiều rộng làm bàn tròn lớn đẩy thanh điều khiển ra ngoài vùng trình chiếu. Đã thêm giới hạn theo ô và theo chiều cao khung, cùng bài đo vị trí thật bằng Chromium. Một lượt E2E tái sử dụng Worker local cũng bị HTTP 429 với `retryAfter=534` và log `limited=recoveryIp`. Lượt nghiệm thu dùng Worker Miniflare mới, với quota cấu hình riêng cho chuỗi test local.
