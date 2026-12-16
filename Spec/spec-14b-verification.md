# SPEC-14B · WereWolf Chronicles — The Epilogue

**Trạng thái OPEN.** Nhánh `spec-14b-epilogue` phát triển từ baseline `2f415ab`, tích hợp SPEC-12 và contract Chronicle V1. Release gate Redis mixed-version writers/rollback thuộc SPEC-14A.

## Audit và prototype

- Đối chiếu AGENTS, các tài liệu SPEC-06, 10/10A/B, 11, 12, 14A/B, data contract, 11 fixture, hướng dẫn Next 16.4.5 đã cài và các token/assets của ứng dụng. `graphify explain FinishedGame` xác nhận hai entry point host/player, route publication và formatter cũ.
- Baseline `npm test` và production build PASS. Ảnh trước thay đổi dùng fixture 20 ghế trên build baseline. [Recap cũ, 390 px](spec-14b-screenshots/before-personal-390.png).
- Không tìm thấy `WereWolf-14B-Epilogue-Prototype.html` trong workspace, thư mục cha được kiểm tra hoặc attachments. Hai prototype local dùng artwork làng ngày/đêm và lá vai của dự án với fixture đã loại dữ liệu nhạy cảm. Đo đầu vùng lá bài theo viewport tính từ đỉnh trang và xác minh nút đi thẳng tới phần lật bài ở cả hai bản.

| Phương án | 360×640 | 1920×1080 | Đánh giá |
|---|---:|---:|---|
| Editorial Storybook | 404 px | 459 px | Giữ kết quả và lối vào lá bài trong cùng màn, chữ có nền ổn định. |
| Cinematic Chapters | 587 px | 808 px | Artwork nổi bật khi chiếu, vùng hero lấy phần lớn chiều cao và đẩy lá bài xuống trên mobile. |

Chọn Editorial Storybook cho cả Personal và Shared. [Editorial mobile](spec-14b-screenshots/prototype-editorial-360.png) · [Editorial 1920](spec-14b-screenshots/prototype-editorial-1920.png) · [Cinematic mobile](spec-14b-screenshots/prototype-cinematic-360.png) · [Cinematic 1920](spec-14b-screenshots/prototype-cinematic-1920.png).

[Prototype Editorial HTML](spec-14b-screenshots/prototype-editorial.html) · [Prototype Cinematic HTML](spec-14b-screenshots/prototype-cinematic.html). Mở HTML sau khi giải nén evidence cùng cây source để tải artwork.

## Triển khai

- `FinishedGame` giữ preview đã được host cấp quyền và recap legacy. Epilogue tải theo nhu cầu và chỉ nhận snapshot `finished` đã được xác nhận và qua validator 14A. Payload sai hiển thị lỗi và nút tải lại. API, Role Engine, schema và Game Master Console giữ nguyên.
- `epilogueModel` đọc winner/roster đóng băng, chia events theo phase và giữ sequence. Formatter dùng facts có kiểu. Highlight xếp theo priority cố định, lấy tối đa một mục mỗi loại và ba mục tổng cộng. Link diễn biến mở chương chứa chính các event được trích. Missing coverage dùng số đã ghi nhận và thông báo tại vùng liên quan.
- Personal dùng bố cục năm chương với điều hướng trực tiếp, card detail là dialog. Shared là dialog trong cùng trang, ẩn tên mặc định, lật từng ghế hoặc cả bàn, phân trang sáu ghế, hỗ trợ phím mũi tên trên tab và fullscreen do người xem bật. Nút rematch vẫn thuộc host ở Personal.
- Player giữ một snapshot trong state của component khi cùng ghế đã nhận bản công bố. Room code đổi làm remount; payload mới báo mất ghế, room hết hạn, explicit return hoặc refresh làm mất pin. Host rời recap ngay sau rematch thành công do mình thực hiện; host ở tab khác giữ bản đã nhận cho tới khi chuyển về phòng hoặc mất quyền.

## Phát hiện trong quá trình làm

- Một room code có thể quay lại `gameNo=0` sau TTL. Response mới xác nhận thiết bị không còn ghế phải xóa màn hình cũ trước khi áp dụng kiểm tra thứ tự revision thông thường.
- Recap 20 ghế có thể có 19 người thắng. Trên mobile, danh sách dài dễ đẩy CTA xuống sâu. Bản cuối thu danh sách đông người dưới nút mở; mọi ghế thắng vẫn do snapshot quyết định và có thể xem đủ.
- Shared cần phân biệt việc ẩn tên khi đang chiếu với phạm vi dữ liệu đã cấp quyền. Dialog chỉ render nhãn theo chế độ hiện tại, backdrop che màn điều hành, và layout vẫn hoạt động khi trình duyệt từ chối fullscreen.
- Fixture 30 đêm có nhiều đoạn trùng dạng. Hiển thị một trang chương mỗi lượt và mở facts theo yêu cầu giúp giữ DOM vừa phải. Thời gian thật giữa các actions và các sự kiện ngoài bàn vẫn chưa được ghi nhận.

## Bằng chứng nghiệm thu

| Tiêu chí | Kết quả | Kiểm tra |
|---|---|---|
| B01 | PASS local | `manual-day-browser.mjs`, `cloudflare-v2.mjs`: host xem preview riêng, player đợi finish commit kể cả khi response bị mất. |
| B02 | PASS local | Unit, host và player E2E. Snapshot sai schema/fact/trường bị loại; UI hiện trạng thái tải lại. |
| B03 | PASS local | Fixture `legacy`, thử nghiệm phòng cũ trên Worker và Browser. |
| B04 | PASS local | Fixture 11 ván, Cupid có ghế thắng đã chết. Unit hòa dùng winner do Role Engine trả để kiểm faction null và danh sách ghế rỗng. |
| B05 | PASS local | Fixture freeze, bảy ghế Double Face, cả hai ruleset và đúng hai lá theo thứ tự. |
| B06 | PASS local | Fixture `identityChanges` đối chiếu vai/phe trước và sau, cùng thông báo khi lịch sử có thể còn thiếu. |
| B07 | PASS local | `lifeCycle` có 2 death, 1 revive và 1 final eliminated; `missing` không có duration. |
| B08 | PASS local | Unit đối chiếu sequence toàn bộ fixture và dựng hai vote hợp lệ cùng ngày; browser mở chương từ highlight. |
| B09 | PASS local | Unit Mystic Seer, Seer, formatter giữ observed verdict. |
| B10 | PASS local | Fixture Vampire/Martyr, API lifecycle, investigation có và thiếu holder. |
| B11 | PASS local | Unit kiểm highlight ổn định, tối đa 3, evidence thuộc chương và dedup. |
| B12 | PASS local | Fixture `missing` không sinh highlight; snapshot lạ fail closed, formatter unknown không hiển thị JSON. |
| B13 | PASS local | Tab trực tiếp, CTA xem kết quả, rematch host, chi tiết lá bài và Escape. |
| B14 | PASS local | 20 ghế chia bốn trang khi trình chiếu, lật từng lá và lật hết. [Shared 1920 px](spec-14b-screenshots/after-shared-1920.png). |
| B15 | PASS local | Shared chỉ chứa dữ liệu công bố, host controls nằm ngoài dialog. API projection và security regression. |
| B16 | PASS local | Browser vào/ra fullscreen khi được cấp, kiểm fallback từ chối, Escape và trả focus. |
| B17 | PASS local | Shared mặc định ghế ẩn tên, bật tên theo yêu cầu, không có mutation từ các thao tác trình bày. |
| B18 | PASS local | Host rematch chủ động quay về sảnh; player giữ bản đã nhận đến khi bấm về ván hiện tại. |
| B19 | PASS local | Browser kiểm refresh sau rematch, mất ghế trong room code tái cấp và browser storage. Scope room tách bằng key. |
| B20 | PASS local | API lifecycle, recovery, replay receipt và reliability fault injection. |
| B21 | PARTIAL | Chromium 360×640, 390×844, 768×1024, 1366×650, 1440×900, 1920×1080, 844×390 và 200% text. TV, screen mirroring và thiết bị vật lý chưa chạy. |
| B22 | PARTIAL | Đo button 44 px, bàn phím, focus/Escape, reduced motion và absence of autoplay. Chưa xác minh với screen reader thật. |
| B23 | PASS local sau polish | Đối chiếu JS gzip, cold/warm, click-to-paint và lật bài được bổ sung ở phần cuối báo cáo. |
| B24 | PASS local | Các suite trên production build local, fixture browser đủ 11 ván và unit có negative cases. |

[Personal 390 px](spec-14b-screenshots/after-personal-390.png) · [Personal 1920 px](spec-14b-screenshots/after-personal-1920.png) · [Shared landscape](spec-14b-screenshots/after-shared-844.png) · [Story 30 đêm](spec-14b-screenshots/after-story-30-nights.png). Baseline có recap Personal, chưa có Shared.

## Số đo và lệnh kiểm thử

- Production local với Node 24.18, Next 16.4.5 và Worker cô lập. Unit `npm test`, TypeScript `npx tsc --noEmit`, production build `npm run build`, `tests/epilogue-browser.mjs`, `tests/chronicle-lifecycle.mjs`, `tests/cloudflare-v2.mjs` với legacy storage fixture và `tests/chronicle-load.mjs 20`.
- Full `npm run test:e2e` trên build release PASS 15/15, exit 0. Browser reliability fault injection đo polling sync 316 ms. Rerun riêng test rematch sau khi ổn định handler và test Worker sau khi sửa fixture chữ ký đều PASS trên cùng build.
- Bàn 20 ghế thực qua API, 30 đêm, 30 phiếu và 63 facts. Snapshot 12.487 byte, player trước finish 875 byte, sau finish 13.403 byte, raw room 39.679 byte. Median 5 GET sau finish 47 ms ở lần chạy release; số cũ của 14A theo report là 57 ms, khác thời điểm và tải. Không dùng chênh lệch đó như SLA.
- Chromium 390×844, fixture 20 ghế và 63 facts qua 30 đêm. Hai lượt đo, mỗi lượt 10 lần chuyển Result/Story, từ click đến hai frame tiếp theo: median 24–27 ms và p95 28–29 ms. JS encoded body toàn player route 230.485 byte, riêng lượng tải thêm từ lobby đến published là 11.032 byte. Sáu chương hiện trên một trang, không mount artwork trong Story. Chưa đo delta trên cold/warm cache khớp nhau giữa hai revision.
- Một lượt xác minh trung gian khởi động Next khi build còn ghi `.next` và gặp lỗi thiếu `preview-props.json`. Build release hoàn thành trước khi server và suites bắt đầu.
- Hai ca test chập chờn được sửa ở fixture. Browser chờ các request intercept đang xử lý xong trước khi gỡ handler. Test chữ ký thay đổi byte đã giải mã để bảo đảm kiểm đúng chữ ký hỏng. Worker và chính sách xác thực giữ nguyên.

## Handoff 14C, 14D và 14E

- **14C:** dùng published snapshot và `storyChapters` làm đầu vào. `events[].id` và sequence giữ nguyên để trỏ evidence. Việc lật lá trong Shared chỉ là state trình bày hiện tại; không biểu thị một sự kiện replay.
- **14D:** đầu vào đủ điều kiện là snapshot server đã công bố và qua validator. Pin hiện nằm trong phiên trang và chỉ giữ một ván. Preview, legacy và bản không hợp lệ đi qua nhánh riêng.
- **14E:** giữ winner seats, nhãn coverage và evidence IDs từ snapshot. Tùy chọn ẩn tên của trình chiếu là state giao diện tạm thời, chưa phải lựa chọn đồng ý xuất dữ liệu.

## Hoàn thiện trình bày từ `6aa051e`

- Audit desktop: `.player-view` giới hạn 620 px bên trong `.wrap` tối đa 1.160 px. Thử ba mức vỏ 1.100/1.200/1.280 px trên bản baseline, lần lượt cho vùng nội dung 1.028/1.128/1.208 px sau padding. Chọn 1.280 px để artwork làng ngày/đêm có đủ chiều ngang và chữ giữ chiều dài dòng hiện tại. Quy tắc từ 1.024 px chỉ khớp khi có Epilogue đã công bố. GameShell, gameplay và Game Master Console vẫn dùng layout cũ.
- Shared giữ sáu ghế mỗi trang, tăng artwork và làm rõ ghế, tên vai, tình trạng sống và kết quả thắng. Khung mảnh và viền người thắng lấy từ ngôn ngữ hình ảnh SPEC-10B. Double Face tiếp tục giữ nguyên hai lá và thứ tự. Khi người xem ẩn tên, giao diện vẫn hiện số ghế. Khi kết quả không có ghế thắng, giao diện không tự gán thua.
- Lật một lá cập nhật nội dung ngay rồi xoay nhẹ mặt trước trong 240 ms bằng CSS. Lật hết hiện cả trang ngay và không chạy hiệu ứng hàng loạt. Lật nhanh dừng hiệu ứng trước đó và không bỏ lượt bấm. Reduced Motion hiện mặt trước trực tiếp.
- Nút “Tóm tắt và ván mới” dẫn tới đúng tab có tóm tắt và đường đi tiếp. Thời lượng dưới một giờ dùng phút/giây, từ một giờ dùng giờ/phút; không có phần thập phân. Formatter lấy locale VI/EN đang chọn và không đổi nguồn thời lượng.
- Highlight Engine giữ nguyên. Các candidate chưa triển khai gồm **Kết quả soi bất ngờ** và **Treo nhầm Tiên tri** vì chưa có đủ bằng chứng về vai hoặc phe tại thời điểm liên quan. **Người cuối cùng còn sống** vẫn chỉ đọc được từ roster cuối. **Chiến thắng đặc biệt** vẫn hiển thị theo winner snapshot ở phần Phán quyết, chưa thành một highlight riêng.
- Nghiệm thu màn hình, trình chiếu trên TV và công nghệ hỗ trợ thật chuyển sang [kế hoạch SPEC-13](spec-13-playtest-plan.md). B21 và B22 vẫn PARTIAL ở phạm vi đó.

### Ảnh và vùng hiển thị

Chiều rộng ảnh Shared là chiều rộng thực của artwork bên trong khung `object-fit: contain`. Hai lượt dùng cùng fixture 20 người; màn landscape dùng Double Face. Test Chromium xác nhận thấy trọn sáu ghế ở 1920×1080 và trọn hàng đầu ba ghế ở 844×390, có thể cuộn tới hàng còn lại.

| Viewport | Personal trước → sau | Artwork Shared trước → sau | Personal | Shared |
|---|---:|---:|---|---|
| 1366×768 | 620 → 1.208 px | 161 → 235 px | [Trước](spec-14b-screenshots/polish-before-personal-1366x768.png) · [Sau](spec-14b-screenshots/polish-after-personal-1366x768.png) | [Trước](spec-14b-screenshots/polish-before-shared-1366x768.png) · [Sau](spec-14b-screenshots/polish-after-shared-1366x768.png) |
| 1440×900 | 620 → 1.208 px | 189 → 327 px | [Trước](spec-14b-screenshots/polish-before-personal-1440x900.png) · [Sau](spec-14b-screenshots/polish-after-personal-1440x900.png) | [Trước](spec-14b-screenshots/polish-before-shared-1440x900.png) · [Sau](spec-14b-screenshots/polish-after-shared-1440x900.png) |
| 1920×1080 | 620 → 1.208 px | 227 → 327 px | [Trước](spec-14b-screenshots/polish-before-personal-1920x1080.png) · [Sau](spec-14b-screenshots/polish-after-personal-1920x1080.png) | [Trước](spec-14b-screenshots/polish-before-shared-1920x1080.png) · [Sau](spec-14b-screenshots/polish-after-shared-1920x1080.png) |
| 360×640 | 336 → 336 px | 134 → 134 px | [Sau](spec-14b-screenshots/polish-after-personal-360x640.png) | [Sau](spec-14b-screenshots/polish-after-shared-360x640.png) |
| 390×844 | 364 → 364 px | 158 → 161 px | [Sau](spec-14b-screenshots/polish-after-personal-390x844.png) | [Sau](spec-14b-screenshots/polish-after-shared-390x844.png) |
| 844×390 Double Face | 620 → 620 px | 105 → 121 px | [Sau](spec-14b-screenshots/polish-after-personal-844x390.png) | [Sau](spec-14b-screenshots/polish-after-shared-844x390.png) |

### B23 · Đo đối chiếu trên hai production build local

`tests/epilogue-performance.mjs` dùng Chromium 1440×900 và fixture 20 ghế, 30 đêm, 63 facts. Cùng kịch bản trên `6aa051e` và revision hoàn thiện. Mỗi build chạy năm context mới, mỗi context đo một lần cold và một lần reload warm. Fixture đưa vào qua fetch mock để giữ nguyên cache HTTP cho các chunk. Gzip cấp 9 của tổng các URL JS quan sát được đo riêng với bytes thực trên đường truyền. Click-to-paint tính từ click đến hai frame tiếp theo. Mỗi build có 10 mẫu đổi chương, 5 mẫu lật một lá và 5 mẫu lật hết.

| Chỉ số | Baseline | Hoàn thiện |
|---|---:|---:|
| JS gzip toàn luồng lobby/recap được quan sát | 261.126 B | 259.243 B |
| JS cold, median / p95 | 246.386 / 266.345 B | 264.155 / 264.155 B |
| JS warm, median / p95 | 0 / 12.301 B | 0 / 0 B |
| Đổi chương, median / p95 | 27 / 28 ms | 19 / 27 ms |
| Lật một lá, median / p95 | 23 / 33 ms | 30 / 32 ms |
| Lật hết, median / p95 | 26 / 27 ms | 25 / 26 ms |

Số chunk quan sát có dao động giữa lượt chạy. Một lượt baseline khác ghi 15 chunk, gzip 258.888 B, so với 15 chunk và 259.243 B trên build cuối. Chênh lệch gzip quan sát vẫn dưới 20 KiB và p95 thao tác dưới 100 ms trong fixture local. Browser regression cũng đo 11.207 B JS tải thêm khi chuyển lobby → Epilogue, 28/29 ms median/p95 khi đổi chương. B23 **PASS local** cho phép đo đối chiếu bổ sung. Các số này không đại diện mạng hoặc TV thật.

### Regression trên build hoàn thiện

- `npm test`, `npx tsc --noEmit`, `npm run build`, `node tests/epilogue-browser.mjs` và Worker integration local đều PASS. Kiểm đủ 11 fixture, lật 240 ms, bấm liên tiếp, Reveal All tức thì, Reduced Motion, nhãn VI/EN, thứ tự Double Face, chiều rộng desktop, landscape và mặc định ẩn tên.
- Full `npm run test:e2e` trên production build hoàn thiện PASS 15/15, exit 0. Browser reliability fault injection đo đồng bộ polling 2.156 ms. Card Inspection và Game Master Console qua regression hiện có.
- Mẫu Double Face 844×390 ban đầu còn cắt dòng thắng/thua ở cuối hàng đầu. Sau khi gom điều khiển và đặt trạng thái ghế trên một hàng khi có chỗ, kiểm tra kích thước trong Chromium xác nhận thấy đủ hàng đầu. Tỷ lệ và khả năng đọc ở TV thật vẫn thuộc SPEC-13.
