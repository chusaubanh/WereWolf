# SPEC-14B — WereWolf Chronicles: The Epilogue Experience

Status: PROPOSED / ready for prototype; integration gated by current 14A contract
Date: 2026-12-15 | Depends on SPEC-06, 10A/B, 11, 12, 14A; precedes 14C/D/E

## 0. Baseline và phạm vi xác minh

Tài liệu thiết kế dựa trên source archive `ma-soi-source-SPEC-14A-20261215-c7c927e.zip`, trực tiếp đọc `Spec/spec-14a-data-contract.md`, `Spec/fixtures/chronicle-v1.json`, `components/FinishedGame.tsx`, `lib/recap.ts`, `lib/chronicle.ts`. Người dùng báo cáo revision `2f415ab` đã có 11 fixture, bốn tiêu chí A01/A13/A15/A16 PASS local, full E2E 15/15 cùng revision; chưa có source revision đó để xác minh độc lập. 14A vẫn OPEN vì mixed-version writers và rollback trên Redis thực chưa chạy. Không mặc định mọi trường/type trong c7c927e vẫn giống HEAD. Agent phải đọc contract và toàn bộ fixture tại HEAD trước khi code.

## 1. Product intent

WereWolf là bộ bài online hỗ trợ cuộc chơi offline. Hồi kết phải làm người chơi muốn cùng nhìn màn hình và bàn luận, không phải một dashboard SaaS hay game tự chơi. Trước khi chơi là bộ bài, trong khi chơi là trợ lý quản trò, sau khi chơi là cuốn truyện. Mục tiêu: hiểu kết quả ngay; lật bài dễ; kể đúng những điều được ghi nhận; chơi tiếp không bị cản trở.

### In scope

- Personal Epilogue responsive cho host và người chơi đã được cấp quyền nhận bản công bố.
- Shared Epilogue: chế độ trình chiếu cùng thiết bị / screen mirroring hoặc fullscreen trình duyệt, do người đang xem chủ động mở; không xây đồng bộ điều khiển giữa thiết bị, không route công khai mới.
- Victory, Reveal, Story Chapters, Highlight Engine, Final Actions; tái sử dụng UI recap hiện có, fallback legacy.
- Snapshot pinning trong bộ nhớ phiên trang đang mở để đọc tiếp sau rematch; không phải storage dài hạn.
- VI/EN, responsive, accessibility, performance, security regression.

### Non-goals

Không thêm gameplay, đổi Role Engine, winner logic, API contract, schema, account, cloud history, IndexedDB/localStorage archive, link công khai, social image export, timeline playback tái dựng bàn ghế (14C), lưu nhiều ván (14D), share export (14E), analytics bên thứ ba. Không tự deploy. Không sửa UI SPEC-12/10A/B ngoài điểm tích hợp công khai cần thiết. Không dùng LLM viết truyện, không tự chấm MVP. Không thêm asset bên ngoài hoặc vẽ lại 53 lá bài. Không bắt buộc animation, audio hoặc fullscreen.

## 2. Integration gate và data authority

- Kiểm tra HEAD gồm SPEC-12 và 14A mới nhất, baseline test sạch, đọc AGENTS.md, docs Next.js đúng version, data contract, verification và fixture. Xác nhận không xung đột branch; schema freeze. Redis chưa nghiệm thu là release gate, không nhất thiết chặn prototype/UI local.
- Dùng `finished` từ response đã được server cấp quyền của ván đó; V1 phải qua `isPublishedChronicle` hoặc hàm tương đương tại HEAD. Validator kiểm cấu trúc chứ không chứng minh nguồn hoặc quyền truy cập. `gameId` opaque, không dùng làm credential hay đường dẫn lookup. Không thêm API history.
- `finishReview`/preview chỉ dành cho host, giữ flow kiểm tra và publish hiện có. Không mount Shared mode, Reveal công bố hay pinning từ preview. Không chuyển preview thành published ở client. Bản công bố chỉ xuất hiện sau khi server xác nhận finish CAS. Request/publish pending, thất bại hoặc mất phản hồi: theo flow 11/12, không giả thành công; retry/refetch theo contract.
- Legacy (`publication: legacy` hoặc bản tương thích theo contract HEAD): giữ recap cards/story tối thiểu được server cho phép, thông báo dữ liệu thiếu, không vào V1-only Shared/Highlights khi không có chứng cứ phù hợp. Invalid/unsupported: không render trực tiếp nội dung lỗi; dùng legacy an toàn từ server nếu có, nếu không hiển thị trạng thái lỗi có nút tải lại/quay về phòng. Không suy diễn từ invalid V1.
- Winner lấy nguyên `winner.label`, `winner.seats`, `winner.faction` (và reason nếu được phép) từ snapshot. `winner.seats` là danh sách thắng chính thức, bao gồm co-winner; không tính lại bằng phe, status, role hoặc điều kiện thắng hiện hành. Không ép null faction thành phe độc lập; phân biệt hòa, kết thúc không rõ hoặc kết quả đặc biệt theo contract. Không gán kết quả cho ván hủy khi contract chưa hỗ trợ.
- Roster là authoritative final state, tên và hand Double Face đóng băng. Không ghi đè bởi live room mới. Không tái dựng vai tại một thời điểm nếu thiếu dữ liệu; observed identityChange chỉ mô tả trước/sau đã quan sát. Không giả thứ tự hai lá khác với hand. Dùng labels có sẵn, unknown role graceful fallback theo compatibility.
- Event order theo sequence của published snapshot. Group phase.kind/n, giữ sequence trong group; không sort theo timestamp giả. Các event cùng resolution không chứng minh thứ tự hành động thật tại bàn. `voteIndex` 1/2 phân biệt lượt, thiếu thì không đoán. Không coi vote target là chết. `holder` chỉ dùng khi tồn tại, không suy đoán actor; verdict console đã ghi nhận không chứng minh đã nói/nghe ngoài đời.
- Thống kê dùng `chronicleStatistics` tại HEAD; hiển thị `count` có complete flag; nếu partial ghi “đã ghi nhận”, không trình bày như tổng chính xác. Duration null => “Chưa ghi nhận thời lượng” hoặc ẩn ô. Không lấy thời gian tạo phòng, thời gian client hay số đêm nhân ước lượng. Final eliminated từ roster khác death event count, distinctDead, revivals.
- Unknown event => không crash, không render raw JSON; thông báo một phần sự kiện chưa thể trình bày. Không tự tạo ngày/đêm còn thiếu. `coverageDetail` theo từng dimension; ghi chú ở đúng khu vực, không một banner chung thay cho mọi caveat.

## 3. UX flow

Host finish review (existing) → publish server confirmed → Final Verdict → Reveal → Story → Highlights → Final Actions. Có navigation trực tiếp và nút “Xem toàn bộ kết quả” ngay từ màn đầu. Không bắt xem đủ chương. Player chỉ nhận kết quả qua flow đã được cấp quyền; không mở UI bí mật từ URL. Khi tải lại cùng ván đã công bố, có thể vào summary trực tiếp, không bắt lặp animation. Chuyển chương không tạo mutation, không tự rematch. Giữ nút rematch hiện có cho host đủ quyền; player có trạng thái chờ/quay về phòng. Không thêm quảng cáo trong hồi kết.

### 3.1 The Final Verdict — Hero

Artwork/theme từ asset hiện có (sigil, village day/night, role art), khung khắc gỗ, title serif theo DS. Kết quả chính prominent, bên dưới winner seats và stat có dữ liệu. Phe làng: ấm, bình minh; sói: đêm, đỏ nâu; phe đặc biệt: accent theo DS; hòa: trung tính, không trophy giả. Với nhiều người đồng thắng, show tất cả ghế thắng (có thể expand), không lấy 1 người làm đại diện duy nhất. Không có data thời lượng thì bỏ ô hoặc ghi unknown. CTA “Hé lộ thân phận”, “Xem toàn bộ kết quả”, “Trình chiếu” nếu published eligible. Không autoplay âm thanh, không confetti neon, không animation blocking.

### 3.2 The Great Reveal — Character cards

Grid theo ghế ổn định (không tự xáo theo phe). Có danh sách tất cả ghế, tên, lá bài, phe cuối, alive/dead text/icon, winner badge theo winner.seats. Mặt sau sử dụng `public/roles/back.webp`. Shared: ban đầu úp để người điều khiển có thể lật từng ghế/nhóm, lật tất cả ngay, không reveal bắt buộc theo thời gian; Personal: ưu tiên hiển thị tất cả hoặc lựa chọn lật, chỉ là presentation state, không phải security boundary. Tách reveal visual state theo gameId/view, không thay đổi dữ liệu. Không ẩn role trong DOM và gọi đó là bảo mật sau publish; trước publish không cấp snapshot cho người chơi. Double Face hiển thị đúng 2 lá theo thứ tự + ruleset, trạng thái và người thắng riêng. Initial role/faction khác final: hiển thị “Ban đầu → Cuối ván”; nhiều transitions dùng event đã ghi nhận, có nhãn “đã ghi nhận”. Không tạo lịch sử từ 2 điểm đầu/cuối. Dùng `RoleArt`, existing card primitives, tham khảo RoleInspectionDialog nhưng không gắn public routing `/roles/[id]` vào private recap. Detail dialog nếu cần phải đọc frozen roster, không nhảy khỏi recap; escape, focus trap, return focus.

### 3.3 The Untold Story — Story Chapters

Tái sử dụng mô tả event hiện có, chuẩn hóa formatter song ngữ theo structured facts tại HEAD. Không nội suy văn phong bằng LLM. Nhóm setup, đêm/ngày N, finish. Mỗi chương có 1–3 câu nổi bật có chứng cứ + expand toàn bộ facts đã ghi nhận. Giữ sequence; nếu cùng một đêm có morning trước investigation trong log, không tự đổi thời điểm. Dùng wording “được ghi nhận trong đêm N” chứ không mô tả chính xác thứ tự tại bàn. Distinguish action/acknowledged investigation/explicit outcome/transition/death/revive. Hai vote cùng ngày có nhãn lượt 1, lượt 2 nếu có; tally null abstentions ≠ 0; không tổng hợp votes thiếu thành 0. Các role information khác phải bám enum mới nhất, không hardcode chỉ 4 loại cũ. Khi actor thiếu, dùng cách nói trung tính; không gán ghế. Với ván 30 đêm, collapsed chapter list, mở theo nhu cầu, không mount mọi artwork. Không thêm playback scrubber, auto-play timeline hoặc tính lại engine (14C).

### 3.4 The Plot Twist — deterministic highlights

Highlight model proposal (UI domain only; không đổi Chronicle schema): `id`, `kind`, `phase`, `evidenceIds`, `seats`, `titleKey`, `bodyKey`, `params`. Pure function `buildHighlights(snapshot)` takes valid published snapshot only. Stable ID derived from gameId + kind + event IDs. Deterministic sort theo priority cố định, sequence và stable tie-break. Không random, không gọi server. Mỗi highlight truy về ít nhất 1 event ID, hoặc final roster/winner snapshot reference đối với outcome tĩnh (ghi rõ evidence type). Link “Xem diễn biến” mở chương chứa evidence. Dedup cùng evidence/kind; max 3 trên overview, có thể show all nhưng giới hạn UI hợp lý. Không cố đủ 3; empty state “Chưa có khoảnh khắc nổi bật được ghi nhận”. Không chấm MVP, đoán lời nói dối hay quy trách nhiệm người chơi. Cùng dữ liệu cho VI/EN và Shared/Personal.

| Candidate | Evidence tối thiểu | Không được làm |
|---|---|---|
| Một đêm bình yên | morning.deaths === 0 ở phase night | Không suy từ thiếu death event, không nói không ai từng chết nếu có revive |
| Người bảo hộ thầm lặng | explicit nightOutcome guarded | Không suy từ guard target trùng bite nếu thiếu outcome |
| Bình cứu đúng lúc | explicit nightOutcome saved | Không nói sống đến cuối ván nếu sau đó chết |
| Vết cắn chưa phát tác | explicit specialOutcome biteDeferred | Không đoán lúc phát tác hoặc người gây ra |
| Lời ban phước | explicit specialOutcome blessed | Không suy từ việc chọn mục tiêu ban phước |
| Thân phận đổi thay | identityChange role/faction trước/sau khác nhau | Không nói nguyên nhân nếu source chỉ cho biết phase commit |
| Kết quả soi bất ngờ | investigation verdict + role/faction tại đúng thời điểm có evidence đủ | Không so với final role để kết luận sai lệch lịch sử; fixture lycan chỉ được ghi nhận verdict và thân phận cuối độc lập |
| Phát súng cuối | hunter có seat != null | Chỉ nói đã chọn/bắn theo nghĩa fact; death chỉ nếu có explicit compatible cause/seat evidence |
| Hai lần biểu quyết | hai vote cùng ngày, voteIndex 1 và 2 | Không đếm hai event retry thành hai vote |
| Trở lại ngôi làng | revive event | Không nói sống đến cuối ván |
| Người cuối cùng còn sống | roster đúng một alive (snapshot authority) | Không gọi người đó thắng nếu không trong winner.seats |
| Chiến thắng đặc biệt | winner facts/label/seats rõ ràng | Không nói “ngoài dự đoán” như xác suất hoặc ý định thật |

Rule “treo nhầm Tiên tri”: chỉ bổ sung nếu có vote + death liên quan và vai Tiên tri tại thời điểm đó được chứng minh; nếu không, chỉ mô tả quyết định biểu quyết. Không dùng finalRoleId để đoán. Với chronology partial, lời kể chỉ nêu những fact có chứng cứ; không tuyên bố không có sự kiện vì log thiếu.

### 3.5 Another Night Awaits

Host giữ rematch button/confirmation theo flow cũ. Player không thấy control host-only; hiển thị chờ hoặc về phòng. Các chức năng 14C/D/E chưa có thì không tạo CTA chết hay hứa lưu thành công. Có điểm tích hợp component props nội bộ, không thêm route/API. Không bắt buộc đọc hết recap trước khi rematch.

## 4. Shared Epilogue

Shared là presentation mode trong cùng client đã được phép xem published snapshot, không phải spectator session. Có thể screen mirror thiết bị hoặc dùng fullscreen API từ user gesture; nếu không được hỗ trợ, responsive presentation vẫn hoạt động. Không phát token/QR room hoặc host dashboard, không có control recovery/transfer/secret. Nút “Trình chiếu” mở chế độ chỉ chứa published data; khi thoát không mất vị trí/tab; không auto fullscreen. Host và participant có thể trình chiếu trên thiết bị của mình nếu đã nhận authorized snapshot; chỉ host có quyền rematch ở view bình thường. Trong Shared chỉ có navigation/reveal, không destructive action; thoát mode rồi rematch. Không gửi sự kiện reveal qua server và không đồng bộ thiết bị. Không thêm link cho người ngoài.

Bố cục 16:9: title lớn, ít chữ, số ghế rõ, controls previous/next/reveal all/exit; 20 ghế chia trang theo mật độ đọc, hiển thị chỉ số trang; 2 lá Double Face không crop. Ván dài chia chương và trang; không cuộn tự động. Keyboard arrows (không chặn phím trong input/dialog), Esc theo dialog/fullscreen behavior, Tab reachable; phím Space không gây double-trigger khi focus nút. Tôn trọng reduced motion. Ở mobile landscape hoặc trình chiếu 4:3 vẫn có layout fallback. Privacy: tên ghế có toggle ẩn tên trong Shared (mặc định seat only đề xuất), không chỉnh snapshot, vẫn hiển thị vai và kết quả. Không hứa ẩn trước người đã nhận full published snapshot. Khi bật tên hiển thị nhắc đang trình chiếu cho người xung quanh.

### Rematch và pinning

Khi client đang xem một published snapshot đã được cấp quyền, giữ bản immutable trong memory của recap session theo gameId/publicRevision (không lưu browser storage). Nếu room rematch trong khi view còn mở, không tự ghi đè snapshot cũ; hiển thị “Phòng đã bắt đầu ván mới” và CTA về ván hiện tại. Nếu host chủ động rematch, flow thành công đưa host về lobby theo hành vi hiện tại; không chặn bằng recap. Player chọn đọc tiếp hoặc trở về. Khi thoát phòng, sign-out/session invalidated, chủ động chuyển game hoặc unmount phiên recap, release pin. Không giữ snapshot nhiều ván; không lấy lại sau refresh/tab close/TTL. Nếu client chưa nhận bản công bố trước rematch, nói rõ không thể truy xuất từ lịch sử. Quyền bị thu hồi/phiên thay đổi => clear view theo auth policy; không bảo đảm thu hồi dữ liệu đã được người dùng nhìn thấy. Legacy không tự cấp gameId giả.

## 5. UI system và responsive

Personal: hero compact trên mobile; tab/step nav Overview/Cards/Story/Highlights dễ truy cập; CTA về phòng luôn rõ, không che content. Desktop bố cục editorial, không dashboard nhiều KPI. Shared: layout ít chi tiết, đọc ở khoảng cách xa, tên dài wrap/truncate có cách xem đủ, không phụ thuộc màu. Dùng token/font/artwork existing (không gửi font ra ngoài repo), artwork 3:2 object-fit contain, width/height tránh layout shift, lazy load card images ngoài viewport. Dùng cùng component presentation với prop mode thay vì hai domain khác nhau. Motion 120–250 ms đề xuất cho transition ngắn, không bắt buộc; reveal stagger có skip, rapid click an toàn, không delay input. Reduced motion tắt flip/tilt/transform/auto scroll; không âm thanh tự phát. Touch targets mục tiêu ≥44 CSS px; 200% text, VI/EN, screen reader announcement ngắn sau reveal (không đọc đồng thời 20 lá). Duy trì focus khi chương thay đổi; không trap focus ngoại trừ dialog. Body scroll không bị khóa khi exit. Fullscreen failure xử lý graceful.

## 6. Architecture proposal

Tái sử dụng `components/FinishedGame.tsx` làm entry/orchestrator, tách theo trách nhiệm nếu hợp lý. Giữ preview path cũ riêng. Gợi ý:

- `lib/chronicle/epilogue-view-model.ts`: adapter V1 read-only, grouping, safe formatting inputs, UI eligibility; tận dụng lib/chronicle.ts hiện có (không tạo trùng tên path gây resolution ambiguity).
- `lib/chronicle/highlights.ts`: pure deterministic rules + evidence refs.
- `components/chronicle/EpilogueShell.tsx`, `Verdict.tsx`, `RevealGrid.tsx`, `StoryChapters.tsx`, `Highlights.tsx`, `SharedEpilogue.tsx`, `FinalActions.tsx`.
- `useEpilogueSession` hoặc state hook tại owner route phù hợp để pin snapshot khi room state thay đổi; không nhồi logic vào host/[code]/page.tsx hoặc API. Kiểm tra lifecycle parent khi rematch; component unmount thông thường không thể giữ session nếu user vẫn cần đọc, nên đặt owner ở stable authorized view boundary. Clear auth/session change. Không tạo bộ nhớ global cross-user/cross-room. Không persist.
- Reuse current i18n and icons. Names as text, no dangerouslySetInnerHTML; validate allowed roles/assets, no user-provided external URLs. No credentials in props rendered to DOM, console, URL, telemetry, or prototype fixture. No network writes for presentation actions. Avoid extra dependencies.

## 7. Implementation phases

0. Audit & baseline: integration gate, verify 11 fixture at HEAD, inventory existing FinishedGame consumers and preview/publish transitions; list unsupported event types. Run baseline unit/TS/build and relevant E2E. Identify unknown-unknowns.
1. Prototype: two visual approaches (A editorial storybook, B compact cinematic chapters); use real artwork, synthetic sanitized fixture only, compare actual viewport screenshots and ability to skip/reveal/read/return. Choose one consistent UI, not two permanent themes. Include Shared 16:9 and Personal 360/390. No production routing changes yet.
2. Pure modules: adapter, story formatter, highlight rules/tests, coverage labels, no API/schema change. Fixtures validate contract at HEAD. Add adversarial fixtures separately (preview/invalid/unsupported); do not modify originals to make tests pass.
3. Personal integration: published V1 path, legacy and preview preserved, winner/roster/story, skip/nav/CTA, pinned snapshot. Test role and auth paths.
4. Shared mode: screen presentation + reveal controls + fullscreen fallback + privacy toggle, keyboard and exit. Test rematch and session invalidation.
5. Polish & verification: measure production build, run full regression; update report and handoff. No deployment until authorized and 14A Redis gate assessed.

## 8. Acceptance matrix (proposed)

| ID | Acceptance | Evidence |
|---|---|---|
| B01 | Preview remains host-only; no Shared/public recap before confirmed publish | API/DOM E2E |
| B02 | Valid authorized V1 works for host and participant; invalid/unsupported fail closed or safe server legacy | unit + API/E2E |
| B03 | Legacy recap and old rooms remain usable without fabricated identity/time | fixture + E2E |
| B04 | Winner seats authoritative incl dead winner, co-winner, solo, couple, tie/null as supported | fixtures |
| B05 | Frozen roster and exact ordered Double Face hands | fixtures/browser |
| B06 | Identity changes, role/faction history and partial label correct | fixtures |
| B07 | Counts distinguish death/revive/final eliminated; null duration not invented | unit |
| B08 | Story groups sequence, setup/day/night/finish and dual vote correctly | unit/browser |
| B09 | Historical verdict rendered as recorded, no final-role inference | unit/fixture |
| B10 | Action vs outcome vs transition clear; holder absent handled | unit |
| B11 | Highlights deterministic, traceable, deduped; no false causality | unit evidence rules |
| B12 | No highlights on insufficient evidence; unsupported event no crash | negative tests |
| B13 | Personal direct navigation and skip; no blocked rematch | E2E |
| B14 | Shared manual reveal/reveal all, 20 seats legible, Double Face | browser screenshot |
| B15 | Shared no credentials/host actions, no new public endpoint | source/DOM/security |
| B16 | Fullscreen support/fallback/exit and restore state | browser |
| B17 | Shared hide names defaults, toggle correctly; no snapshot mutation | unit/browser |
| B18 | Rematch while reading keeps authorized memory copy, explicit return; no accidental new game mutation | E2E host/player |
| B19 | Refresh/exit/auth loss/room switch no stale snapshot leak; no fake history | E2E |
| B20 | Multi-tab, transfer, lost response, CAS and retry unchanged | reliability regression |
| B21 | 360x640,390x844, tablet, laptop low height, 1440x900,1920x1080, landscape; long names and 200% text | browser + device evidence |
| B22 | Keyboard, focus, screen reader, touch ≥44px target, reduced motion, no autoplay | automated + manual |
| B23 | Production build perf and payload regression vs baseline; 30 nights/20 players | measurement |
| B24 | All 11 handoff fixtures at HEAD + negative cases; unit, TS, build, full E2E final same revision | report |

Device-only verification may remain NOT RUN and move to SPEC-13 if unavailable, never silently PASS. No fixed total runtime claims. Proposed performance targets (verify on matched production local setup, cold/warm, 5+ runs): no extra API mutations/read polling due to presentation; no new eager JS on gameplay routes beyond reasonable budget (target ≤20 KiB gzipped increase on recap route, report actual and justify variance); navigation/reveal response p95 ≤100 ms excluding image network, no forced animation blocking; long-game view not mount all card art/chapter details; report bundle/transfer and median/p95 with sample count. These are targets, not existing measurements.

## 9. Unknown–Unknown checklist

- Preview fails or loses response, publish twice, stored V1 malformed, old writer fallback, partial data, invalid event enum, stale locale; validate authorization before view.
- Dead player is winner; several different winners; null faction; game cancellation unsupported; role changed multiple times; hand order; names duplicate/emoji/long/XSS string; legacy role asset missing.
- Same target selected twice, action but outcome absent; guard/save collisions, delayed effects, duplicate death separated by revive, no evidence of real timing; missing vote tally, zero vs null, two votes same day.
- Rematch/reset/TTL during reveal; stale room poll; player never received snapshot; refresh while presenting; auth loss/host transfer; two tabs; same room code reused; different gameId; browser back/forward; memory pin release.
- Rapid next/prev, resize mid-animation, fullscreen denied or ESC, screen reader reads too much, large text, keyboard focus, small viewport, reduced motion, audio preferences, slow artwork loading, device offline after publish.
- Shared name privacy, screenshots by viewers (cannot prevent), no host token/room secret in visible UI, no public lookup, no raw event JSON, no persistent archive until 14D.
- Long game, 20 players, 30 nights, malformed historical record, incomplete translations, repeated highlight references. No inferred missing chapter or overclaim.

## 10. Handoff and Definition of Done

Create `Spec/spec-14b-verification.md`: baseline/final commit, actual data contract revision, fixture IDs & results, screenshot before/after for Personal and Shared, choice of prototype + reasoning, all B01–B24 PASS/PARTIAL/NOT RUN with evidence, measurements and sample setup, failure logs, known issues, changes from spec. Keep source/evidence packaging separate using existing scripts. Do not mark COMPLETE until agreed acceptance gates met. Distinguish local verification from production and human playtest. 14A mixed-version Redis and rollback remain separate release gate; no production deploy without user approval. Document data/view-model boundaries for 14C playback, 14D archive, 14E export; they must not consume preview, invalid, or ineligible legacy. No storage/history API introduced by 14B.

Product decision: prioritize useful and truthful reveal over effects. Shared presentation is an optional view, not a new game mode. If a feature requires modifying gameplay or Chronicle schema, stop that feature, report why and propose separate scope; do not silently broaden 14B.
