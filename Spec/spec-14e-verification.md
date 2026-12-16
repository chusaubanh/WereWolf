# SPEC-14E · The Legend Lives On

**OPEN · 16/12/2026 · Ứng viên Chronicles Feature Freeze**. Mã triển khai `2ab3104`, nhánh `spec-14e-poster`, baseline `26f0fa4`. Xem [checklist phát hành](chronicles-release-checklist.md). Không deploy.

## Visual polish và hồi quy từ 26f0fa4

Kết quả dưới đây thay thế kết quả tương ứng của đợt đầu, đặc biệt lỗi 844×390. Bản ghi đợt đầu được giữ ở cuối tài liệu để đối chiếu. Evidence mới nằm trong [spec-14e-polish-screenshots](spec-14e-polish-screenshots/).

### Ma trận bằng chứng

| Phần | Trước | Sau |
|---|---|---|
| Verdict | [Feed](spec-14e-polish-screenshots/before/wolf-verdict-feed.png) | [Feed](spec-14e-polish-screenshots/after/wolf-verdict-feed.png) · [Story](spec-14e-polish-screenshots/after/village-verdict-story.png) |
| Legend | [Đổi vai](spec-14e-polish-screenshots/before/identityChanges-legend-0-feed.png) | [Feed](spec-14e-polish-screenshots/after/identityChanges-legend-0-feed.png) · [Story](spec-14e-polish-screenshots/after/identityChanges-legend-0-story.png) |
| Cast | [Double Face](spec-14e-polish-screenshots/before/doubleFace-cast-feed-1.png) | [Feed](spec-14e-polish-screenshots/after/doubleFace-cast-feed-1.png) · [Trang cuối Story](spec-14e-polish-screenshots/after/public-role-story-2.png) |
| Studio | [360 px](spec-14e-polish-screenshots/before/ui-cast-360.png) | [360 px](spec-14e-polish-screenshots/after/ui-cast-360.png) · [Zoom](spec-14e-polish-screenshots/after/ui-zoom-360.png) · [Desktop VI](spec-14e-polish-screenshots/after/ui-vi-legend.png) |
| Shared | [844×390](spec-14e-polish-screenshots/before/regression-shared-final.png) | [844×390](spec-14e-polish-screenshots/epilogue/landscape-844x390.png) |

- Verdict dùng hero phủ nền, lớp tối chuyển dần dưới tựa, Manrope đậm cho chữ Việt và giữ thông tin chính trong biên Story. Art Sói, Cupid, Ma cà rồng minh họa phe đã ghi nhận. Dân làng dùng cảnh làng ngày. Phe độc lập và kết quả không rõ dùng cảnh làng trung tính để tránh đoán vai thắng.
- Legend chọn minh họa cùng evidence với moment được hiển thị. Vai trước/sau từ identityChange theo đúng thứ tự. Feed đặt cạnh nhau, Story xếp dọc. Các outcome saved, guarded, hunter, vampireResolved và martyrSubstitution có art tương ứng. Không lấy vai cuối làm vai lịch sử hoặc xác định ghế thực hiện kỹ năng. Hồi sinh, hai lần vote, biteDeferred và sự kiện không có ánh xạ giữ cảnh làng. BiteDeferred không đủ để gán Vampire. Bổ sung [sáu ảnh test tổng hợp](spec-14e-polish-screenshots/synthetic/) cho Phù thủy, Bảo vệ, Thợ săn, không phải sự kiện của ván thật.
- Cast dùng nhãn ghế trên lớp chuyển sắc, tăng chiều cao art Double Face Feed bốn ghế từ 150 lên 227 px. Trang cuối lẻ kéo rộng ô cuối, hai ghế Story xếp dọc. Giữ 4/6 ghế mỗi trang, chữ tối thiểu 26 px. Không thêm công tắc Compact/Full vì bố cục tự thích ứng và ảnh phải đọc được đủ cả hai lá. Bàn 20 ghế vẫn xuất 5 Feed, 4 Story.
- Trên mobile, thanh tải bám đáy có bù safe area. Zoom dùng lại cùng URL ảnh trong vùng cuộn, không tạo một PNG khác. Không có text tự do hay QR. Ảnh tên tắt sẵn, seat-only khóa tùy chọn, mọi trang nhập có nhãn chưa xác minh. Không đổi PosterModel, allowlist dữ liệu, schema, engine, Worker hoặc API. Chỉ chuyển ID artwork nội bộ từ phép chọn minh họa sang Canvas.
- Lỗi Shared tại dòng 122 tái hiện với build gốc. Khi privacy, brand và controls xuống hai hàng, đáy ghế vượt mép 7,83 px. Trong landscape cao tối đa 550 px và rộng từ 800 px, grid xếp tiêu đề và nút vào cùng hàng. Bản sau dư **24,89 px** dưới cả ba ghế. Giữ assertion gốc, kiểm thêm biên trên và dưới từng ghế, đủ 12 artwork Double Face, chuyển trang, tên, fullscreen fallback, VI, rematch, phòng tái cấp và 30 đêm. Không sửa CSS desktop thường hoặc portrait.

### Nghiệm thu bản 2ab3104

| Lệnh hoặc kiểm tra | Kết quả |
|---|---|
| npm test | PASS · 14 suite, 10 published và 1 legacy, mapping art, stress model 10.000 sự kiện 24 ms |
| TypeScript --noEmit và npm run build -- --webpack | PASS · exit 0, Next 16.4.5, 125 trang tĩnh |
| node tests/epilogue-browser.mjs | PASS · hết suite, đủ 11 fixture, 30 đêm p95 27 ms ở lượt độc lập |
| node tests/poster-browser.mjs | PASS · 73 PNG kiểm kích thước, alpha, hash preview, provenance, stale render, deletion, rematch, VI/EN, zoom và 6 viewport |
| npm run test:e2e | PASS · exit 0, 19/19. API, security, recovery, reliability, Epilogue, Replay, Archive và Studio đều qua. Replay 10.000 sự kiện p95 30 ms, Archive 200 ván mở trong 237 ms ở lượt này. |
| npm run test:limits và node tests/recovery-api.mjs | PASS · dev cô lập kiểm ngưỡng thấp và mã hết hạn 1.500 ms. Không thay đổi TTL production. |

Kiểm tra [lazy loading](spec-14e-polish-screenshots/lazy-boundary.json) xác nhận không tải chunk Studio và Worker trước click. Preview, legacy và snapshot sai cấu trúc đều không có CTA. Đổi từ 390×844 sang 844×390 khi zoom vẫn giữ URL, Escape trả focus. Gói evidence mới có 79 poster sau sửa, trong đó 73 PNG từ suite và 6 PNG synthetic cho ba kỹ năng. Ảnh lịch sử đợt đầu nằm trong gói 26f0fa4.

Đã đối chiếu [pipeline](spec-14e-polish-screenshots/pipeline.json) với package.json của 26f0fa4 và mọi tệp tests/*-browser.mjs. Giữ đủ 18 suite và thêm Epilogue. Các phép đo riêng và thử ngưỡng thấp chạy ngoài pipeline. Cấu hình production local dùng Worker Miniflare ở 8809, Next ở 3291 và quota riêng cho fixture.

### Hiệu năng và giới hạn

Đối chiếu [mốc 26f0fa4](spec-14e-polish-screenshots/before/performance-final.jsonl) đã lưu và [lượt mới](spec-14e-polish-screenshots/performance-final.jsonl) theo cùng tests/poster-perf.mjs. Chromium, 1440×900, 10 context lạnh, 20 ghế và 10.000 sự kiện. Đơn vị JS là encodedBodySize của chunk Next. Đo từ click đến decode, p95 nearest rank.

| Chỉ số | Nền | Bản mới |
|---|---:|---:|
| /play | 245.754 B | 245.755 B |
| /archive | 232.593 B | 232.594 B |
| Sảnh median | 246.182 B | 246.183 B |
| JS thêm sau mở Studio | 6.464 B | 7.337 B |
| Mở lần đầu median / p95 | 257,5 / 279 ms | 271 / 304 ms |
| Sang Cast median / p95 | 145,5 / 158 ms | 153 / 194 ms |
| Long task lớn nhất | 73 ms | 80 ms |
| JS heap làm tròn sau Cast | 17,1 MB | 17,1 MB |

Độ trễ tăng nhưng vẫn dưới mốc desktop 2 giây lạnh và 1 giây ấm. Kết quả chịu ảnh hưởng tải máy khi chạy đồng thời các suite. [Probe bổ sung](spec-14e-polish-screenshots/verify-artwork.mjs) thử bốn chu kỳ mở, tải hoặc đổi ảnh và đóng, mỗi lần đổi khổ nhanh 30 lần. [Sau GC](spec-14e-polish-screenshots/synthetic/memory.json), cả bốn lần còn 0 object URL và 0 Worker. Heap tăng từ 6,08 lên 6,54 MB, chưa đủ để kết luận tình trạng bộ nhớ dài hạn. Đây là số đo JS, chưa đo peak GPU hoặc máy yếu. Artwork vai gốc 510×340 có thể mềm khi phóng lớn.

### Trạng thái hiện hành E01–E24

E01–E15, E18, E19 và E23 PASS local. E16, E20, E21 và E22 PARTIAL cho native share, lỗi thiết bị, accessibility và hiệu năng máy thật. E17 DEFERRED chờ canonical được duyệt. E24 PASS ở phạm vi build và bàn giao local, xem [log 19 suite](spec-14e-polish-screenshots/e2e.txt). Chưa xác nhận quyền phân phối công khai. Giữ các gate 14A–D trong checklist, không đánh dấu COMPLETE.

---

## Lịch sử đợt đầu · 26f0fa4

**OPEN · 16/12/2026**. Nhánh `spec-14e-poster`, commit triển khai `a4d59ce`. Nền `ab09c3a` gồm 14D Polish `1b0b114` và handoff. Không deploy. Các đường dẫn ảnh bên dưới hoạt động khi giải nén evidence cùng cấp với source.

## Phạm vi và quyết định

Đã đối chiếu hướng dẫn Next lazy loading tại máy, Graphify ở workspace gốc, các phần liên quan của SPEC-14A–D, contract Chronicle, handoff 14D và 11 fixture. Graph gốc có thể cũ nên kiểm tra trực tiếp caller ở worktree. Không tìm thấy HTML prototype 14E hay tài liệu Design System độc lập trong source. Dùng typography và artwork theo SPEC, Epilogue và CSS hiện hành. Cần xác nhận quyền phân phối artwork trước release.

- `components/chronicle/Epilogue.tsx` mở Studio bằng dynamic import ở personal viewer. Shared không có CTA. Giữ tab khi đóng, tạm dừng Replay. FinishedGame lọc preview và legacy trước Epilogue. ArchiveLibrary dùng readArchive và watchArchive để hủy viewer khi xóa bản lưu. Chỉ nguồn do ứng dụng cấp mới có quyền mở. Validator cấu trúc không chứng thực nguồn.
- `lib/share-recap/model.ts` tạo projection theo trang sau isPublishedChronicle. Dùng chronicleStatistics, buildHighlights, từ điển vai và các nhánh describeStoryFact có dữ liệu cấu trúc. Không lấy nội dung tự do của sự kiện, label hoặc reason. Chỉ nhận diện hòa khi đúng nhãn chuẩn, không ghế thắng, không ai sống và faction null. Ghế thắng luôn từ winner.seats. Mỗi Feed tối đa 4 ghế, Story 6 để có chỗ ghi hai lá được chia theo đúng thứ tự và vai cuối ván.
- `lib/share-recap/render.ts` vẽ Canvas 2D theo kích thước xuất. `public/poster-png.js` chỉ nhận bitmap, mã hóa PNG trong Worker cùng origin và kết thúc sau mỗi ảnh. Khi Worker lỗi, dùng convertToBlob hoặc Canvas HTML. Giới hạn ba luồng giải mã ảnh. Font và ảnh có timeout, dùng chữ và khung trung tính khi thiếu art. Mỗi lần đổi lựa chọn hủy tác vụ cũ, thu hồi object URL, giải phóng canvas. Không tạo hàng loạt.
- `components/chronicle/share/PosterStudio.tsx` và `studio.module.css` dùng dialog, ảnh từ cùng File cho preview, download và share. Chỉ Cast có tùy chọn tên, tắt khi mở. Không hỗ trợ title tự đặt, ngày giờ, URL hoặc text tự do. Ghế vẫn có thể giúp nhận diện người chơi. Bản nhập luôn có watermark. Không thêm dependency, schema, gameplay, API, telemetry hay lưu trữ mới.
- `package.json` thêm `tests/poster.test.ts`, `tests/poster-browser.mjs` vào hai pipeline. Đo riêng bằng `tests/poster-perf.mjs`. Yêu cầu gốc trong `WereWolf-SPEC-14E-The-Legend-Lives-On.md`.

## Kết quả chạy

Node 24.18.0, Next 16.4.5 webpack, Chromium headless shell Playwright 1255, Windows. Baseline npm test 13 suite qua. Bản cuối dùng production local 127.0.0.1 cổng 3291 và Miniflare 8809, quota fixture tăng trong tiến trình test. Bản trước chạy ở 3292. Không đưa khóa, mã phòng thật hoặc dữ liệu người dùng vào evidence.

| Lệnh | Kết quả |
|---|---|
| npm test | PASS · exit 0, 14 suite. Projection 20 ghế, 10.000 sự kiện trong 20 ms ở lượt cuối. |
| node node_modules/typescript/bin/tsc --noEmit | PASS · exit 0 |
| npm run build -- --webpack | PASS · exit 0, 125 trang tĩnh |
| node tests/poster-browser.mjs | PASS · exit 0, Chromium, 10 fixture nhập, các ca bổ sung và fault injection |
| npm run test:limits | PASS · dev riêng với ngưỡng thấp, HTTP 429, Retry-After, no-store |
| node tests/recovery-api.mjs | PASS · production local giữ TTL 5 phút và bỏ qua ca rút ngắn. Dev riêng với WEREWOLF_TRANSFER_TTL_MS=1500 qua cả expiry, 403 và quyền host cũ. |
| npm run test:e2e | PASS · exit 0, 18/18 gồm API, security, recovery, reliability, site, console, Replay, Archive và Poster Studio. Đồng bộ polling khi lỗi 1.837 ms. |
| node tests/epilogue-browser.mjs | FAIL · exit 1 ở dòng 122 trên cả ab09c3a và a4d59ce. Đây là suite riêng ngoài test:e2e. Các assertion sau lỗi chưa chạy trong suite này. |

## Hiệu năng

Chạy `node tests/poster-perf.mjs --baseline` và `node tests/poster-perf.mjs` với WEREWOLF_TEST_URL trỏ từng bản. 10 browser context lạnh mỗi route, 1440×900. Đo tổng encodedBodySize JS Next, không cộng ảnh và Worker tĩnh. p95 dùng nearest rank.

| Route | Nền | Cuối | Chênh lệch |
|---|---:|---:|---:|
| /play | 245.713 B | 245.754 B | +41 B |
| /archive | 232.539 B | 232.593 B | +54 B |
| Sảnh /p/[code], median | 246.132 B | 246.182 B | +50 B |

Sảnh có prefetch dao động 221.946–251.169 B và 222.004–253.592 B. Delta median dưới 1 KiB, chưa bảo đảm từng lần đo. Kiểm tra request riêng cho thấy chunk Studio và worker chỉ xuất hiện sau click. Ảnh làng ngày đã dùng ở Epilogue.

Ván synthetic 20 ghế, 30 đêm, 10.000 sự kiện. Từ click tới img.decode, mở lần đầu median **257,5 ms**, p95 **279 ms**. Sang Cast median **145,5 ms**, p95 **158 ms**. JS Next tăng 6.464 B sau khi mở. Long task lớn nhất 73 ms. JS heap đọc sau Cast khoảng 17,1 MB, là số làm tròn, không đo được peak GPU hoặc bộ nhớ hệ điều hành. Mỗi surface Story RGBA khoảng 7,91 MiB, bitmap chuyển cho Worker và ảnh giải mã có thể tăng mức đỉnh. 10 lần đổi Feed/Story trên Archive 20 ghế đạt p95 190 ms ở lượt độc lập.

## Ma trận nghiệm thu

| ID | Trạng thái | Bằng chứng và giới hạn |
|---|---|---|
| E01 | PASS | Unit và kiểm tra CTA trong Chromium với 4 response giả lập, xem lazy-boundary.json. Live, pinned, local có đường vào riêng. |
| E02 | PASS | Diff từ ab09c3a không sửa engine, Room API hay schema. Security API và publication regression qua. |
| E03 | PASS | Enter mở, Tab trong modal, Escape trả focus, thử sáu viewport, không tràn ngang. |
| E04 | PASS | village, wolf, solo, cupid, vi-null-result và vi-draw. Không suy thắng từ ghế sống. |
| E05 | PASS | missing-verdict-feed.png, timing và chronology unknown bị bỏ. Partial có đêm dùng nhãn ghi nhận. |
| E06 | PASS | Unit đối chiếu từng ghế và dấu thắng, PNG Double Face có phe cuối khác phe của vai. |
| E07 | PASS | doubleFace-cast-* và public-role-* gồm 2 ruleset, một biến thể synthetic. Hai lá ghi riêng. |
| E08 | PASS | longNames-cast-* gồm 5 Feed và 4 Story, unit kiểm tra tập ghế, thứ tự và clamp. |
| E09 | PASS | identityChanges, lifeCycle, duskAndSubstitution. Không có moment ở village nên khóa Legend. |
| E10 | PASS | Decode 73 PNG, kiểm width, height và toàn bộ kênh alpha. Kiểm tra trực quan mẫu, nội dung Story nằm giữa hai biên 258 px. |
| E11 | PASS | Sentinel ở displayName, title, winner và victory, từ chối trường token, soát draw calls và filename. |
| E12 | PASS | Tên tắt mặc định, bật riêng trong Cast, khóa khi roster trống. Title không có trong V1. |
| E13 | PASS | Kiểm tra chuỗi watermark lúc vẽ và điểm ảnh sáng ở dải chân mọi bản nhập, cả trang cuối. |
| E14 | PASS | Đối chiếu SHA-256 file tải và Blob preview, đổi liên tục khi encode chậm, chặn tải khi pending. |
| E15 | PASS | PNG MIME, tên file allowlist, tải từng trang bằng click. |
| E16 | PARTIAL | Unsupported, AbortError và NotAllowedError qua mock. Chưa thử chia sẻ file thật qua hệ điều hành. |
| E17 | DEFERRED | Chưa có xác nhận canonical homepage của chủ dự án. Không tạo QR hoặc lấy URL phòng. |
| E18 | PASS | Archive chỉ GET cùng origin, không gọi Room API. Worker nhận pixel, không nhận JSON. Không có telemetry mới. |
| E19 | PASS | Mô phỏng rematch giữ Legend cũ, xóa ở tab khác khi encode đóng Studio và thu hồi URL. |
| E20 | PARTIAL | Null blob, retry, Worker không có, font và art lỗi, URL cleanup đã qua. Chưa ép trình duyệt chặn tải, hết bộ nhớ hoặc mất context trên thiết bị thật. |
| E21 | PARTIAL | VI/EN, keyboard, reduced motion, CSS text 200%, 360×640 tới 1920×1080. Chưa thử iOS, Android, screen reader và zoom thật. |
| E22 | PARTIAL | Qua budget desktop local, có số liệu heap gần đúng. Chưa đo thiết bị yếu và peak memory thật. |
| E23 | PASS | Unit 10 published và legacy, browser đủ 10, synthetic null/draw/Double Face, stress 10k. |
| E24 | PARTIAL | Xem bảng lệnh, còn lỗi suite Shared độc lập và gate thực địa. |

## Phát hiện và bàn giao

- Sau một số lần tải, Chromium trì hoãn mã hóa PNG trên main thread tới 6.748 ms. Chuyển encode sang Worker giảm thời gian thử riêng xuống khoảng 25–80 ms. Nhánh fallback có thể chậm, cho phép hủy hoặc thử lại. Double Face dùng trọng tâm crop cao hơn để tránh cắt mặt.
- Ở 844×390, đáy ghế 3 là 390,02 px trong khi đáy dialog là 382,19 px ở cả hai build, scrollTop 16. Xem regression-shared-baseline.png và regression-shared-final.png. Cần xử lý riêng cho Shared Epilogue theo design freeze. Không hạ assertion.
- Chuyển nghiệm thu thiết bị, screen reader, memory pressure, hành vi background, xoay máy và share sheet thật sang SPEC-13. Giữ gate Redis mixed-version/rollback 14A, migration/storage 14D và các ca cũ chưa nghiệm thu. Không khẳng định có thể mở lạnh Studio offline khi chưa có chunk.
- Evidence riêng tại [spec-14e-screenshots](spec-14e-screenshots/). Xem [Studio VI](spec-14e-screenshots/ui-vi-legend.png), [mobile](spec-14e-screenshots/ui-cast-360.png), [Verdict](spec-14e-screenshots/village-verdict-story.png), [Cast](spec-14e-screenshots/doubleFace-cast-feed-1.png), [Legend](spec-14e-screenshots/vi-legend.png), ui-retry và ui-fallback. Ảnh giao diện có thể thấy mã phòng giả lập phía sau dialog. PNG tải xuống chỉ chứa nội dung Canvas.
