# SPEC-10A verification log

## Trạng thái: OPEN

Mọi kiểm thử tự động chạy được ở máy local đều PASS (Chromium trên dev server và trên bản build production; WebKit của Playwright). SPEC-10A chưa đóng vì:

- Chủ dự án đã thử 6 bước trên điện thoại thật qua bản preview (lọc, mở lá, vuốt, Tiếp, đóng giữ vị trí cuộn, cử chỉ back) và báo ổn. Chưa ghi lại model máy và trình duyệt, nên chưa coi là đã kiểm iOS Safari một cách có hệ thống.
- T16 đã có số đo trước/sau thật, không có regression ở JS hay ảnh, nhưng số request của `/features` ở 1440 tăng 103 -> 108 và chưa tìm ra nguyên nhân chắc chắn (mục 6).
- Chưa làm shared-element expand và tilt (mục 3, 5). Đây là polish tùy chọn, core không phụ thuộc.
- Đã merge vào `main` (595eae6) và deploy production sau khi chủ dự án đồng ý. Không đánh dấu SPEC-10 hay SPEC-11 là COMPLETE.

## 1. Commit và phạm vi diff

Nhánh `spec-10a` (tách từ `spec-11` tại `d1f16c9`).

| Commit | Nội dung |
|---|---|
| f43d49b `spec-10a(A)` | audit, baseline, perf baseline, ignore `/screenshots/spec10a/` |
| fc3800a `spec-10a(B)` | overlay core: slot `@modal`, intercept, `<dialog>` native, `RoleView` dùng chung |
| 5d6c4df `spec-10a(C)` | Prev/Next, phím mũi tên, swipe, related ngoài danh sách, live region, preload ảnh kề |
| 498d998 `spec-10a(D)` | cột art desktop, hiệu ứng đổi lá, một dialog duy nhất khi duyệt |
| `spec-10a(E)` | kiểm thử bổ sung, số đo T16, tài liệu này |

`git diff --stat d1f16c9` (mã sản phẩm, không tính `.handoff` và `Spec/spec-11-verification.md` của SPEC-11):

```
app/(info)/@modal/(.)roles/[id]/page.tsx |  13 +
app/(info)/@modal/default.tsx            |   1 +
app/(info)/card-inspect.css              |  72 ++++ (đã tăng sau D)
app/(info)/layout.tsx                    |   7 +-
components/DeckShowcase.tsx              |   5 +-
components/InfoPages.tsx                 |  13 +-
components/Inspection.tsx                |  60 ++++ (đã tăng sau D)
components/RoleArt.tsx                   |  11 +-
components/RoleCard.tsx                  |  23 +-
components/RoleDetail.tsx                |  93 +++--
components/RoleInspectionDialog.tsx      | 201 +++++++++ (đã tăng sau D)
components/site/MoreLink.tsx             |   4 +-
lib/english.ts                           |  10 +-
package.json                             |   2 +-
tests/card-inspection-browser.mjs        | file mới
tests/pages-browser.mjs                  |   7 +-
```

Kiểm tra T15 theo diff, không có thay đổi nào trong các đường dẫn cấm:

```
$ git diff --stat d1f16c9 -- app/host app/p app/play app/api 'lib/manual*' 'lib/game*' lib/store.ts lib/rate-limit.ts 'lib/recovery*' cloudflare
(không có dòng nào)
```

`tests/pages-browser.mjs`: chỉ đổi phần click-through. Click lá bài trong `/decks/classic` nay mở overlay nên test chờ `dialog`, bấm Escape rồi quay về trang bộ bài; thêm chờ hydrate trước khi click. Mọi assertion trang chi tiết trực tiếp (`/roles/witch`, `/roles/seer`, ảnh lỗi, filter, `?faction=wolf&deck=expanded`, 404) giữ nguyên.

## 2. Kiến trúc routing thực tế và lý do

- `app/(info)/layout.tsx` nhận prop `modal` (slot `@modal`), bọc `InspectionProvider`, render `{children}`, `<InspectionHost />` và `<ModalSlot>{modal}</ModalSlot>`.
- `@modal/default.tsx` trả `null`. `@modal/(.)roles/[id]/page.tsx` kiểm `Object.hasOwn(ROLES, id)` (sai thì `notFound()`), có `generateStaticParams`, và chỉ render `<OverlayRoute id>` (báo cho layout biết slot đang ở vai nào).
- `app/(info)/roles/[id]/page.tsx` giữ nguyên: canonical, metadata, static params, 404.
- `InspectionProvider` (client) giữ phiên duyệt: snapshot id theo thứ tự, `sourceHref`, lá đã mở, lá cuối còn trong danh sách. `RoleCard` chỉ mở overlay khi nằm trong `InspectList` (`/features`: mảng đã lọc; `/decks/[id]`: `deck.roles`).
- `InspectionHost` render đúng một `RoleInspectionDialog` (native `<dialog>` + `showModal()`), nằm trong layout chứ không nằm trong trang slot.

### Lệch so với spec: không dùng `@modal/[...catchAll]`

Docs Next khuyên một trang catch-all trong slot để đóng overlay khi đi route khác. Đã thử và bỏ vì: trong `next dev` nó làm các route chưa được compile trả 404 (hard load `/play`, `/support`, `/host/ABCD` đều 404, trong khi `/` và các trang `(info)` vẫn 200). Production không bị. Sau khi bỏ catch-all, cả ba route trở lại 200 trên dev. Thay bằng `ModalSlot` (hiện slot chỉ khi `usePathname()` bắt đầu bằng `/roles/`) và `InspectionHost` (cùng điều kiện). Kết quả giống: overlay biến mất khi đi sang route khác.

### Vì sao dialog nằm trong layout (phát hiện ở phase D)

Segment `[id]` được React remount mỗi khi đổi id. Khi dialog nằm trong trang slot, mỗi lần Prev/Next dialog bị đóng và mở lại, focus nhảy về nút Đóng, animation mở chạy lại, khóa cuộn được dựng lại. Chuyển dialog lên layout, trang slot chỉ báo id: dialog là một phần tử duy nhất suốt phiên duyệt (test `dataset.mark` giữ nguyên sau Next).

### Quyết định cho các link `/roles/*` ngoài danh sách

Next chặn mọi soft navigation tới `/roles/[id]` từ trong `(info)`, và cả từ `/` (đã thấy overlay hiện trên một trang trống). Vì vậy:

- `RoleCard` ngoài `InspectList`/`InspectRelated` là `<a>` thường (tải đầy đủ).
- Link chip ở trang `/about` (FactionExplorer) là `<a>`.
- `MoreLink` dùng `<a>` khi `href` bắt đầu bằng `/roles/` (các link "Xem chi tiết vai" ở trang chủ).
- Card "cùng phe" trên trang chi tiết đầy đủ là `<a>`; trong overlay là `Link replace`.
- Ctrl/Cmd/Shift-click giữ hành vi gốc (đã test: mở tab mới, trang nguồn không đổi).

## 3. Quyết định rủi ro 1-8

1. **Render tĩnh.** Bảng route trước/sau cùng là `○` cho `/`, `/about`, `/decks`, `/features`, `/how-to-play`, `/play`, `/support`, `●` cho `/decks/[id]`, `/roles/[id]`; `ƒ` chỉ ở `/api/room`, `/host/[code]`, `/p/[code]` như trước. Thêm một dòng `●` cho `/(.)roles/[id]` (có `generateStaticParams`). Chứng cứ: `.handoff/spec10a-build-before.txt`, `-after-B.txt`, `-after-C.txt`, `-after-D.txt`, `-after-E.txt`.
2. **`default.tsx`.** Cần `@modal/default.tsx`. `children` của `(info)` không cần: không thêm thì `/zzz-nothing` và `/roles/nope` vẫn 404 (có test).
3. **Đóng khi điều hướng.** Xem mục 2. Đã test: chip bộ bài, `router.push('/about')`, Back/Forward, bad id soft nav; không có overlay ma, khóa cuộn được nhả.
4. **Bộ lọc mất trên URL.** Giữ bằng phiên trong bộ nhớ (không dùng localStorage/sessionStorage). Phiên còn sau khi đóng nên Back rồi Forward mở lại đúng lá cùng snapshot. **Overlay không có phiên sau khi reload** (chỉ xảy ra khi Forward vào URL overlay sau reload): vẫn hiện overlay, không có bộ đếm và Prev/Next, Đóng đẩy `/features`. Reload ngay trên URL overlay thì hiện trang đầy đủ (có test).
5. **`history.replaceState(null, …)`.** Lần ghi no-op lúc mount (cùng URL) làm hỏng Back khỏi overlay (URL đổi mà overlay không đóng). Sửa: chỉ ghi khi URL thật sự đổi và chỉ khi `location.pathname === "/features"`. Đã test đổi filter, mở, Back, Forward, Back.
6. **Hợp đồng history.** Mở = một push; Prev/Next/related/quay về lá = `router.replace(..., { scroll: false })`; đóng = `router.back()` khi có phiên, ngược lại `router.push("/features")`. Chứng cứ: `history.length` +1 sau khi mở và không đổi sau nhiều lần Prev/Next; một Back về nguồn. Bấm Prev/Next nhanh dùng ref "lá đã yêu cầu" để không nuốt lần bấm khi URL đã đi trước lần render.
7. **Link `/roles/*` ngoài scope.** Mục 2.
8. **Ảnh lỗi theo từng vai.** `Art` remount bằng `key` theo id (cả trang và overlay); đã test lỗi -> tốt -> lỗi lại.

## 4. Ma trận kiểm thử

Lệnh: `WEREWOLF_TEST_URL=http://127.0.0.1:3000 node tests/card-inspection-browser.mjs` (nằm trong `npm run test:e2e`). Dòng PASS duy nhất của file: `PASS: card inspection overlay: open, close, history, filters kept, focus, inert, modifier clicks, 404s, widths, VI/EN, deck browse, Prev/Next replace history, related outside the list, swipe, reduced motion, broken art, 10 open/close cycles`.

| ID | Kết quả | Chứng cứ |
|---|---|---|
| T01 | PASS | một `dialog[open]`, tên accessible "Tiên tri", phe, tên EN, luật, chip bộ bài, ảnh; URL `/roles/seer`; không có h1 thứ hai |
| T02 | PASS | lọc phe + bộ bài + tìm "t" + cuộn; đóng bằng X, Back, Escape: giữ query, ô tìm, thứ tự danh sách, `scrollY`, focus về đúng lá |
| T03 | PASS | cả ba bộ bài duyệt đúng `deck.roles` theo thứ tự, không tràn sang vai khác, không vòng ở cuối |
| T04 | PASS | `history.length` +1 sau mở và sau 8 lần Prev/Next; một Back về `/features`; Forward mở lại lá 5/53 và Next/ArrowLeft vẫn chạy |
| T05 | PASS | `/roles/seer` trực tiếp và reload: trang đầy đủ, không `dialog`; Ctrl/Meta-click và Shift-click mở tab mới, trang nguồn không đổi; link liên quan trên trang đầy đủ là tải đầy đủ |
| T06 | PASS | `/roles/nope`, `/roles/constructor`, `/zzz-nothing` = 404; chip bộ bài, `router.push('/about')`, bad id soft nav không để lại overlay; link từ `/about` và `/` mở trang đầy đủ |
| T07 | PASS | danh sách một lá: không Prev/Next, ArrowRight vô tác dụng; lá đầu có Prev disabled; related ngoài danh sách: không có index, không nested modal, `history.length` không đổi, nút "Quay về Tiên tri", filter nguyên vẹn |
| T08 | PASS (Chromium) | 25 lần Tab và 25 lần Shift+Tab không rời dialog; nav không click được; cây accessibility không còn link nav khi overlay mở (CDP); Escape đóng; phím mũi tên không bị bắt trong `input`. Phần cây accessibility chỉ chạy trên Chromium |
| T09 | PASS (giả lập) | swipe ngang trên ảnh đổi lá hai chiều; kéo dọc, bắt đầu ở mép 8 px / 382 px, kéo ngắn, chuột, và trên văn bản không đổi lá; cuộn dọc `.ci-body` vẫn chạy. Dùng PointerEvent giả lập, không phải cảm ứng thật |
| T10 | PASS | 320x640, 360x740, 390x844, 768x1024, 1024x768, 1440x900: không tràn ngang, nút X >= 44 px và trong khung nhìn, dialog vừa khung, luật cuối cuộn tới được; thêm 720x450 (tương đương zoom 200% của 1440x900) và 844x390 (điện thoại ngang) |
| T11 | PASS | bấm EN ngay trong dialog: "Full rules", "Open full page", tên "Seer", URL và phiên giữ nguyên; đóng bằng "Close"; trang nguồn "Showing 53 of 53 cards". Chuỗi `{0}` kiểm bằng `translateEnglish`: "Quay về Seer" -> "Back to Seer", "Tiên tri, lá 3 / 53" -> "Tiên tri, card 3 of 53" |
| T12 | PASS | reduced motion: `animationName` của dialog là `none`, và của nội dung khi đổi lá cũng `none`; chuyển động bình thường: `ci-in` khi mở, `ci-swap-next` khi đổi lá, không chạy khi mở lần đầu; mở, ArrowRight x3, Escape x2 liên tiếp: không kẹt khóa cuộn, `scrollY` và focus đúng |
| T13 | PASS | `witch.webp` bị chặn: hiện tên làm fallback, luật vẫn đọc được; lá kế tiếp có ảnh bình thường; quay lại witch vẫn fallback |
| T14 | PASS | 10 chu kỳ mở/đóng (X, Escape, Back khi animation đang chạy): số listener window/document cân bằng, `history.length` không đổi, không còn `dialog`, khóa cuộn được nhả |
| T15 | PASS | `npm run test:e2e` đủ gameplay/host/player (mục 5) và diff không đụng đường dẫn cấm (mục 1). Không có test gameplay riêng ngoài bộ này |
| T16 | Có số đo | mục 6 |

Kiểm thử bổ sung đã chạy:

- Cuộn của trang nguồn được khôi phục chính xác sau nhiều lần Prev/Next (`scrollY` trước = sau).
- Tên EN dài nhất ("pi", 23 ký tự) ở 390 px, ngôn ngữ EN: không tràn.
- JavaScript tắt (`javaScriptEnabled: false`): link thẻ `seer` tới `/roles/seer` và trang có "Luật chi tiết".
- Neighbour preload: thêm đúng 2 ảnh kề; 0 khi `navigator.connection.saveData`.
- **WebKit của Playwright** (`WEREWOLF_BROWSER=webkit`, bản đã cài sẵn webkit-2388): PASS hai lần liền ở lần chạy cuối. Một lần trước đó thấy `scrollY` sau khi đóng lệch (1739 so với 1917) ở bước T02 ; nguyên nhân chưa được chứng minh (mục 9, điểm 9: có thể do tự cuộn của `click()` hoặc thứ tự cleanup, sau đó đã đổi thứ tự cleanup). Safari không focus nút khi click nên assertion "focus ở lại nút Tiếp" chỉ chạy trên Chromium.

## 5. Lệnh đã chạy và kết quả

- `npx tsc --noEmit`: exit 0 (trước mỗi commit).
- `npm test`: 8 dòng PASS (deck, manual, console matrix, hud, rate limit, recovery, backoff, telemetry), trước và sau.
- `npm run build`: exit 0 ở A, B, C, D, E; bảng route như mục 3.1.
- `WEREWOLF_TEST_URL=http://127.0.0.1:3000 npm run test:e2e`: baseline EXIT 0 (13 dòng PASS riêng biệt); sau C và sau D EXIT 0 (14 dòng PASS riêng biệt, thêm dòng card inspection); lần cuối ở E xem `.handoff/spec10a-e2e-after-E.txt`.
- `tests/card-inspection-browser.mjs` cũng PASS trên bản build production (`next start -p 3100`, đã tắt sau khi xong).
- CI GitHub run 48775059408 trên `spec-10a`: 3 job xanh (limits, verify, managed).
- Sau khi merge: `WEREWOLF_TEST_URL=https://were-wolf-oo.vercel.app node tests/card-inspection-browser.mjs` PASS trên production thật (Vercel deployment ma-18pkn9bsv). Log: `.handoff/spec10a-prod-smoke.txt`.

## 6. Hiệu năng (T16)

Cùng script `.handoff/spec10a-perf.mjs`, bản build production `next start -p 3100`, Chromium, trung vị 3 lần. LCP trên localhost chỉ có ý nghĩa để so trước/sau.

| Trang @ rộng | LCP trước -> sau (ms) | CLS trước -> sau | JS trước -> sau (byte) | Ảnh (byte) | Request trước -> sau |
|---|---|---|---|---|---|
| /features @390 | 124 -> 108 | 0.00027 -> 0.00027 | 261,315 -> 249,940 | 896,104 -> 896,104 | 60 -> 58 |
| /features @1440 | 136 -> 128 | 0.0164 -> 0.0164 | 272,589 -> 261,082 | 2,220,774 -> 2,220,774 | 103 -> 108 |
| /decks/classic @390 | 180 -> 192 | 0.00014 -> 0.00014 | 259,859 -> 248,476 | 715,736 -> 715,736 | 56 -> 55 |
| /decks/classic @1440 | 220 -> 204 | 0.00002 -> 0.00002 | 273,660 -> 262,153 | 749,438 -> 749,438 | 72 -> 72 |

- Không tải trước ảnh của cả registry: byte ảnh lúc load trang y hệt trước.
- JS khi load `/features` giảm ~11 KB (số liệu đo thật, chưa giải thích; chunk của overlay nằm trong layout nhưng tổng truyền tải không tăng).
- Số request của `/features` ở 1440 tăng 103 -> 108 (+5) trong khi các cấu hình khác không tăng. Chưa xác định nguyên nhân (có thể là prefetch chunk route của `Link`); chưa có số byte tăng đi kèm. Không coi là regression đã xử lý.
- Thời gian từ click lá tới khi dialog hiện và ảnh đã giải mã, trung vị 5 lần (`.handoff/spec10a-open-time.json`): 390 px = 34 ms, 1440 px = 36 ms. Đo trên localhost khi ảnh gần như đã nằm trong cache của trình duyệt, nên đây là cận dưới; mạng chậm chưa đo.

## 7. Screenshot

Bộ nhỏ đã commit trong `Spec/spec-10a-screenshots/` (JPEG, ~0.6 MB tổng):

- `overlay-features-390.jpg`, `art-column-1440.jpg` (sửa cột art ở phase D), `overlay-filtered-1440.jpg`, `filtered-list-after-close-1440.jpg`, `overlay-long-rules-390.jpg` (cupid), `overlay-related-outside-390.jpg`, `overlay-broken-art-1440.jpg`.

Bộ đầy đủ (không commit, `screenshots/spec10a/`): `before/` (features, features?faction=village, decks/classic, roles/seer ở 390 và 1440) và `after/` (overlay, lọc, luật dài, related, ảnh lỗi ở 390/1440; `art-column-900|1024|1280|1440.png`).

## 8. Phase D: đã làm và không làm

- **Cột art desktop:** art chiếm 44% bề rộng, giữ nguyên tỉ lệ 3:2, căn giữa theo chiều dọc của cột; cột thông tin cuộn riêng. Đã xem ở 900, 1024, 1280, 1440.
- **Đổi lá:** nội dung (art và cột thông tin) trượt tối đa 20 px theo hướng bấm hoặc mờ dần 160 ms, chỉ dùng `opacity` và `transform`, không chạy lại animation mở; không có chuyển động khi `prefers-reduced-motion`.
- **Shared-element expand: không làm.** Dialog là native top layer được mount qua route intercept; hiệu ứng mở rộng từ vị trí thẻ cần đo vị trí thẻ và đồng bộ với lần mount bất đồng bộ sau khi RSC trả về, dễ lệch khi cuộn/resize và dễ gây nháy. Không đánh đổi độ ổn định; vẫn dùng fade/scale 200 ms. Chưa thử prototype.
- **Tilt: không làm** (tùy chọn). Không có lật thẻ vì không có asset mặt sau.

## 9. Unknown-unknowns tìm thấy

1. `history.replaceState(null, sameUrl)` lúc mount của `RolesPage` làm Back khỏi overlay không đóng overlay (chỉ URL đổi).
2. Interception chạy cả với link từ `/` (ngoài `(info)`), hiện overlay trên trang trống; và với link từ `/about`.
3. `@modal/[...catchAll]` làm dev server trả 404 cho `/play`, `/support`, `/host/*` (chỉ dev).
4. Segment `[id]` remount mỗi lần đổi id: dialog trong slot bị mở lại, mất focus, dựng lại khóa cuộn. Chuyển dialog lên layout.
5. URL (pathname) đi trước state `active` của slot một lần commit: lần bấm nhanh có thể bị nuốt nếu so sánh với id cũ; sửa bằng ref "lá đã yêu cầu".
6. `body` có thuộc tính `style=""` rỗng sau khi mở/đóng thay vì không có thuộc tính; test so sánh chuỗi style hiệu dụng.
7. Release khóa cuộn là cleanup của effect, WebKit chạy chậm hơn một nhịp: test phải poll, không lấy mẫu.
8. Safari không focus nút khi click: logic dời focus khi nút Prev/Next bị disabled ở biên chỉ kích hoạt khi focus rơi về `body`.
9. **Lỗi CI `scrollY` = 41 thay vì 0 (GitHub CI, `tests/card-inspection-browser.mjs` dòng ~417, khối T12 "mở, Next, đóng nhanh") là lỗi của TEST, không phải của sản phẩm.** Test đọc `y0` trước khi `click()` thẻ thứ 3; Playwright tự cuộn thẻ vào khung nhìn khi nó bị che một phần, và trên runner Linux font khác nên thẻ nằm lấp dưới nếp gập, trang cuộn 41 px trước khi dialog mở. Dialog khôi phục đúng 41 px. Tái hiện cục bộ bằng cách hạ chiều cao viewport của khối T12 xuống 420 px: thứ tự cũ cho `466 !== 0`, thứ tự mới (`scrollIntoViewIfNeeded()` rồi mới đọc `y0`, rồi click) PASS; sau đó trả viewport về cũ. Các chỗ khác đọc nền cuộn (T02, test giữ một dialog) đã cuộn thẻ vào khung trước khi đọc nên không đổi. Việc đổi thứ tự khai báo `useScrollLock` (đặt sau effect của dialog, để `close()` và refocus `preventScroll` chạy khi body còn khóa) được giữ lại như một sửa phòng thủ đúng về thứ tự cleanup, nhưng KHÔNG phải nguyên nhân của lỗi CI này; liên hệ với lệch 178 px của WebKit ở mục 4 nay chưa được chứng minh (có thể do cùng kiểu tự cuộn của `click()` hoặc do thứ tự cleanup). Sau sửa test: Chromium PASS 3/3, WebKit PASS 1/1, `test:e2e` xem `.handoff/spec10a-e2e-after-E3.txt`.

## 10. Rủi ro còn lại và việc chưa làm

- Chỉ có một lần thử tay trên điện thoại của chủ dự án (báo ổn); chưa có ma trận thiết bị (iPhone Safari, Android Chrome) cho khóa cuộn `position: fixed`, `dvh`, safe-area, thanh địa chỉ động.
- Lệch cuộn 178 px đã thấy một lần ở WebKit chưa có nguyên nhân được chứng minh (mục 9, điểm 9); sau các sửa WebKit PASS liên tiếp, không tái hiện.
- Số request `/features@1440` +5 chưa giải thích.
- Chưa đo mạng chậm và thiết bị yếu.
- Chưa có tilt, shared-element.
- Ảnh art là landscape được hiển thị đầy đủ (contain), chưa có phương án portrait/crop khác.
- Trình duyệt không có JS vẫn tới được trang chi tiết đầy đủ (đã test); không test trình đọc màn hình thật ngoài kiểm tra cây accessibility của Chromium.
- Đã merge và deploy production (595eae6). Rollback: promote deployment production trước (ma-cyqscq6k2) trên Vercel.
