# SPEC-12 · Game Master Console

**OPEN · 15/18 PASS.** UX13, UX14 và UX15 chờ [nghiệm thu thực địa SPEC-13](spec-13-playtest-plan.md). Bản source 14/12/2026 là baseline đã chốt. Xem [kết quả trên bản tinh chỉnh cuối](#nghiệm-thu-bản-tinh-chỉnh-cuối--2026-12-14).

## Thử hai bố cục

Hai bố cục dùng cùng dữ liệu, artwork, bảng ghế và bộ xử lý lệnh. A thu lịch gọi, B mở cả lịch ngay phía trên vai. Quản trò có thể chuyển giữa hai cách xem. Chọn A làm mặc định trên điện thoại vì ghế cuối gần nút hoàn tất hơn ở bàn đông.

| Viewport và bố cục | 7 ghế | 15 ghế | 20 ghế |
|---|---:|---:|---:|
| 390×844 trước SPEC-12 | 376 | 555 | 1506 |
| 390×844 A | 0 | 0 | 902 |
| 390×844 B | 0 | 825 | 1003 |
| 360×640 A | 0 | 864 | 1044 |
| 360×640 B | 274 | 967 | 1144 |

Đơn vị là CSS pixel. `node tests/console-reach.mjs <thư-mục-ảnh>` mở lượt Tiên tri, đặt đầu console ở mép viewport, chọn ghế hợp lệ cuối cùng rồi nhấn Hoàn tất. Tổng trị tuyệt đối của hai thay đổi scrollY đo việc trình duyệt phải đưa nút vào vùng bấm. Cả hai thao tác đã có ở baseline. Tên trùng “An” làm nổi bật nhu cầu hiển thị số ghế. Chiều cao HUD sticky có thể che danh tính vai khi console được cuộn sát mép trên. Các số này không đo chuyển động ngón tay hay thời gian nhìn màn hình tại bàn.

Ảnh thật ở [trước](spec-12-screenshots/before), [sau](spec-12-screenshots/after) và [lịch mở](spec-12-screenshots/expanded). Dùng `--expanded` và `--narrow` để tái hiện hai biến thể. Test browser có tùy chọn `WEREWOLF_CONSOLE_MATRIX=1` cùng `WEREWOLF_CONSOLE_SCREENSHOTS` để chụp theo viewport.

## Phạm vi kiểm chứng

| Tiêu chí | Bằng chứng và giới hạn |
|---|---|
| UX01 | Tiên tri 2 chạm, 2 POST. Bảo vệ có direct record và finish trong manual-console-browser. |
| UX02, UX03, UX05 | Browser đã chạy nhận mặt Sói, hai bình Phù thủy, hết bình, gọi giả và xác nhận. Unit kiểm lịch và eligibility. |
| UX04, UX06 | Unit kiểm correction, thứ tự nhiều mục tiêu và dependent review. UI bỏ lựa chọn tạm khi revision đổi. Cần walkthrough nhiều mục tiêu rồi chuyển quyền giữa chừng. |
| UX07, UX08 | Browser đã chạy biểu quyết, Hunter, xem trước, từ chối publish giả lập rồi thử lại thành công. Bản xem trước vẫn ràng buộc revision và đêm. |
| UX09, UX10 | API replay, token rotation, stale revision và mất phản hồi đã qua. Xem kết quả browser bên dưới. |
| UX11 | Browser tải lại sau khi ghi và xem trước. Rematch có trong E2E. Cần đối chiếu local picks sau đổi tab và xoay màn hình giữa lượt. |
| UX12, UX13 | Đã đo riêng bàn 7/15/20. Test console có kiểm tràn ngang. Chưa đo đầy đủ quãng cuộn của từng kỹ năng. |
| UX14, UX15 | Kiểm khóa dịch bằng unit, Chromium VI/EN và reduced motion. Còn walkthrough tên dài, bàn phím ảo, screen reader, 200% text và safe area trên thiết bị thật. |
| UX16 | Security API kiểm projection. Manual-console-browser kiểm host draft và phản hồi riêng. |
| UX17 | Phép đo lặp có thể chạy bằng `--perf`. Dùng 5 browser context mới và 5 phòng 7 ghế. Dev build có tải HMR. |
| UX18 | E2E đã chạy hai biến thể Double Face, phân vai, Hunter, recap và rematch. |

### Trạng thái từng tiêu chí

`PASS` chỉ áp dụng khi toàn bộ phần có thể kiểm tự động của tiêu chí đã chạy. `NOT RUN` nghĩa là vẫn còn trường hợp bắt buộc chưa được kiểm, dù hàng tương ứng ở bảng trên có kết quả một phần.

| Tiêu chí | Trạng thái | Việc còn thiếu nếu có |
|---|---|---|
| UX01 | PASS | — |
| UX02 | PASS | — |
| UX03 | PASS | — |
| UX04 | NOT RUN | Walkthrough chọn nhiều mục tiêu, đổi quyền và double tap giữa chừng. |
| UX05 | PASS | — |
| UX06 | PASS | — |
| UX07 | PASS | — |
| UX08 | PASS | — |
| UX09 | PASS | — |
| UX10 | PASS | — |
| UX11 | NOT RUN | Chuyển tab, xoay màn hình ngay lúc còn lựa chọn cục bộ. |
| UX12 | NOT RUN | Đo tương tác ghế ở bàn 3 và 9 người theo giới hạn bộ bài. |
| UX13 | NOT RUN | Bàn phím ảo và safe area trên thiết bị thật. |
| UX14 | NOT RUN | Tên dài, 200% text trên thiết bị thật. |
| UX15 | NOT RUN | Screen reader và thứ tự focus trên thiết bị thật. |
| UX16 | NOT RUN | Rà raw WS payload và DOM cho đủ mọi trạng thái correction. |
| UX17 | NOT RUN | Đo latency trên production build cô lập tải. |
| UX18 | PASS | — |

## Kiểm tra và rủi ro

Baseline unit, TypeScript và production build qua. Baseline E2E bằng next start trả HTTP 500 khi tạo phòng vì thiếu backend production. Việc đo baseline sau đó dùng source của commit gốc trong checkout thử nghiệm với backend bộ nhớ.

Sau chỉnh sửa, `npm test`, `npx tsc --noEmit -p .` và `npm run build` qua; chạy lại cả ba sau chỉnh sửa cuối về kết quả cũ. `node tests/manual-console-browser.mjs` qua ở 360/390/768/1280/1440, VI/EN, Phù thủy, Hunter, gọi giả, mất phản hồi, tab cũ và 20 ghế. Bộ `npm run test:e2e` đã qua 14 suite trên Next dev/bộ nhớ ở lượt kiểm trước chỉnh sửa kết quả cũ; lượt đầu dừng ở deck-browser khi đang đồng bộ source vào dev server. Browser test riêng xác minh lỗi publish bằng phản hồi 400 rồi thử lại. `node tests/cloudflare-v2.mjs` qua trên Worker local. Tiến trình điều hành và các lệnh ghi vẫn dùng projection và callback cũ. Graphify chỉ ra NightConsole, ActiveRole và ConsoleTargets cùng module. Dock tách phần hiển thị hành động, giữ lựa chọn trong ActiveRole.

Không thể chạy E2E với `next start` tại workspace vì biến cấu hình Redis production chưa được cung cấp; API tạo phòng trả 500. Kết quả E2E nêu trên dùng checkout thử nghiệm, backend bộ nhớ và dev server local. Chưa chạy `npm run test:limits` vì suite yêu cầu server riêng với cấu hình giới hạn và cửa sổ limiter mới.

Chưa có walkthrough với quản trò mới và quản trò quen. Chưa có chứng cứ thực địa cho mục tiêu giảm thời gian nhìn điện thoại. SPEC-09 và SPEC-11 giữ trạng thái riêng.

## Số đo bổ sung

5 lượt trước và 5 lượt sau trên cùng dev server webpack ở 390×844. Median [min–max]. Khoảng “phản hồi → feedback” tính tới khi Playwright quan sát được chữ Báo cho người chơi, có gồm độ trễ của công cụ kiểm thử.

| Chỉ số | Trước | Sau |
|---|---:|---:|
| Phản hồi → feedback (ms) | 57 [45–60] | 55 [55–66] |
| POST record đến byte đầu (ms) | 9 [8–13] | 11 [9–69] |
| JS transfer (bytes) | 4.092.119 | 4.094.981 |
| POST mỗi lượt record + acknowledge | 2 | 2 |

Latency POST tăng 2 ms ở median, có một lượt 69 ms; cần kiểm tra lại trên build production cô lập tải trước khi quy nguyên nhân cho UI. JS transfer tăng 0,07%. Phép đo load backend bộ nhớ với 20 client đạt 20/20 trong 5 s cả khi có sự kiện online (p95 1591 ms) và hồi phục sau chuỗi 503 (p95 2762 ms). 70 mutation có p50 15 ms, p95 29 ms.

Đã chụp đêm, ngày, review và bàn 20 ghế trước/sau ở 360×640, 390×844, 412×915, 768×1024, 1280×720, 1440×900 và landscape 844×390. Trình duyệt kiểm overflow ngang tại từng ảnh. Ca mất phản hồi, hai tab, mất quyền, recovery và transfer PASS trên bộ nhớ. Test recovery có phủ VI/EN ở 360/390 và desktop.

## Quyết định và phát hiện ngoài dự kiến

- Giữ timeline đầy đủ trong nút mở lịch; mặc định thu gọn trên mobile để giảm quãng cuộn. Không đổi thứ tự gọi từ Role Engine.
- Đưa trạng thái lượt và xác nhận vào dock cuối viewport. Ghi kết quả và chuyển lượt vẫn là hai hành động riêng.
- Bảng ghế hiển thị số ghế, tên và trạng thái sống. Trùng tên “An” trong fixture cho thấy tên riêng không đủ để phân biệt mục tiêu.
- Kết quả phản hồi của lượt `needs-review` được thu vào mục “Kết quả cũ”; ghế cũ không còn được tô như lựa chọn hiện tại. Điều này tránh đọc nhầm sau hiệu ứng dây chuyền.
- Lỗi publish giả lập 400 làm lộ việc preview cũ bị xóa dù server chưa nhận publish. Đã giữ preview cho tới khi state có thẩm quyền thay đổi và xác minh retry.
- Ở màn 360×640 và bàn đông, vùng HUD sticky có thể che một phần danh tính vai khi cuộn sát mép. Số đo scroll không chứng minh được thời gian quản trò nhìn điện thoại giảm; cần quan sát người dùng thực tế.

## Nghiệm thu bản tinh chỉnh cuối · 2026-12-14

**OPEN.** Bản kiểm là working tree trên HEAD `30395b0`. Các bảng trước mục này là lịch sử thiết kế và đo thử. Dùng bảng dưới đây để đọc trạng thái hiện tại.

- Chiều cao HUD được đo khi thay đổi kích thước để căn vị trí cuộn của console. Action Dock giữ tên vai và trạng thái quyết định trên một hàng. Tên có thể rút gọn trên hàng này khi thiếu chỗ. Tên đầy đủ có trong thẻ vai và nhãn trợ năng của dock.
- Ở 360×640, bàn 15 và 20 ghế có 4 cột. Vùng chạm nhỏ nhất đo được khoảng 79×73 CSS px. Dock cao khoảng 96 px. Phép đo trong vòng tinh chỉnh cho bàn 15 ghế khoảng 860 px cuộn so với 864 px trước đó, và bàn 20 ghế khoảng 937 px so với 1.044 px. Đây là phép đo Chromium với fixture. Bàn 15 ghế vẫn cần cuộn.
- Ma trận ảnh cuối có 36 ảnh. Xem [ảnh final](spec-12-screenshots/final) và [ảnh trước](spec-12-screenshots/before). Mở gói evidence cùng thư mục với source để khôi phục các đường dẫn ảnh.
- Bản vá [SPEC-10B](spec-10b-verification.md) sửa cách chia chiều rộng hai cột của cửa sổ xem thẻ. Bộ test browser kiểm cột thông tin nằm trong padding của cửa sổ.

| Tiêu chí | Trạng thái | Bằng chứng hoặc phần còn thiếu |
|---|---|---|
| UX01 | PASS | Tiên tri và Bảo vệ ghi nhận và hoàn tất riêng. Tiên tri 2 chạm, 2 POST. |
| UX02 | PASS | Kiểm lịch gọi và lượt nhận mặt Sói. |
| UX03 | PASS | Hai bình, giữ bình trong draft, hoàn tác và hết bình. |
| UX04 | PASS | Cupid theo thứ tự, Bỏ bùa 1 hoặc 2 mục tiêu, bấm lặp một ghế, đổi kỹ năng Sói và chuyển quyền giữa lúc chọn. |
| UX05 | PASS | Gọi giả, hết kỹ năng và trường hợp người giữ vai đã chết trong unit/browser. |
| UX06 | PASS | Yêu cầu lý do sửa, đánh dấu lượt phụ thuộc và tách phản hồi cũ khỏi phản hồi hiện tại. |
| UX07 | PASS | Biểu quyết, lượt hai trong manual day và gián đoạn Hunter. |
| UX08 | PASS | Xem trước, tải lại, lỗi publish 400 giả lập và thử lại. |
| UX09 | PASS | Mất mạng, 503 và mất phản hồi, không ghi trùng. |
| UX10 | PASS | Hai tab, recovery, transfer và thu hồi quyền cũ. |
| UX11 | PASS | Lựa chọn chưa lưu cách ly theo tab, giữ khi đổi viewport, bỏ khi reload hoặc đổi quyền. Rematch được kiểm trong E2E. |
| UX12 | PASS | Bàn 3/7/9/15/20 ở 360×640, kiểm vùng chạm tối thiểu 44 px và tràn ngang. Double Face có suite riêng cho các cỡ hợp lệ. |
| UX13 | NOT RUN | Chromium đã kiểm các viewport yêu cầu, landscape và viewport thấp mô phỏng bàn phím. Bàn phím ảo và safe area trên thiết bị thật chuyển SPEC-13. |
| UX14 | NOT RUN | Chromium đã kiểm VI/EN, tên dài, tên trùng và cỡ chữ gốc 200%. Text scaling và khả năng đọc trên thiết bị thật chuyển SPEC-13. |
| UX15 | NOT RUN | Đã kiểm Tab, Shift+Tab, Enter, cây trợ năng, vùng báo kết quả, reduced motion và Escape trong modal SPEC-10B. VoiceOver/TalkBack thật chuyển SPEC-13. |
| UX16 | PASS | Kiểm projection và quyền truy cập bằng security/recovery suites. Ca sửa lượt Sói đã xác nhận kiểm cùng lúc API người chơi, DOM và WebSocket trên Worker local. |
| UX17 | PASS | Đo 5 lượt mỗi bản trên production build local với Worker và cấu hình limiter giống nhau. Xem số đo bên dưới. |
| UX18 | PASS | Classic, Expanded, hai kiểu Double Face, recap và rematch trong các suite E2E. |

### So sánh production build local

Bản trước tinh chỉnh lấy từ ZIP SPEC-12 ngày 11/12. Hai bản dùng Next production build, Worker local, Chromium ở 390×844, fixture Tiên tri 7 ghế, context mới mỗi lượt và cùng ngưỡng tạo phòng cho phép đo. Số liệu là median [min–max] của 5 lượt mỗi bản.

| Chỉ số | Trước tinh chỉnh | Sau tinh chỉnh |
|---|---:|---:|
| Phản hồi HTTP tới lúc thấy kết quả (ms) | 55 [52–109] | 53 [34–66] |
| POST record tới byte đầu (ms) | 52 [40–205] | 43 [34–78] |
| JS transfer (bytes) | 281.915 [248.858–281.915] | 282.071 [249.014–282.071] |
| Chạm / POST | 2 / 2 | 2 / 2 |
| Quãng cuộn (CSS px) | 0 | 0 |

JS transfer tăng 156 byte ở median, khoảng 0,055%. Hai dải latency có phần giao nhau. Phép đo này dùng để so sánh hai bản trong cùng môi trường local.

### Hồi quy SPEC-11 và giới hạn

- `npm test`, `npx tsc --noEmit -p .` và `npm run build` đã PASS trên mã ứng dụng cuối.
- Trên production build local nối Worker, `security-api.mjs`, `recovery-api.mjs`, `reliability-api.mjs`, `spec12-acceptance-browser.mjs` và `cloudflare-v2.mjs` đã PASS ở các lượt chạy riêng. Suite SPEC-12 có ca đổi kỹ năng Sói chạy lại riêng và PASS.
- `cloudflare-v2.mjs` chạy lại ngày 14/12 với tình huống ghi quyết định Sói, xác nhận rồi sửa. Quản trò thấy lịch sử sửa. Player API giữ nguyên projection, DOM không chứa lý do sửa hoặc token quản trò, và socket của người chơi không có frame từ chuỗi thao tác riêng.
- Load 20 client trên Worker local đạt 20/20 đồng bộ trong 5 giây khi có sự kiện online và khi hồi phục sau 15 giây 503. Hai p95 là 392 ms và 1.371 ms. Có 70 mutation với p50 63 ms, p95 85 ms.
- Full `npm run test:e2e` trên bản cuối với `npm run dev -- --webpack` và backend bộ nhớ đã PASS 15/15, exit 0, ngày 14/12. Có cả assertion đổi kỹ năng. Reliability browser đo polling sync 927 ms. Hai lượt Turbopack dev trước đó dừng ở `site.mjs` vì điều hướng bị hủy và trang chủ chưa có `h1` tại lúc kiểm.
- Vòng full E2E production local đã qua bốn suite API rồi dừng ở `site.mjs:59` khi chờ nút “Tôi đã lưu mã”. Vòng này chưa đạt. Các suite managed chạy riêng được liệt kê ở trên.
- NOT RUN cho kiểm thử limiter ngưỡng thấp và trường hợp transfer hết hạn bằng TTL rút ngắn. Môi trường production thật nằm ngoài lượt kiểm này.
- Kiểm thử với người điều hành mới, người có kinh nghiệm và thiết bị thật vẫn NOT RUN. Xem [kế hoạch SPEC-13](spec-13-playtest-plan.md). Các điểm nối cho phần tiếp theo nằm trong [handoff SPEC-14A](spec-14a-handoff.md).

### Đóng gói

Chạy `pwsh -File scripts/package-source.ps1 -Label SPEC-12-20261214` từ thư mục dự án. Script tạo hai ZIP bên cạnh thư mục dự án. Gói evidence giữ nguyên đường dẫn ảnh kiểm thử. Script lọc metadata Git, Wrangler, cơ sở dữ liệu, cache, dependency, build output và file môi trường khi duyệt từng thư mục. Dữ liệu gốc được giữ tại chỗ.

## Kiểm tra kỹ thuật sau design freeze

- Chuỗi E2E trên production build local với quota mặc định dừng ở `recovery-api.mjs`, trước `site.mjs`. HTTP trả 429 ở lần dùng lại mã. Log server ghi `action=recoverHost`, `limited=recovery`.
- Tiếp tục probe trên cùng cửa sổ quota đã dùng của Worker local, POST tạo phòng trả 429 với `Retry-After: 546`. Browser `site.mjs` tái hiện HTTP 429 với `Retry-After: 538`. Server ghi `action=create`, `limited=create`. Thí nghiệm xác nhận cách quota tạo phòng làm mất bước hiển thị mã. Log lịch sử của lần timeout ngày 14/12 thiếu response tương ứng nên không quy nguyên nhân hồi tố.
- `tests/site.mjs` kiểm HTTP status và sự có mặt của mã trong response trước khi đợi panel. Assertion không in mã khôi phục hoặc token.
- `npm run test:limits` PASS với quota tạo phòng, dò phòng, chọn ghế và khôi phục thấp trên server dev cô lập. Kiểm `Retry-After`, `no-store`, header giả và lobby 20 thiết bị.
- `node tests/recovery-api.mjs` PASS với `WEREWOLF_TRANSFER_TTL_MS=1500` trên dev cô lập. Mã hết hạn biến mất khỏi host view, claim trả 403, và token quản trò cũ vẫn hợp lệ.
- `node tests/card-inspection-browser.mjs` PASS với assertion về `transform: none` khi hover ở reduced motion. Đây là thay đổi CSS duy nhất sau design freeze.
- Full `npm run test:e2e` trên production build local PASS 15/15, exit 0. Lượt này dùng `WEREWOLF_TEST_URL=http://127.0.0.1:3267` và Worker local ở `8788`. `next start` nhận quota fixture 10.000 riêng cho `create`, `lookupMiss`, `recovery`, `recoveryRoom`, `recoveryIp`. Cửa sổ lần lượt 600, 60, 900, 900 và 900 giây. `site.mjs` PASS sau khi POST tạo phòng trả 200 và UI xác nhận mã. Reliability browser đo polling sync 820 ms. Quota này chỉ dùng trong lượt regression local.
