# SPEC-14D · The Forgotten Tales — nghiệm thu

**OPEN.** Baseline `ad3a002` là bản visual polish SPEC-14C. Gate Redis mixed-version và rollback của SPEC-14A vẫn áp dụng. Chạy trên Windows, Node 24.18, Next 16.4.5 và Chromium của Playwright, với dữ liệu tổng hợp. Dùng worktree riêng để giữ index và nội dung đang mở ở workspace chính.

## Audit và thiết kế

- Đọc SPEC-06, 11, 12, 14A/B/C/D, data contract và verification liên quan. Graphify đã dựng lại graph trong worktree (1.878 nút, 4.677 cạnh) và xác nhận Replay đọc `buildReplayModel` và `isPublishedChronicle`. Room API đã phân biệt kết quả của host có thẩm quyền, ghế có token, và preview. Replay, Chronicle V1, Highlight Engine, Room API và gameplay giữ nguyên.
- Viewer có ba ngữ cảnh `live`, `pinned` và `local`. Nút lưu chỉ có trong Epilogue cá nhân của kết quả V1 đã công bố. Đồng ý lưu sau khi đã chụp snapshot tại lúc mở dialog. Thư viện tái sử dụng Epilogue/Replay, URL chỉ chứa UUID cục bộ và lựa chọn chapter ban đầu. Tab trình chiếu giữ nhãn dữ liệu nhập.
- Thư viện có nền khắc gỗ từ artwork làng đêm, bố cục editorial, lưới 3/2/1 cột, VI/EN và ghế tên dài. Route `/archive` có metadata noindex. Có lối vào ở `/play` và footer.

## Lưu trữ, migration và giới hạn

- IndexedDB `werewolf-archive` DB version 1, store `entries` chứa metadata/summary với index `gameId` duy nhất, `snapshots` chứa payload theo UUID cục bộ và `settings` chứa generation. Thư viện đọc riêng metadata, chỉ mở payload khi xem, so trùng, xuất hoặc ghi. Mọi sửa đổi snapshot và metadata liên quan đi qua transaction nguyên tử và trả kết quả khi transaction complete. BroadcastChannel dùng thông báo vô danh, có refresh khi focus hoặc tab hiện lại.
- Bản ghi bất biến theo gameId. Bản trùng dùng canonical JSON đã bỏ tên roster, giữ nội dung đã lưu và metadata. Khác publicRevision hoặc facts trả conflict. Xóa toàn bộ tăng generation để import preview cũ không hồi sinh dữ liệu. Trường hợp dữ liệu hỏng được báo lỗi và có thể xóa thủ công trong thư viện.
- DB, archive record và JSON backup có version riêng. Chỉ nâng cấp từ DB chưa tồn tại lên V1. Đóng kết nối khi versionchange, hiển thị lỗi khi upgrade bị chặn hoặc version mới hơn. Chính sách migration tiếp theo là chuyển đổi có kiểm tra và giữ bản cũ khi thất bại. Không xóa dữ liệu để sửa migration.
- JSON backup tối đa 25 MiB, 200 mục, 8 MiB/snapshot, sâu 24 mức và tối đa một triệu nút. Validator Chronicle kiểm tra nội dung và giới hạn 10.000 event. Preview kiểm tra số mục hợp lệ, trùng, xung đột và không hợp lệ. Commit so lại kho hiện tại, chỉ lưu mục được chọn và đủ điều kiện. Bản xuất quá giới hạn trả lỗi kèm lựa chọn xuất từng ván.
- Tên hiển thị roster mặc định bỏ khi lưu, nhập và xuất. Tiêu đề tự đặt mặc định bỏ khi xuất. Các trường text đã công bố hoặc nhập có thể mang thông tin cá nhân. Bản lưu phụ thuộc hồ sơ/origin và file JSON không được mã hóa. Có thể dùng chức năng đang mở khi offline, còn khởi động offline phụ thuộc cache trang, chunk và artwork.

## Ma trận nghiệm thu

| ID | Trạng thái | Bằng chứng trên local |
|---|---|---|
| D01 | PASS local | Host và player dùng API phòng thật. Host lưu bản giữ tên và đối chiếu payload chính xác. |
| D02 | PASS local | Host preview thiếu nút lưu, player chưa có snapshot trong API. Unit từ chối legacy, preview, version lạ và extra field. |
| D03 | PASS local | Browser kiểm mặc định bỏ tên, chọn giữ tên và trạng thái sau commit. |
| D04 | PASS local | IndexedDB còn dữ liệu qua reload, tab mới đọc cùng kho. |
| D05 | PASS local | Player mở xác nhận, host rematch, dialog lưu đúng UUID và event cũ. |
| D06 | PASS local | Unit kiểm thứ tự key, so theo gameId/publicRevision. UI preview chia duplicate/conflict và giữ bản hiện có. |
| D07 | PASS local | Hai tab cùng xác nhận một ván, chỉ một cặp row/payload; lỗi quota ở lần ghi payload hủy luôn row. |
| D08 | PASS local | Mô phỏng QuotaExceededError, bắt abort, kho vắng và DB version mới. Quota không tạo row/payload và UI hiển thị nguyên nhân. |
| D09 | PASS local | Summary, tìm kiếm không dấu, lọc, sắp xếp, phân trang 20 và trạng thái trống. |
| D10 | PASS local | Đổi tiêu đề và yêu thích chỉ cập nhật entries; tên có markup hiển thị literal. |
| D11 | PASS local | Reopen Replay từ thư viện, vắng thao tác điều hành/rematch, kiểm bộ đếm room API. |
| D12 | PASS local | Mười fixture được chấp nhận; legacy bị từ chối. |
| D13 | PASS local | Xóa kho có xác nhận, cả hai store rỗng, preview ở tab khác không khôi phục mục. |
| D14 | PASS local | Tải backup JSON mặc định bỏ tên và tiêu đề. Không có auth field hoặc provenance do file ghi. |
| D15 | PASS local | Kiểm roundtrip contract, UI nhập và tạo nhãn chưa xác minh. |
| D16 | PASS local | Kiểm giới hạn độ sâu, số mục, version, date, prototype keys, malformed JSON và extra field. Giới hạn file byte chạy cả trước file read và khi parse. |
| D17 | PASS local | Preview trùng/xung đột/invalid, hủy không ghi, xác nhận trong transaction. |
| D18 | PASS local | Bản nhập giữ nhãn ở viewer/Shared. File có field giả source bị từ chối. |
| D19 | PARTIAL | Kiểm payload lỗi, version không hỗ trợ và IndexedDB upgrade bị chặn giữa tab giữ V1 và writer mở V2 trên Chromium. Adapter di chuyển dữ liệu và ma trận thiết bị thật vẫn chờ khi có schema mới. |
| D20 | PASS local | React render chữ literal; route chỉ dùng UUID cục bộ, không có Room API đọc lịch sử. Shared dùng cơ chế giấu tên mặc định. |
| D21 | PARTIAL | Chromium hỗ trợ VI/EN, desktop/mobile, tab và zoom chữ. TV, thiết bị thật và screen reader chờ SPEC-13. |
| D22 | PARTIAL | Replay đang mở tua được khi offline. Khởi động lạnh offline và eviction thật chưa nghiệm thu. |
| D23 | PARTIAL | Có phép đo cold/warm, save thường, Replay 20 ghế/30 đêm, 200 mục và 10.000 event. Lượt mở Replay lạnh có p95 219 ms từ lúc bấm đến khi thấy heading. Thiết bị thật và cache trình duyệt khác chờ nghiệm thu. |
| D24 | PASS local | Full E2E 17/17 cùng build cuối, gồm API security, recovery, reliability, Replay, Archive. Chronicle API và Epilogue browser cũng chạy riêng. Gate release 14A vẫn độc lập. |

## Ảnh

[Trang trống](spec-14d-screenshots/archive-empty-mobile.png) · [Lưu ván](spec-14d-screenshots/archive-save-mobile.png) · [Preview và conflict](spec-14d-screenshots/archive-import-preview-mobile.png) · [Replay từ thư viện](spec-14d-screenshots/archive-viewer-desktop.png) · [Thư viện desktop](spec-14d-screenshots/archive-library-desktop.png) · [Mobile VI](spec-14d-screenshots/archive-library-vi-mobile.png) · [Lỗi quota](spec-14d-screenshots/archive-quota-mobile.png).

## Lệnh đã xác nhận

- `npm test` baseline ở `ad3a002` qua 12 suite. Bản triển khai qua 13 suite, gồm Archive unit.
- `npx tsc --noEmit` và `npm run build -- --webpack` thoát 0. Production build tạo route `/archive` dạng static shell.
- `node tests/archive-browser.mjs`, `node tests/epilogue-browser.mjs`, `node tests/chronicle-lifecycle.mjs` và `node tests/pages-browser.mjs` qua trên build production local.
- `npm run test:e2e` tuần tự tại `127.0.0.1:3288` thoát 0, **17/17 suite**. Polling khôi phục đồng bộ trong **827 ms** ở ca lỗi giả lập. Lượt production giữ TTL thực nên bỏ qua ca transfer token với TTL test ngắn. Replay kiểm lại 11 fixture và Archive kiểm lại 10 bản công bố, legacy, quota và stress.

## Hiệu năng

- Hai production build webpack cùng máy, Chromium 1440×900, ba context lạnh cho mỗi đường dẫn. Sau khi tắt prefetch link Archive, tổng JS nén quan sát được ở `/play` là **243.679 → 245.544 B** (+1.865 B), ở màn player đang chờ là **220.479 → 221.777 B** (+1.298 B). Cả hai giữ nguyên số script tải lạnh lần lượt 21 và 12. Reload ấm ở `/play` truyền 0 B JS ở cả hai bản. Màn player dùng cùng response lobby mock; Playwright route interception làm mất HTTP cache ở ca này, nên chỉ ghi cold.
- Chromium ở 360×640: xác nhận import tới UI báo xong với 200 ván mất **962 ms**. Mở Replay 10.000 event mất **279 ms** từ lúc bấm tới heading hiện. Năm lượt tải lại danh sách 200 mục, đo từ IDB open success tới khi thấy thẻ đầu, có median **53 ms**, p95 **69 ms**. Màn danh sách dựng 20 thẻ mỗi trang. Lượt full E2E đo lần lượt **727 ms**, **248 ms**, median **38 ms** và p95 **44 ms**. Chưa đo thư viện lớn hơn.
- Mẫu 20 ghế/30 đêm, 62 event, bảy context Chrome lạnh ở 390×844. Xác nhận lưu tới trạng thái đã lưu có median **61 ms**, p95 **75 ms**. Chọn tab Replay trong viewer đã mở tới khi thấy heading có median **195 ms**, p95 **219 ms** và bao gồm tải chunk Replay. Biên đo này khác mốc sau đọc IDB của target 200 ms.
- Epilogue 20 ghế/30 đêm qua trên cùng build. Ảnh và phép đo dùng fixture tổng hợp. Ca stress chỉ đo Archive và Replay trên thiết bị thử, không xác nhận giới hạn room payload phía Worker.

## Handoff cho SPEC-14E

- `readArchive(id)` trả null hoặc `{ entry, snapshot }` đã đọc và xác thực. `listArchive()` trả metadata và danh sách khóa hỏng. `entry.source` là `saved-from-game` hoặc `imported-unverified`. Import luôn mang trạng thái chưa xác minh. Đây là nguồn gốc thao tác ghi cục bộ, không phải chữ ký xác thực.
- Danh mục metadata gồm version cục bộ, UUID, gameId/publicRevision, mốc lưu/sửa, title, favorite, nameMode, source và summary suy từ snapshot. Snapshot lưu kiểu PublishedChronicleV1. Giữ cờ provenance khi dựng hình ở SPEC-14E, chọn bỏ tên mặc định, đồng thời xử lý tiêu đề và chữ đã công bố như dữ liệu riêng tư.
- Unknown–Unknown đã phát hiện khi kiểm thử gồm ô ở mức chữ 200% nở do min-content và lỗi quota giữa hai lần ghi store. Dùng track grid minmax(0, 1fr), nút cho phép xuống dòng, và xác nhận hai store cùng rollback. Webpack build vẫn phục vụ direct deck HTML đúng, nhưng client navigation từng nhận RSC route cache của tiến trình local cũ và đòi một chunk đã mất. Dừng cả hai tiến trình của worktree và chuyển cache cũ ra ngoài. Client navigation và toàn bộ suite trang nội dung qua trên server sạch. Một lượt tiếp theo ghi nhận `updateDeck` trả HTTP 409 khi môi trường test chạy đồng thời với phép đo, khiến deck browser hết thời gian chờ. Ca đó qua khi chạy riêng và ở lượt E2E tuần tự. Một file có thể chứa tên ngoài roster dù người dùng bỏ tên. Chỉ ưu tiên tối thiểu hóa trường roster.

## Visual polish và kiểm định cuối từ 2e2843d

- Thẻ dùng bìa làng ngày cho Dân làng thắng và làng đêm cho các kết quả còn lại. Artwork là hình trang trí, giữ nguyên timeline và ghi nhận của từng ván. Hồi kết, Replay và Yêu thích nằm ở lớp thao tác chính. Đổi tiêu đề, xuất JSON và xóa nằm trong menu ngữ cảnh, hỗ trợ bàn phím và Escape. Có bộ lọc chỉ xem ván yêu thích. Dòng nhãn chưa xác minh có chỗ riêng trong thẻ.
- `ArchiveSave` kiểm tra bản lưu bằng gameId, publicRevision và nội dung Chronicle tương thích. `watchArchive` kích hoạt đọc lại và loại bỏ link cũ khi bản ghi mất. Component được định danh bằng gameId và publicRevision để polling của cùng bản công bố giữ link ổn định. Khi bản công bố đổi, link của ván trước không được dùng cho ván mới. Kiểm tra xảy ra sau commit, trên tab được focus lại và khi nhận thông báo từ tab khác. Xóa không kích hoạt bất kỳ lệnh lưu nào.
- Duplicate giữ UUID cục bộ, tiêu đề, favorite, nameMode và provenance đã có. Browser kiểm một thao tác lưu seat-only đang chờ, tab khác nhập cùng ván có tên, và thao tác xác nhận trả bản nhập cũ. Cũng kiểm nhập bản có tên vào nơi đã có bản lưu seat-only. Xóa từ tab thư viện được kiểm trong cả Epilogue trực tiếp và viewer Archive.
- Xuất JSON dùng một lượt kiểm tra trước để đếm bản hợp lệ và bản hỏng. Nếu có cả hai, UI nêu rõ số bản sẽ xuất và yêu cầu xác nhận **Xuất các bản hợp lệ**. Lượt ghi file chỉ đọc lại các UUID đã được duyệt và vẫn dùng contract V1 và giới hạn cũ. Bản thay đổi hoặc hỏng sau khi kiểm tra sẽ khiến xuất thất bại thay vì bỏ qua. Hai store giữ nguyên dữ liệu của bản hỏng, kể cả khi xuất thành công các bản còn lại.
- Lưu, Nhập, Xuất và phần Quyền riêng tư khi trình chiếu đều nêu rõ bỏ tên chỉ tác động `roster[].displayName`. Tiêu đề và các trường text khác có thể chứa thông tin cá nhân. Không sửa gameplay facts để thay đổi nội dung ghi chép.

### Bằng chứng visual và API

[Desktop trước](spec-14d-screenshots/polish-before-desktop.png) · [Desktop sau](spec-14d-screenshots/polish-after-desktop.png) · [Mobile trước](spec-14d-screenshots/polish-before-mobile.png) · [Mobile sau](spec-14d-screenshots/polish-after-mobile.png) · [Xác nhận xuất từ thư viện có bản hỏng](spec-14d-screenshots/polish-mixed-backup-mobile.png).

- Chromium kiểm upgrade IndexedDB thật từ 1 sang 2 trong context thử nghiệm. Kết nối mô phỏng writer cũ giữ DB mở, writer mới nhận sự kiện `blocked`. Sau khi tab cũ nhả kết nối, bản lưu và payload vẫn đủ; ứng dụng V1 tải lại và báo cần phiên bản mới hơn. Case này kiểm cơ chế chặn và bảo toàn dữ liệu, chưa chứng nhận adapter biến đổi dữ liệu V2.
- Chromium context riêng tư cô lập không thấy các bản lưu ở context trước. Browser test tiếp tục kiểm quota, thiếu IndexedDB, version mới hơn và cập nhật nhiều tab. Các ca trình duyệt/thiết bị thật trong SPEC-13 giữ trạng thái PARTIAL.
- Cùng webpack production, Chromium 1440×900, 5 context lạnh mỗi đường dẫn. JS encoded body tại `/play` **245.544 → 245.713 B** (+169 B), tại `/archive` **232.087 → 232.539 B** (+452 B). Reload ấm truyền **0 B JS** ở cả hai bản.
- Ảnh desktop cùng fixture 1366 px rộng giảm chiều cao toàn trang **2.128 → 2.029 px**. Ảnh mobile VI 360 px rộng giảm **4.946 → 3.554 px** với cùng 10 mục.
- Thư viện 200 ván, 5 lượt cùng Chromium: thời gian từ mở IDB thành công tới khi thẻ đầu hiện lên có median **54 → 62 ms** và p95 **58 → 75 ms**. Mẫu nhỏ, p95 gần giá trị cao nhất và vẫn dưới mục tiêu local 150 ms. Lượt full E2E của bản cuối ghi thêm median **44 ms**, p95 **45 ms**. Phép đo browser suite gộp đọc metadata, dựng thẻ và đồng bộ Playwright.
- Browser test lấy bản xuất 9 ván từ thư viện 10 ván có 1 payload hỏng, rồi đọc lại cả hai store với đủ 10 mục. Xuất riêng bản hỏng bị khóa. Ca trùng giữ bản nhập có tên, không đổi metadata khi host/người chơi bấm lưu; xác nhận no re-save sau broadcast xóa. Viewer Archive cũng về thư viện khi tab khác xóa bản đang mở. Kiểm thử host buộc HTTP refresh sau khi lưu và đối chiếu cùng nút đã lưu còn gắn trong DOM.
- Bản polish đã qua 13 suite unit, `npx tsc --noEmit`, `npm run build -- --webpack` và Archive browser trên production local. Đo lại Shared ở 1366×768 và 1280×720 với bàn 7 và 20 ghế: thanh điều khiển vẫn nằm trong dialog, không tràn ngang. Full `npm run test:e2e` tuần tự trên production local `127.0.0.1:3290` thoát 0, **17/17 suite**, gồm security, recovery, reliability, Replay và Archive. Ca mất kết nối ghi polling sync **412 ms**. Replay kiểm lại 11 fixture, Archive giữ stress 200 ván và 10.000 event. TTL transfer rút ngắn chỉ dùng cho test dev riêng nên lượt production dùng thời hạn hiện hành.

### Handoff riêng tư cho SPEC-14E

[Handoff riêng SPEC-14D → SPEC-14E](spec-14d-handoff.md) tổng hợp điểm nối, contract, quyền riêng tư, dữ liệu ảnh và release gate.

- Nguồn để đọc khi dựng ảnh là kết quả Chronicle V1 đã công bố từ luồng được cấp quyền, hoặc cặp `entry + snapshot` đã kiểm bằng `readArchive`. Với bản `imported-unverified`, preview và ảnh phải có nhãn chưa xác minh. Mã gameId và ID cục bộ không cấp quyền truy cập hoặc xác thực nguồn.
- Preset ảnh mặc định nên lấy dữ liệu đã công bố có cấu trúc: số ghế, vai đã chia hoặc vai cuối khi có bằng chứng thích hợp, phe, ghế thắng và số liệu quan sát đã được gắn coverage. Hiển thị tên ghế trung tính. Tiêu đề tự đặt, tên roster, lý do thắng và nội dung text tự do có thể chứa dữ liệu cá nhân. Chỉ đưa các trường đó vào ảnh khi có lựa chọn riêng và preview rõ ràng. Có thể bỏ trường khỏi ảnh mà không sửa fact gốc.
- Chuẩn bị model ảnh allowlist riêng. Không dùng ảnh chụp nguyên màn hình có khả năng chứa quyền quản trò hoặc thông tin phòng. Giữ token, mã khôi phục, link tham gia và dữ liệu chưa công bố ngoài đầu vào ảnh. Không truyền nội dung ván hoặc metadata riêng tư vào telemetry. Dùng artwork vai/làng có sẵn và nguồn ảnh nội bộ.
