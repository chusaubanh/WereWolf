# WereWolf — SPEC-10A: Interactive Card Inspection & Character Library
**Trạng thái:** Đề xuất triển khai, chưa nghiệm thu\
**Đối tượng:** Design, Frontend, QA và AI Agent\
**Phụ thuộc:** SPEC-10 Interactive Web Experience; độc lập với SPEC-11\
**Baseline đã đọc:** ZIP 769a36d; phải đối chiếu HEAD trước khi chỉnh sửa.

## 1. Mục tiêu

Biến thư viện nhân vật thành trải nghiệm khám phá bộ bài: bấm một lá để xem cận cảnh artwork, phe, năng lực, luật và các bộ bài; duyệt lá khác ngay trong overlay; đóng lại và tiếp tục đúng vị trí cũ. Cảm giác như kiểm tra vật phẩm trong game Gothic Medieval Woodcut, không phải cửa sổ thông báo SaaS.

Không thay luật, dữ liệu vai, API phòng, gameplay, God View, Mortal View, cơ chế giữ để xem bài bí mật hoặc Deck Builder trong lobby. Không thêm bộ bài, artwork hoặc hệ thống sưu tầm tài khoản. Không yêu cầu hoàn tất SPEC-11 trước khi làm.

## 2. Hiện trạng xác minh

- `components/RoleCard.tsx`: link `/roles/${id}`, dùng `RoleArt`, heading và badge tùy ngữ cảnh.
- `components/InfoPages.tsx` — `RolesPage`: lọc theo phe, bộ bài, tìm tên VI/EN; `faction` và `deck` đồng bộ query bằng `history.replaceState`, từ khóa chỉ nằm trong state. Kết quả theo `ROLE_ORDER`.
- `components/DeckShowcase.tsx` — `DeckDetail`: danh sách vai theo thứ tự `deck.roles`.
- `app/(info)/roles/[id]/page.tsx`: canonical detail, static params, metadata, kiểm tra ID và notFound.
- `components/RoleDetail.tsx`: tên hai ngôn ngữ, phe, short, rules, bộ bài, tối đa bốn nhân vật cùng phe; fallback ảnh lỗi. Hiện có state `broken` cần reset khi đổi ID.
- `app/(info)/layout.tsx`: layout chung với SiteNav, SiteFooter; chưa có modal slot trong bản đọc.
- `components/RoleArt.tsx`: artwork landscape 510×340 được crop cho card portrait; không giả định asset là ảnh lá bài 2:3 hoàn chỉnh.
- `lib/roles.ts`, `lib/deck-collections.ts`, `components/Language` và `lib/translate`: nguồn dữ liệu/dịch hiện hành.
- `tests/pages-browser.mjs`: kiểm tra route, filter query, song ngữ, 404 và overflow; cần mở rộng chứ không xóa assertion hợp lệ.
- package.json có Next.js, Motion, React, Playwright; không cần thư viện 3D hoặc animation mới. AGENTS.md yêu cầu đọc tài liệu Next trong node_modules/next/dist/docs trước khi sửa.

## 3. Luồng sử dụng bắt buộc

| Điểm bắt đầu | Hành vi | Danh sách duyệt |
|---|---|---|
| `/features` | Click card mở overlay, URL nhân vật có thể chia sẻ | Kết quả đang lọc/tìm, đúng thứ tự hiển thị |
| `/decks/[id]` | Click card mở overlay trên trang bộ bài | Thứ tự vai của bộ bài đó |
| `/roles/[id]` truy cập trực tiếp, refresh hoặc mở tab mới | Trang chi tiết đầy đủ | Không ép mở overlay khi thiếu trang nguồn |
| Link từ nơi khác | Giữ điều hướng thông thường, trừ khi được opt-in và kiểm thử | Không áp dụng ngầm toàn site |

Ví dụ: lọc phe Dân làng, tìm tên, cuộn đến Tiên tri → mở modal → Next → đóng → giữ filter, search, scroll. Trình duyệt Back đóng overlay về trang nguồn trong một bước, Forward mở lại lá vừa xem. Refresh URL nhân vật hiển thị trang đầy đủ thay vì lỗi/overlay thiếu nền. Ctrl/Cmd-click, middle click và mở tab mới giữ hành vi link tự nhiên.

Danh sách duyệt là snapshot các ID ở thời điểm mở (không tự chuyển sang toàn registry). Previous/Next không vòng ở biên, có nút disabled và số thứ tự n/N. Một kết quả: không có điều hướng hữu dụng. Related card nằm ngoài snapshot: cho phép xem trong cùng overlay, ghi rõ ngoài danh sách đang lọc, không hiển thị index giả; cung cấp nút quay về lá trước đó trong danh sách và không đổi filter. Không xếp nhiều modal. Link bộ bài mở route thật, đóng overlay; Back phải nhất quán với history đã chọn.

## 4. Thiết kế UI

### Desktop (đề xuất >= 900px, điều chỉnh theo nội dung)

- Backdrop tối, blur nhẹ nếu thiết bị đủ khả năng; trang nguồn vẫn nhận diện được nhưng inert.
- Panel tối, viền Antique Gold nhẹ, rộng khoảng 880–1040px, giới hạn theo viewport, chiều cao tối đa theo dvh. Artwork bên trái khoảng 35–42%, thông tin bên phải. Cột thông tin có scroll nếu dài, nút đóng và thanh điều hướng luôn dễ tìm.
- Thứ tự đọc: phe → tên chính → tên ngôn ngữ còn lại → mô tả năng lực → luật chi tiết đầy đủ → bộ bài → nhân vật cùng phe. Dùng dữ liệu gốc, không tự viết lại luật.
- Previous/Next rõ ràng, bộ đếm và nút X vùng chạm tối thiểu 44px; thêm link/nút mở hoặc sao chép đường dẫn trang đầy đủ nếu hữu ích. Sao chép link có feedback VI/EN, fallback link thường khi clipboard không khả dụng.
- Giữ typography, token, texture, artwork và nhận diện SPEC-10. Không neon, không flare, không glassmorphism quá mức. Không crop mất chủ thể hoặc đặt chữ luật trên artwork. Không vẽ lại 53 lá.

### Mobile / tablet

- Overlay full-screen hoặc gần full-screen; dùng 100dvh có fallback, safe-area-inset và xử lý thanh địa chỉ động. Không popup nhỏ giữa màn hình.
- Header sticky: đóng, bộ đếm. Artwork có chiều cao responsive, không chiếm toàn bộ màn hình; tên, phe và năng lực nhìn thấy sớm. Cuộn dọc để đọc luật; Previous/Next dễ bấm một tay, không che nội dung. Không overflow ngang.
- Swipe ngang chỉ trong vùng artwork/điều hướng; khóa hướng sau ngưỡng hợp lý (gợi ý 45–60px), không bắt gesture trên văn bản, nút, link hoặc cuộn dọc; không chặn gesture Back của hệ điều hành. Mọi swipe có nút thay thế.
- Khi đổi nhân vật, scroll nội dung về đầu, giữ nguyên scroll trang nguồn. Khi đóng, restore scroll và focus card mở ban đầu (fallback focus heading/list nếu card không tồn tại).

### Motion

- Ưu tiên shared-element expand từ card nếu có thể thực hiện ổn định với Motion sẵn có; fallback fade/scale 150–250ms. Khi Next/Previous dùng slide/fade nhẹ, không chạy lại animation mở toàn modal.
- Card flip là tùy chọn polish sau khi core đạt; không lật giả từ mặt sau nếu không có asset phù hợp. Không kết hợp tất cả flip/zoom/tilt cùng lúc. Subtle tilt desktop pointer fine, tối đa khoảng 3–5 độ, không ảnh hưởng bố cục/hit target; không chạy trên touch. Không âm thanh tự phát.
- `prefers-reduced-motion`: bỏ flip, tilt, shared-element, animation không thiết yếu; không trì hoãn việc đọc hoặc đóng. Hỗ trợ click nhanh, đóng khi animation chưa kết thúc, resize, rotate, chuyển tab.

## 5. Kiến trúc kỹ thuật

### 5.1. Routing và history

Ưu tiên Next App Router parallel route + intercepting route trong scope `(info)`, sau khi đọc docs phiên bản đã cài và thử prototype. Cấu trúc ứng viên (không phải path bắt buộc nếu HEAD khác):

```
app/(info)/layout.tsx                         # render children + modal slot
app/(info)/@modal/default.tsx                # null khi truy cập trực tiếp
app/(info)/@modal/(.)roles/[id]/page.tsx      # intercept canonical role route
app/(info)/@modal/[...catchAll]/page.tsx      # reset slot khi đi route khác
app/(info)/roles/[id]/page.tsx                # giữ trang canonical
```

Xác minh hành vi intercept từ `/features` và `/decks/[id]`, phạm vi intercept toàn layout, slot persistence trên soft navigation, xử lý root/default nếu cần. Không tự giả định mẫu route trên giải quyết hết; nếu ảnh hưởng các link ngoài scope, dùng route-aware client controller với history integration được Next hỗ trợ và kiểm thử tương đương, ghi lý do trong verification. Không trộn hai cơ chế sở hữu history.

Contract: mở lần đầu thêm một history entry; đổi lá trong cùng phiên replace entry (không tạo 20 bước Back); đóng bằng Back nếu có nguồn hợp lệ do chính phiên này tạo, không back ra website ngoài nếu thiếu context. Back/Forward, reload, direct link, soft navigation phải có test. Không đọc private internals của Next history state, không ghi đè state router. Kiểm tra effect filter hiện có dùng `history.replaceState(null, ...)`: tránh effect ghi URL `/roles/[id]` hoặc xóa query/filter khi nền còn mounted; URL filter chỉ cập nhật khi đúng trang nguồn. Giữ query, search state, scroll, locale và snapshot duyệt khi Back/Forward trong cùng phiên. Có fallback trang đầy đủ nếu mất context. Không dùng localStorage để lưu thông tin vai bí mật.

### 5.2. Component và dữ liệu

- Tách phần nội dung dùng chung từ `RoleDetail` thành view/presenter có variant `page`/`modal`; không lặp rules, short, faction, related/deck derivation. Giữ metadata và static params ở route page.
- `RoleCard` giữ anchor thật; opt-in mở overlay qua context/props có scope, không intercept modifier/middle click, không ảnh hưởng những nơi khác. Tránh nested interactive elements.
- `RoleInspectionDialog` quản lý a11y, focus, keyboard, scroll, motion. Session controller nắm source, ordered IDs, current ID, return focus. Chỉ một modal, một listener điều hướng; cleanup khi đóng/unmount.
- Validate role ID bằng registry (Object.hasOwn), validate danh sách/nguồn. Không fetch thêm API cho dữ liệu có sẵn. Reset image error state theo id, dùng key hoặc state gắn id; không tái dùng trạng thái broken của lá cũ. Ảnh lỗi có fallback tên nhân vật, vẫn đọc luật và đổi lá được.
- Dùng `RoleArt` và Next Image với sizes phù hợp viewport, ảnh đang xem ưu tiên hợp lý, prefetch tối đa hai lá lân cận nếu cần và không ảnh hưởng mạng yếu/data saver; không preload 53 ảnh hero. Không fetch dữ liệu game/room.
- CSS scope riêng; tránh đụng layout gameplay. Dùng design token hiện hành, `useTranslate` và cập nhật dictionary cho tất cả label, aria-label, status. Locale đổi khi đang mở không reset session. Không hardcode 53 trong UI.

### 5.3. Accessibility

Dialog có tên accessible, aria-modal đúng semantics, focus trap, Escape đóng, focus return, nền inert (cả bàn phím và screen reader), lock body scroll và khôi phục style/scroll chính xác kể cả iOS. Dùng native dialog nếu phù hợp hoặc primitive đã có; không tự thêm dependency lớn. ArrowLeft/Right khi trong modal và không ở input/textarea/contenteditable hoặc vùng cần phím riêng; không bắt phím toàn trang. Prev/Next disabled ở biên. Live region thông báo tên/index vừa đổi, không đọc toàn bộ dialog mỗi lần. Tương phản WCAG AA mục tiêu; không phân phe chỉ bằng màu. Kiểm tra zoom 200%, text dài EN/VI.

### 5.4. SEO và fallback

Canonical `/roles/[id]`, metadata/static params/404 giữ nguyên. Direct load và mở tab mới có nội dung đầy đủ trên page, không phụ thuộc overlay context. Kiểm tra sitemap nếu có; không tạo URL trùng nội dung để phục vụ modal. Không thêm route SEO giả. JavaScript không hoạt động: anchor vẫn điều hướng đến trang chi tiết (khả năng hiển thị nội dung theo baseline cần xác minh).

## 6. Chia phase triển khai

| Phase | Công việc | Điều kiện qua phase |
|---|---|---|
| A — Audit | đọc AGENTS.md, SPEC-10, HEAD, design token, mọi callsite RoleCard; baseline test và screenshot 390/1440 | xác nhận routing và phạm vi, không đè việc SPEC-11 |
| B — Core | tách view dùng chung, route-aware overlay, click/close/Back/Forward, focus/scroll, desktop/mobile | direct routes/metadata/404 và filter còn hoạt động |
| C — Browse | snapshot, previous/next, related, swipe, keyboard, deep link, error fallback, VI/EN | test boundary, locale và history pass |
| D — Polish | shared-element nếu ổn, tilt/flip tùy chọn, reduced motion, tối ưu ảnh, screenshot | không làm chậm core hoặc giảm accessibility |
| E — QA | unit test, build, browser E2E, performance, regression gameplay | verification report + rủi ro còn lại, không tự deploy |

Core phải usable kể cả khi bỏ hết hiệu ứng polish. Agent không cần chờ thiết kế lại toàn bộ site, không phát triển ngoài phạm vi này.

## 7. Test matrix bắt buộc

| ID | Kiểm thử | Kỳ vọng |
|---|---|---|
| T01 | Mở lá từ /features | Một dialog, đúng artwork/tên/phe/luật, URL canonical |
| T02 | Filter theo phe + deck + search + scroll, mở/đóng | Giữ mọi filter, từ khóa, thứ tự, scroll, focus |
| T03 | Mở từ từng deck | Duyệt đúng vai của deck, không tràn sang vai khác |
| T04 | Next/Prev nhiều lần, Back rồi Forward | Một bước Back về nguồn; Forward mở đúng lá gần nhất |
| T05 | Refresh và direct URL, Ctrl/Cmd-click/middle click | Full detail, metadata đúng, không overlay rỗng |
| T06 | ID không hợp lệ, route khác, deck link | 404 cũ đúng; không giữ overlay ma |
| T07 | Một kết quả, đầu/cuối danh sách, related ngoài filter | Disabled đúng; không index giả, không nested modal |
| T08 | Tab/Shift+Tab, Escape, arrow, focus restore | Dialog trap đúng, nền inert, bàn phím usable |
| T09 | Swipe ngang artwork, scroll dọc luật, gesture sát mép | Không đổi nhầm vai, không chặn cuộn hoặc Back hệ điều hành |
| T10 | 320/360/390/768/1024/1440px, xoay màn, zoom 200% | Không tràn, X luôn tới được, luật đọc đầy đủ |
| T11 | VI/EN, đổi locale khi mở | Dịch đủ, giữ ID/nguồn, không cắt chữ |
| T12 | Reduced motion; click nhanh open/next/close | Không kẹt focus, body scroll hay animation |
| T13 | Ảnh lỗi, mạng chậm, đổi sang lá có ảnh | Fallback đúng, ảnh lá sau phục hồi, luật vẫn đọc được |
| T14 | Nhiều lần mở đóng, Back khi animation chạy, navigation ngoài scope | Không listener leak, modal ma hay history loop |
| T15 | Regression home/decks/features/about/guide/play/host/player | Không thay đổi gameplay, không lộ vai, các luồng cũ hoạt động |
| T16 | Performance baseline/post trên cùng cấu hình | Không eager-load cả registry, không layout shift đáng kể; báo LCP/CLS/JS/network và thời gian mở modal |

Thêm `tests/card-inspection-browser.mjs` hoặc module tương đương vào test:e2e; dùng selectors theo role/label và scope dialog, không phụ thuộc timeout cố định. Cập nhật test cũ chỉ khi hành vi link click được chủ đích đổi, giữ kiểm tra direct detail. Chạy `npm test`, `npm run build`, `npm run test:e2e` theo hướng dẫn repo; nếu thiếu môi trường thì ghi NOT RUN và blocker. Screenshot desktop/mobile, filtered, long rules, related, reduced motion, broken art; không đưa hàng chục ảnh lặp vào git.

## 8. Definition of Done

- Tất cả T01–T15 pass hoặc nêu rõ blocker và giữ OPEN; T16 có số đo so sánh thật, xử lý regression trước khi đóng.
- UI desktop/mobile khớp direction SPEC-10, không buộc dùng motion để đọc luật, không đổi artwork/luật.
- URL canonical chia sẻ được; no regression SEO, filter, VI/EN, focus, history.
- Không thay room API, logic game, vai bí mật hoặc công việc bảo mật SPEC-11.
- Tạo `Spec/spec-10a-verification.md`: commit, phạm vi diff, kiến trúc routing thực tế và lý do, test commands/results, screenshot paths, baseline/post performance, unknown-unknown phát hiện thêm, việc chưa làm. Cập nhật liên kết trong SPEC-10 nếu phù hợp; không tự đánh dấu SPEC-10 hoặc SPEC-11 COMPLETE.
- Không deploy production nếu chưa được phép.

## 9. Điểm cần kiểm chứng thay vì mặc định

Parallel/intercepting routes là phương án đề xuất, chưa được chạy trên HEAD. Layout breakpoint, kích thước panel, giới hạn swipe và animation là thông số thiết kế ban đầu, có thể tinh chỉnh theo prototype. Artwork hiện là landscape nên cần chọn cách crop/contain bằng ảnh thật. Related ngoài snapshot, history replace và việc giữ state filter là quyết định UX được định nghĩa trong SPEC; nếu framework không hỗ trợ ổn định, báo rõ thay đổi thay vì âm thầm giảm yêu cầu. Không coi file này là bằng chứng code đã triển khai.
