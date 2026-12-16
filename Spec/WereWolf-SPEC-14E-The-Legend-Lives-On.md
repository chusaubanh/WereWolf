# WereWolf — SPEC-14E: The Legend Lives On

**Trạng thái:** PROPOSED / implementation-ready, chưa nghiệm thu  
**Baseline:** `1b0b114` (SPEC-14D POLISH) hoặc revision kế tiếp đã kiểm tra regression  
**Phụ thuộc:** SPEC-14A Chronicle V1, 14B Epilogue, 14C Replay, 14D Local Archive  
**Mục tiêu:** Biến kết quả ván chơi thành poster chia sẻ đẹp, đúng dữ kiện, riêng tư mặc định và hoàn toàn xử lý trên thiết bị.

## 0. Nguồn căn cứ và bất biến

Đã đối chiếu source ZIP baseline, `Spec/spec-14a-data-contract.md`, `Spec/spec-14d-verification.md` (đặc biệt handoff riêng tư 14E), `lib/chronicle.ts`, `lib/recap.ts`, `lib/epilogue.ts`, `lib/epilogue-story.ts`, `lib/archive/contract.ts`, `components/chronicle/Epilogue.tsx` và fixture handoff. Baseline `npm test` chạy thành công 13 suite trên Node 22.16.0; chưa chạy build/browser trong lần soạn spec. Các ngưỡng, layout, UX dưới đây là quyết định đề xuất, không phải kết quả đã đo.

- WereWolf là bộ bài số cho nhóm chơi trực tiếp; poster là kỷ niệm của cả bàn, không phải leaderboard, không phải quảng cáo chen ngang ván.
- Không đổi Role Engine, schema Chronicle, archive schema, Room API, WebSocket, quyền host, lifecycle finish/rematch. Không thêm tài khoản, cloud, AI tạo ảnh, server render ảnh, social API, quảng cáo hoặc cơ chế share link tới phòng.
- Không sửa design freeze 14B/C/D ngoài điểm mở Studio và integration tối thiểu. Không tự deploy.
- `EpilogueContext` hiện có live, pinned, local (imported boolean). Live/pinned phải đến từ luồng được cấp quyền; local phải đến từ `readArchive(id)` đã xác thực. `isPublishedChronicle` chỉ xác thực cấu trúc, không chứng minh nguồn gốc. Legacy/preview không đủ điều kiện xuất.
- `buildHighlights` hiện trả tối đa 3 loại moment, evidence và chapterId. Tái sử dụng `chronicleStatistics`, `formatEpilogueDuration`, ROLES, FACTION_LABEL, asset catalog và bản dịch. Không chạy lại luật để tái dựng lịch sử.
- Archive source `saved-from-game` hoặc `imported-unverified`; đây là provenance cục bộ, không phải chữ ký. Nhãn chưa xác minh phải theo ảnh xuất chứ không chỉ dialog.
- Nợ nghiệm thu Redis 14A, TV/thiết bị/accessibility 14B/C/D, migration/storage 14D tiếp tục là gate riêng. 14E không biến chúng thành PASS.

## 1. Product scope

P0: Poster Studio từ Epilogue đã publish và Archive viewer; chọn 3 template × 2 format; xem trước đúng ảnh; PNG export; privacy controls; error/retry; Cast đầy đủ các ghế, phân trang khi cần; provenance; VI/EN; keyboard/accessibility; test tất cả fixture. P1: native file share khi thực sự hỗ trợ; QR trang chủ tùy chọn; polish. Các chức năng P1 không được làm chậm PNG export. Không làm editor tự do, upload ảnh, video/GIF, auto-post, public permalink, score/MVP, bảng xếp hạng hay quảng cáo.

### 1.1. Luồng

Kết quả đã công bố → nút **Tạo ảnh kỷ niệm** → Studio → chọn template → chọn Feed 1:1 hoặc Story 9:16 → chọn moment/page nếu cần → preview → tùy chọn nội dung riêng tư → xác nhận ảnh mới nhất → **Tải PNG** hoặc **Chia sẻ ảnh** nếu hỗ trợ. Có thể đóng bất kỳ lúc nào, trở lại đúng tab/focus. Không cần lưu Archive trước khi xuất. Bản lưu có thể mở Studio mà không truy vấn phòng cũ. Không tự save/upload/share khi mở dialog.

Studio là dialog/screen riêng theo viewport, không mở dialog lồng trong fullscreen Shared. Từ Shared, thoát presentation rồi mở Studio ở personal viewer (hoặc không hiện CTA ở Shared). Dùng tab/focus trap/escape đúng pattern hiện tại. Trên mobile preview vừa màn hình, điều khiển gọn; desktop preview bên trái và controls bên phải, trên 1280px có khoảng thở; không để dock che nút/tấm ảnh. UI nêu rõ ảnh có thể bị người nhận lưu lại và không thể thu hồi sau khi chia sẻ.

## 2. Art direction — Gothic editorial collectible

Dùng bìa `public/site/village-day.webp`, `village-night.webp`, `public/roles/*.webp`, `public/brand/werewolf-wordmark.svg`, `werewolf-sigil.svg`; kiểm kê actual paths và quyền sử dụng artwork trước release. Không lấy ảnh bên ngoài, không thêm asset chỉ vì muốn nhiều theme. Bảng màu charcoal/brown/parchment, accent theo phe; tối đa một điểm nhấn mạnh, tránh dashboard/SaaS, gradient lòe loẹt, neon, glassmorphism. Giữ typography có dấu VI. Kiểm tra font hiện có (Manrope) và heading của design system; có fallback kiểm thử, không tải font từ CDN. Không tái phân phối font mới.

Tỷ lệ cố định 1080×1080 và 1080×1920, PNG opaque. Layout dùng art 3:2 không kéo giãn; cover/contain có chủ đích, text tương phản với nền, khung mảnh. Safe margin đề xuất ≥64px square, Story giữ nội dung chính ngoài 250px đầu/cuối để giảm nguy cơ UI mạng xã hội che (không cam kết mọi app). Cỡ chữ thân tối thiểu đề xuất 26px tại 1080px, metadata 24px; nếu chật phân trang, bỏ thống kê phụ hoặc rút gọn có báo, không thu nhỏ đến khó đọc. Kiểm tra chữ Việt có dấu không cắt; tên dài, emoji, ký tự RTL, newline/control chars. Không phụ thuộc màu duy nhất để biểu thị thắng/thua.

### 2.1 The Verdict

Hero artwork theo kết quả; logo, title theo enum/allowlist, số người, thời lượng server nếu biết, số đêm quan sát được nếu hữu ích. `winner.seats` là nguồn duy nhất cho dấu thắng ghế, không suy từ alive hoặc faction. Phe độc lập dùng nhãn chung an toàn nếu không có mapping chính xác từ dữ liệu cấu trúc; không đoán vai thắng từ người sống. Faction null không tự suy là hòa; chỉ ghi hòa khi có mapping exact allowlisted từ nhãn chuẩn và điều kiện dữ liệu phù hợp, còn lại ghi 'Kết quả ván chơi'. Unknown duration bỏ hoặc 'Chưa rõ'; count partial ghi 'đêm ghi nhận' chứ không khẳng định tổng; unknown coverage không biến thành 0. Không in raw winner.label/reason theo mặc định. Không hứa cảnh artwork là ảnh sự kiện thật.

### 2.2 The Cast

Roster sort seat; mỗi tile gồm seat label, artwork và tên vai cuối được công bố, trạng thái cuối, dấu thắng theo winner.seats; vai ban đầu có thể hiện nếu đổi và còn chỗ; nếu không, người xem vẫn biết đang xem vai cuối ván. Double Face phải ghi đúng 2 lá đã chia theo thứ tự `hand`, tách vai cuối khỏi cặp đã chia; không suy đoán trình tự kích hoạt. Phe cuối lấy finalFactionId, không suy từ ROLES.team. Dùng hình nghệ thuật thật và fallback rõ ràng nếu ảnh lỗi. Không bỏ ghế thua/chết, không auto chọn MVP. Với 20 ghế, mặc định tối đa 8 ghế/ảnh square và 12/ảnh story; Double Face tối đa 6/8, có thể giảm theo độ đọc. Hiển thị Trang i/n, xuất từng trang, tất cả ghế xuất hiện đúng một lần. Không zip hàng loạt trong P0; người dùng chọn trang và tải từng ảnh. Nếu single page, không cần nhãn trang.

### 2.3 The Legend

Chọn một trong moment mà `buildHighlights` trả về. Dùng tiêu đề dịch tĩnh theo kind, fact formatter riêng theo allowlist, chỉ dùng seat/role/outcome có cấu trúc, phase thật và evidence đủ. Với identityChange ghi rõ chuyển vai/phe đã ghi nhận chứ không đoán tác nhân; revive không suy 'thoát chết'; martyr phân biệt thế chỗ và chết; doubleVote nói hai lượt biểu quyết, không kết luận hỗn loạn; vampireResolved phân biệt died/noDeath; hunter không gán tử vong từ lựa chọn; peaceful chỉ khi morning.deaths===0. Không trích raw text từ event victory hoặc ghostClue. Không minh họa finalRole như vai hiệu lực lịch sử. Nếu không có moment đủ chứng cứ, template disable với giải thích; không sinh moment từ stats hay AI. Evidence partial ghi 'Khoảnh khắc đã ghi nhận'; không tuyên bố toàn bộ câu chuyện đầy đủ. Không lộ eventId/gameId trong poster.

## 3. Data contract & privacy boundary

Tạo module thuần đề xuất `lib/share-recap/model.ts`, `copy.ts`, `layout.ts`. Dùng kiểu discriminated union `PosterModel` chỉ gồm template, locale, format, safe result code, numeric stats với coverage, rows đã giới hạn, safe highlight text tokens, asset IDs, provenance, page, brand/QR flag. Không truyền raw snapshot, entry, room, credentials vào renderer, share handler, telemetry hoặc DOM canvas metadata. Snapshot validated vẫn là dữ liệu riêng tư. Dựng model từ dữ kiện có cấu trúc, reject unknown input, không object spread snapshot vào model. Giữ game identity ở controller để chống race, không đưa vào PNG hoặc filename. `PosterModel` derived không persist. Không thay đổi fact gốc khi lọc thông tin.

Input: `{snapshot, origin: authorized-live | authorized-pinned | validated-local, provenance, optional title}`; origin chỉ do caller đáng tin cậy quyết định, không dựa vào query param. Archive imported vẫn có thể xuất poster nhưng bắt buộc watermark hiển thị rõ, không có tùy chọn tắt, tất cả trang và format. Bản saved trực tiếp không có badge 'verified'. Không cho legacy, preview, invalid cùng version hoặc unknown schema. `readArchive` lỗi/mất bản thì không bắt đầu Studio. Sau khi đã mở, nếu archive bị xóa từ tab khác, đóng/invalidate Studio và discard pending blob; không tái lưu. Live → rematch giữ immutable authorized snapshot đã chọn và ghi rõ đang xem ván cũ; khi source thay đổi không âm thầm đổi poster. Khi mất quyền trước khi nhận publication, tuyệt đối không render.

### 3.1. Privacy defaults

- Mặc định chỉ nhãn ghế, không tên người chơi, title tự đặt, raw winner.label/reason, room code, ngày giờ cụ thể, gameId, publicRevision, archive UUID, host ID, token, recovery code, join link, URL phòng, private state, query/referrer, file metadata. Không lấy text tự do từ những trường còn lại. Loại bỏ tên không đồng nghĩa ẩn danh tuyệt đối (người trong nhóm có thể nhận ra ván).
- Toggle 'Hiện tên người chơi' tách khỏi UI showNames của Epilogue, mặc định off mỗi lần mở, chỉ có tác dụng nếu snapshot còn tên. Nếu seat-only, không tái nhập/tìm tên từ server. Giải thích xin phép những người liên quan trước khi bật. Toggle 'Hiện tiêu đề tự đặt' là lựa chọn riêng, off mặc định, nếu triển khai P1. Raw winner.reason/label và raw event text không hỗ trợ xuất ở V1 Studio ngay cả khi bật tên; hạn chế phạm vi rò rỉ. Nếu đưa ngày vào sau, cần opt-in riêng.
- Names/title là untrusted text; NFC, giới hạn, bỏ control/bidi override, wrap theo grapheme, escape trên UI, chỉ vẽ text (không innerHTML/eval/svg markup). Dùng seat label nếu trống. Nếu nội dung bị rút gọn, preview phải phản ánh đúng và thông báo. Không dựa vào regex để tuyên bố loại bỏ mọi dữ liệu nhạy cảm.
- Imported watermark đề xuất 'NHẬP TỪ FILE · CHƯA XÁC MINH' / 'IMPORTED · UNVERIFIED' ở vùng nhìn rõ trên mọi ảnh. Không tuyên bố tính xác thực cho cả source được lưu từ game. Watermark không phải chứng thực chống chỉnh sửa.
- File name chung, ví dụ `werewolf-verdict-square.png`, `werewolf-cast-story-02.png`; không tên, ID, title, time. PNG từ canvas mới; không nhúng raw JSON, EXIF, comment, ID, URL phòng. Không gửi ảnh hoặc dữ liệu ván vào analytics, logging, crash payload, error messages hoặc network. Chỉ static same-origin asset requests; không tải ảnh dựa trên string từ input.

## 4. Renderer architecture

Đề xuất `components/chronicle/share/PosterStudio.tsx` dynamic import từ Epilogue khi người dùng thực sự mở. Tránh import Archive repository/Canvas/QR vào initial gameplay path. Tạo `renderPoster(model, assets): Promise<Blob>` và scene/layout deterministic theo kích thước thực; preview hiển thị đúng blob đã render, không một CSS preview khác với export. Một model revision + generation token, mỗi change invalidate preview và disable export/share đến khi render xong. Hủy/ignore async result cũ khi đổi template/format/page/privacy, close, route change; không commit blob sai. Không auto download sau async render; chỉ từ user action.

Ưu tiên Canvas 2D + PNG `toBlob`, kiểm tra hỗ trợ và null/reject/tainted canvas. Không screenshot DOM/html2canvas hoặc serializing HTML với dữ liệu ẩn. Load asset từ allowlisted same-origin paths; decode ảnh trước vẽ, đợi font sẵn với timeout và fallback đã kiểm; lỗi ảnh dùng fallback role label + neutral frame, không block vô hạn; logo lỗi fallback wordmark text. Không tải CDN, fetch arbitrary URL hay external image from backup. Giới hạn concurrent decode, cache trong phiên, release ImageBitmap nếu dùng, revoke object URLs khi đổi preview/close/unmount đúng thời điểm download/share. Không giữ nhiều canvas 1080×1920; buffer RGBA khoảng 7.91 MiB mỗi surface trước overhead. Render một trang tại một thời điểm; tránh tạo toàn bộ batch trong RAM. Debounce khi cần nhưng disable export trong pending; có loading, retry, cancel. Test orientation change, tab background, low memory. Nếu canvas thiếu/hỏng, show lỗi rõ, không xuất file rỗng hoặc chụp UI thay thế.

### 4.1. Native share

Pre-render file trước click. Kiểm tra `navigator.share` và `navigator.canShare({files:[file]})` nếu có; chỉ gọi chia sẻ bằng thao tác trực tiếp, không tự gọi sau một chuỗi async dài. PNG download luôn có sẵn độc lập. Khi share cancel (AbortError) không báo success, không tự tải file; unsupported/rejected báo tùy chọn tải. Share resolution chỉ có nghĩa hệ điều hành nhận yêu cầu, không khẳng định người dùng đã đăng. Không share URL phòng hoặc raw snapshot. Không phụ thuộc platform-specific SDK. Xác minh trên browser matrix thay vì giả định mọi trình duyệt hỗ trợ.

### 4.2. Brand & QR

Logo/sigil và chữ WereWolf Chronicles cố định, không gắn CTA quảng cáo vào poster. QR là P1 opt-in, dẫn đúng canonical homepage được cấu hình và duyệt bởi chủ dự án. Baseline `lib/site.ts` đang có `SITE_URL = https://were-wolf-oo.vercel.app`; không hardcode domain cũ từ cuộc thảo luận. Kiểm tra canonical trước release; nếu chưa xác nhận thì QR disabled, không tự dùng window.location, room path, staging hoặc query. Dùng dependency `qrcode` đã có, lazy-load trong Studio. QR tĩnh không tracking, không gameId/UTM; quiet zone và tương phản đủ, test decode độc lập từ ảnh PNG thật. Nếu QR fail, cho xuất bản không QR sau khi preview cập nhật; không silent fallback.

## 5. Performance & security

Baseline 14D report `/play` JS encoded 245,713 B; delta 2,034 B từ pre-14D (budget cũ 2,048 B). Không coi 14 byte dư là ngân sách 14E. Đề xuất delta initial /play và waiting ≤1 KiB mỗi route, mục tiêu 0; không load renderer/QR/artwork poster cho gameplay. Đo same production bundler, cache state, fixture, viewport, ≥10 lượt nếu khả thi; ghi median/p95, bytes theo cùng metric. Mục tiêu warm render+PNG ≤1s p95, cold ≤2s p95 trên desktop local; mobile thật đo riêng và giữ partial nếu chưa kiểm. Chuyển format/page không freeze >200ms main-thread task mục tiêu; đo long tasks, ảnh tải, peak memory hoặc proxy, 20 ghế/10k events. Không cần worker nếu số liệu không yêu cầu. Nếu vượt budget ghi rõ và tối ưu hoặc xin duyệt; không chỉnh ngưỡng để PASS. Sử dụng existing dependencies, không thêm package nặng. No new API; không có network chứa dữ liệu cá nhân; test intercept request. Dùng synthetic fixture, không chụp dữ liệu thật vào evidence.

## 6. Test matrix & Unknown–Unknown

- 11 fixture handoff: 10 published eligible, legacy reject. Village/wolf/solo/cupid, Double Face hai ruleset (bổ sung synthetic case nếu thiếu), đổi vai, chết/hồi sinh/chết, Vampire/Martyr, missing coverage, longNames 20 ghế. Thêm null faction/draw, winner dead, winner.seats khác faction, unknown duration, no highlight, 30 đêm/10k events synthetic. Không fabricate production facts để pass.
- Kiểm default no-name với sentinel chứa tên ở roster/title/winner.label/reason/event text, private fields ở snapshot invalid; network/filename/model/PNG không chứa sentinel. Names opt-in phải hiện đúng bản preview, không tự bật từ Shared. Imported watermark mọi template/page, bất kể settings. OCR không phải căn cứ duy nhất: inspect model, draw-call text/scene and PNG; test pixel snapshot vùng watermark.
- Race: chọn Cast page 3 rồi switch format; clamp page; đổi moment/locale/privacy khi font/image decode chưa xong; double click download; rematch, xóa archive cross-tab, close/unmount, background, refresh; không xuất blob cũ. Test URL lifecycle, cleanup listeners/timers.
- Corrupt archive and missing image; slow decode/font, canvas no context, toBlob null, share unsupported/cancel/permission error, browser download blocked, QR decode fail. Không ép lưu vào Archive hoặc thay đổi lịch sử.
- Visual matrix: 360×640, 390×844, 768, 1366×768, 1440×900, 1920×1080; keyboard, focus, 200% zoom/text, reduced motion, VI/EN, iOS/Android thật, native share, save to device. Chụp PNG outputs 1080×1080 / 1080×1920, không chỉ screenshot UI. Kiểm tra alpha/background, độ đọc, không clipping; Story safe area. Cast pagination coverage exact.
- Browser API compatibility là feature-detect + kiểm thử, không cam kết iOS/Android nếu chưa có evidence. Static local artwork cache có thể chưa sẵn khi offline; không hứa cold offline; fallback nếu thiếu asset. Không mở PWA task.

## 7. Acceptance criteria (E01–E24)

| ID | Tiêu chí | Evidence cần có |
|---|---|---|
| E01 | Chỉ published authorized/live-pinned hoặc validated local; legacy/preview/invalid reject | Unit + API/UI negative cases |
| E02 | Không thay đổi gameplay/14A schema/API | Diff + regression suites |
| E03 | Studio mở/đóng đúng focus/tab, mobile/desktop | Browser |
| E04 | Verdict đúng outcome, winner seats và null/solo cases | Unit + PNG |
| E05 | Coverage/duration đúng, không biến unknown thành 0 | Unit + PNG |
| E06 | Cast ghế đầy đủ, final role/faction/status/winner chính xác | Unit + visual |
| E07 | Double Face đúng hai bài, thứ tự, label tách final role | Both rulesets |
| E08 | Cast pagination không thiếu/lặp ghế, page marker, clamp | Unit + 20 seats PNG |
| E09 | Legend chỉ có evidence, không bịa; no moment disabled | Unit + browser |
| E10 | 2 format đúng pixel, không stretch/clipping, opaque PNG | Decode file + visual |
| E11 | Default model allowlist, no names/free text/IDs/credentials | Sentinel tests + model inspection |
| E12 | Names/title opt-in riêng, seat-only không phục hồi tên | Browser + sentinel |
| E13 | Imported-unverified luôn in trên ảnh/preview, mọi trang | PNG + browser |
| E14 | PNG đúng preview revision, race safe | Async race + byte identity |
| E15 | Download filename an toàn, blob đúng MIME, không auto share | Browser downloads |
| E16 | Native share feature detection, cancel/fail/download fallback | Mock + actual device partial if unavailable |
| E17 | QR (nếu ship) canonical home, no tracking, decode; nếu hoãn ghi rõ | Decode + config audit |
| E18 | No snapshot/image/PII network or telemetry; safe asset path | Network capture + code review |
| E19 | Rematch/pinned/Archive deletion không xuất nhầm game | Browser cross-tab + lifecycle |
| E20 | Renderer cleanup/error/retry, fonts/asset failures | Fault injection |
| E21 | Visual quality, VI/EN, responsive, a11y và real devices | PNG + browser + SPEC-13 |
| E22 | JS load budget, render latency và stress | Reproducible performance report |
| E23 | 10 eligible fixtures, legacy blocked, extended matrix | Tests + fixture summary |
| E24 | Unit/TS/build, full E2E, release handoff; no production deploy | Same-revision logs |

E16/E17 optional P1: nếu không ship, ghi NOT IMPLEMENTED/deferred rõ, không PASS bằng mock không tương ứng. Nếu thiếu real devices, Redis, production verification, ghi PARTIAL/OPEN. Không tự đóng tiêu chí cũ.

## 8. Implementation phases

Phase 0: đọc AGENTS (Next docs installed), Design System, 14A–D, baseline; audit routes, assets, i18n, security, dependencies. Chạy test baseline. Chốt canonical URL với chủ dự án trước QR. Tạo design mock với real fixture và 3 template; không nối API mới. Phase 1: pure model, privacy allowlist, copy, scene layout, fixture tests. Phase 2: lazy renderer, font/asset handling, PNG export + preview identity, error tests. Phase 3: Studio UI, Epilogue/Archive integration, race handling, Cast pagination. Phase 4: P1 share/QR nếu đạt, visual polish. Phase 5: regression, performance, packaging, verification. Không cho design prototype chưa duyệt thành production behavior, không redesign toàn bộ.

## 9. Handoff & Definition of Done

Tạo `Spec/spec-14e-verification.md` với commit, test commands và exit status, matrix E01–E24 (PASS/PARTIAL/FAIL/deferred), before/after budgets, exact files changed, screenshots UI và PNG thật của mỗi template/format, all pages Cast 20 người/Double Face, imported watermark, privacy sentinel, fail cases, device/browser evidence, canonical QR config, pending release gates. Chạy `npm test`, TypeScript, production build theo baseline (`npm run build -- --webpack` nếu còn phù hợp), API/security/reliability, full E2E hiện tại và thêm poster browser suite vào pipeline. Không tự ý bỏ test trước; báo số suite thực tế. Package source/evidence riêng; không chứa IDB thật, tokens, credentials, names thật, production data. Không tự deploy.

Chốt 14E khi P0 đầy đủ và phần chưa kiểm ghi OPEN. Sau đó **feature freeze nhóm Chronicles**, không tự mở 14F cloud. Handoff SPEC-13 playtest (có người muốn chia sẻ poster không, thời gian thao tác, khả năng đọc, rủi ro quyền riêng tư), SPEC-15 thương mại hóa (core gameplay giữ miễn phí, không ads trong ván), SPEC-16 release readiness. Đừng đánh giá thành công marketing bằng số ảnh render; chỉ đo dữ liệu tối thiểu có consent nếu sau này có telemetry được duyệt. Không thêm tracking trong SPEC này.
