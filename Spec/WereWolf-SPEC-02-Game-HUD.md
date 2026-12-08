# SPEC-02 — WereWolf Game HUD & Phase Experience

**Target:** V2.3 (đề xuất)  
**Dependency:** SPEC-01 — God View & Assisted Game Master  
**Scope:** In-game UI/UX, public phase presentation, privacy and connection recovery.  
**Art Direction:** Nordic Dark Fantasy × Blood Moon.

## 1. Product objective

WereWolf — Table & Phone là bộ bài kỹ thuật số hỗ trợ chơi Ma Sói trực tiếp. Sau khi chia bài, giao diện không còn là một website giới thiệu mà trở thành giao diện của ván chơi.

- Quản trò nhìn thấy bảng điều khiển đầy đủ theo God View.
- Người chơi Manual/Host-assisted chỉ cần xem lá bài riêng và trạng thái đã được công bố.
- Quản trò là người điều khiển ngày/đêm, xác nhận tử vong và thông báo bằng lời cho cả bàn.
- Không bắt người chơi nhìn màn hình liên tục, thực hiện kỹ năng, chọn mục tiêu hoặc bỏ phiếu trên điện thoại trong Manual Mode.
- Giữ Guided Mode hiện tại là chế độ riêng, bảo toàn các thao tác và luật đang hỗ trợ.

**Success principle:** Ít thao tác hơn, thông tin rõ hơn, không lộ bí mật, không làm chậm cuộc chơi trực tiếp.

## 2. Baseline and dependency gate

Đọc `AGENTS.md`, source hiện tại và SPEC-01 trước khi sửa. Các điểm tích hợp cần xác minh:

| Khu vực | File/contract từ baseline SPEC-01 |
|---|---|
| Host | `app/host/[code]/page.tsx`, NightControl, DayControl |
| Player | `app/p/[code]/page.tsx`, PlayerState, RoleCard |
| Guided | `components/GuidedRoom.tsx`, `lib/guided.ts` |
| Engine | `lib/game.ts`, `lib/roles.ts` |
| API & projection | `app/api/room/route.ts` |
| Storage/realtime | `lib/store.ts`, `lib/client.ts` |
| Brand | `public/brand/`, CSS và component navigation hiện hành |

Tên và vị trí có thể đã đổi sau SPEC-01. Tìm định nghĩa và call sites thực tế, không tạo component trùng chỉ vì tên trong spec.

SPEC-02 phụ thuộc vào public snapshot đã công bố, trạng thái sống/chết và publish gate của SPEC-01. Xác minh các invariant này có thật trong source và test. Nếu chưa hoàn thành, không mô phỏng bằng state client hoặc suy ra từ log riêng. Có thể triển khai các primitive UI độc lập, nhưng phải ghi rõ phần integration bị chặn.

## 3. Scope

### In scope

- Tách Site Navigation và Game HUD.
- HUD riêng cho Host và Player, chia sẻ primitive hiển thị an toàn.
- UI theo giai đoạn: lobby, nhận bài, đêm, ngày, tử vong, kết thúc.
- Đồng bộ visual language Blood Moon trên màn chơi.
- Press-to-reveal và bảo vệ nội dung vai trên điện thoại.
- Reconnect, stale state, loading, error, keyboard và accessibility.
- Optional public discussion timer chỉ nếu đã có contract phù hợp hoặc được triển khai nhỏ gọn theo mục 7.

### Out of scope

- Rewrite engine, thêm role, đổi luật, phát triển vote tally nâng cao (SPEC-03).
- Arena/TV riêng (SPEC-04), sound system (SPEC-05), recap/rematch nâng cao (SPEC-06).
- Automatic Game Master, LLM, tài khoản, community workshop.
- Redesign landing page, thay brand artwork hoặc hạ tầng Cloudflare.
- Thêm animation/dependency lớn.

## 4. Navigation architecture

### 4.1 Site Navigation

Giữ nguyên navbar Viking hiện tại cho landing page và các trang thông tin. Không đổi routing, link, language switcher, responsive behavior ở các trang này.

### 4.2 Game HUD

Sau khi vào room hợp lệ, host/player dùng Game HUD thay vì navbar quảng bá. Sảnh chờ có thể dùng cùng HUD với trạng thái lobby.

| Element | Host HUD | Player HUD |
|---|---|---|
| Wolf Sigil / compact wordmark | Có | Có |
| Mã phòng | Có | Có |
| Pha công khai + số vòng | Có | Có, sau chia bài |
| Trạng thái kết nối | Có | Có |
| Tổng người chơi/sống/chết | Chỉ số đã công bố; pending hiển thị riêng | Chỉ khi đã được phép công bố |
| Trạng thái draft/lưu | Riêng host | Không |
| Nút chuyển pha/công bố | Riêng host | Không |
| Menu cài đặt/thoát | Có | Có |
| Link giới thiệu, ủng hộ, thư viện bài | Không trong ván | Không trong ván |

HUD không tự động chuyển pha. Nút công bố thuộc vùng điều hành nghiệp vụ của host, tránh đặt cùng vị trí với nút điều hướng thông thường gây bấm nhầm.

Nút thoát yêu cầu xác nhận nếu đang chơi. Không reset phòng, bỏ ghế hoặc hủy game chỉ vì quay về trang chủ hay reload. Dùng semantics rời phòng hiện hành; nếu có thao tác rời hẳn, tách rõ khỏi đóng giao diện.

## 5. Host experience — God View HUD

### Desktop layout

- Top HUD gọn: logo, mã phòng, pha đã công bố, trạng thái kết nối/lưu, menu.
- Khu trung tâm: thao tác NightControl / DayControl / Review theo SPEC-01.
- Danh sách ghế: số ghế, tên, vai, phe, trạng thái và kỹ năng theo quyền host.
- Chronicle: truy cập nhanh, có thể thu gọn.
- Review và publish dùng CTA phân cấp rõ ràng, không để hiệu ứng trang trí lấn át dữ liệu.

### Mobile layout

- HUD nhỏ gọn, sticky nếu không che nội dung hoặc bàn phím.
- Một cột; danh sách ghế và nhật ký dùng panel/tab có sẵn hoặc cải tiến nhẹ.
- Mục tiêu, thao tác nhập liệu, cảnh báo và xác nhận dễ chạm bằng một tay.
- Không cố nhồi toàn bộ dashboard desktop vào viewport nhỏ.
- Không để sticky action che mục tiêu cuối danh sách; tính safe-area-inset.

### Host phase distinctions

Hiển thị rõ hai loại thông tin:
1. Pha/kết quả đã công bố cho cả bàn.
2. Tiến độ xử lý riêng (collect, review, pending hunter, pending result...).

Ví dụ khi đang NightReview, HUD công khai vẫn là Đêm 02, host có nhãn nội bộ “Đang xem trước kết quả”. Không đổi pha hoặc trạng thái chết bên player chỉ vì host đang review.

Màu trạng thái không thay thế chữ/icon. Pending death phải khác với death đã công bố. Giữ khả năng quay lại sửa và publish theo SPEC-01.

## 6. Player experience — Mortal View

### State-to-screen matrix (Manual)

| State | UI hiển thị | Tương tác cho phép |
|---|---|---|
| Lobby | Mã phòng, tên/ghế, trạng thái chờ | Thao tác sảnh hiện tại |
| Role dealt | Lá bài úp, hướng dẫn bấm giữ | Xem vai riêng |
| Night | Nền tối tĩnh, “Đêm thứ N”, bài úp mặc định | Không có nút kỹ năng; chỉ cơ chế xem bài riêng nếu được phép theo behavior hiện hành |
| Day | “Ngày thứ N”, bài riêng úp, trạng thái sống | Xem vai của mình |
| Dead (published) | Nhãn “Đã tử vong”, giảm sắc có kiểm soát | Xem vai riêng; không có action gameplay |
| Finished (published) | Thông báo ván đã kết thúc, phe thắng nếu đã công bố | Xem bài riêng, thao tác hậu ván được hỗ trợ hiện tại |
| Reconnecting | Trạng thái cuối đã xác nhận + nhãn đang kết nối lại | Không thực hiện thao tác cần dữ liệu mới khi chưa sync |
| Room unavailable | Thông báo rõ hết hạn/không truy cập được | Thử lại hoặc về sảnh |

Trạng thái tử vong là overlay logic trên pha công khai, không phải pha mới làm mất ngày/đêm. Trạng thái finished được ưu tiên đúng khi kết thúc.

### Role card privacy

- Tiếp tục dùng cơ chế press-to-reveal: bấm giữ để lật, thả tay để úp.
- Không lộ tên, phe, icon, ảnh hoặc nhãn vai khi bài đang úp; không dùng role-specific title, màu nền hay viền.
- Úp bài khi pointerup, pointercancel, lostpointercapture, blur, visibilitychange, đổi room/gameNo hoặc unmount.
- Hỗ trợ bàn phím (giữ Space/Enter trên control phù hợp, thả phím để úp), không tạo keyboard trap; kiểm tra screen reader không đọc nội dung vai khi bài úp.
- Không đưa vai vào document title, notification, public DOM label, telemetry hoặc preload có tên vai quan sát được bởi người khác.
- Bảo mật vai của người khác bằng server projection. Không tuyên bố press-to-reveal có thể ngăn chính chủ xem vai của mình qua DevTools hoặc chụp màn hình.
- Không thay đổi semantics kỹ năng đổi vai/phe: chỉ cập nhật vai riêng từ dữ liệu đã được phép công bố theo SPEC-01.

### Night phase privacy

Mọi người chơi đang sống trong Manual Mode thấy cùng một bố cục, cùng thông báo ngày/đêm và cùng hành vi animation công khai.

Không phát nhạc, rung, thông báo, countdown hay animation riêng theo vai hoặc theo mục tiêu đang bị chọn. Không hiện “Sói đang chọn bạn”, “Bạn đã được bảo vệ”, “Bạn được cứu”, số bình thuốc, kết quả soi hoặc bước gọi vai bí mật.

Nếu A bị cắn nhưng sống sau resolve, UI của A không khác người sống bình thường. Nếu A chết, chỉ cập nhật nhãn tử vong khi host công bố. Không tự tiết lộ nguyên nhân. Không gửi secret state rồi che bằng CSS.

### Guided Mode compatibility

Dùng chung design primitives khi phù hợp, nhưng không áp dụng ràng buộc không thao tác của Manual vào Guided. Giữ nút kỹ năng, voting, nhiệm vụ, countdown riêng và private projection hợp lệ hiện có của Guided. Không làm thay đổi thời điểm hoặc luật chuyển step của Guided.

## 7. Public phase and timer contract

Public phase là dữ liệu server authoritative được xuất bản theo SPEC-01. Không dùng đồng hồ local, DOM class, trạng thái host review hoặc private log làm nguồn xác định ngày đêm.

Các tên sau chỉ là contract minh họa, ưu tiên sử dụng model hiện có:

```ts
type HudPhase = "lobby" | "night" | "day" | "finished";
type PublicHudState = {
  gameNo: number;
  publicRevision: number;
  phase: HudPhase;
  round?: number;
  myStatus?: "alive" | "dead";
  publicTimer?: {
    kind: "discussion";
    endsAt: number;
  };
};
```

- `myStatus` chỉ thuộc player projection đã xác thực, không xuất thành danh sách vai/trạng thái bí mật.
- `round` dùng quy ước số ngày/đêm của engine hiện tại, không tự cộng ở client.
- Nếu hỗ trợ đồng hồ thảo luận, host là người bắt đầu/dừng/đặt lại. Deadline lưu server, client tính thời gian còn lại từ deadline và hiệu chỉnh lệch giờ khi sync. Không phát request mỗi giây.
- Hết giờ chỉ là thông báo công khai; không tự treo người, công bố tử vong hoặc chuyển đêm trong Manual.
- Không hiển thị timer cho từng vai ở Manual. Không thêm timer nếu chưa có contract an toàn hoặc cần thay đổi engine lớn; ghi rõ deferral.

## 8. Visual design system — Blood Moon in-game

Giữ Manrope cho UI, Wolf Sigil và compact wordmark đã có. Không dùng hero wordmark lớn trong gameplay.

| Token direction | HEX tham khảo | Vai trò |
|---|---|---|
| Night background | #100D0D | Nền ban đêm |
| Iron surface | #1C1716 | Panel |
| Day background | #191914 | Nền ngày, ấm nhẹ |
| Day accent | #B49A70 | Ánh sáng đồng cổ |
| Night accent | #A63838 | Trăng máu, điểm nhấn |
| Border | #51403B | Viền panel |
| Primary text | #E4D8CA | Nội dung chính |
| Muted text | #A39891 | Thông tin phụ |
| Alive accent | #A4C7AC | Trạng thái sống |
| Dead accent | #D99A90 | Trạng thái tử vong |

Đây là palette định hướng, không ghi đè hàng loạt design token hiện có. Đọc CSS thực tế, dùng semantic token scope trong game shell. Đảm bảo contrast tối thiểu 4.5:1 cho text thường, 3:1 cho text lớn và thành phần UI cần phân biệt. Không dùng đỏ hoặc đồng cổ nếu không đủ tương phản tại vị trí thực tế.

**Day:** ấm, ánh sáng mờ như bình minh, không biến thành light mode.  
**Night:** đỏ trầm, nền tối ổn định, không nhấp nháy hoặc đen tuyệt đối khiến thao tác host khó đọc.  
**Dead:** giảm sắc có kiểm soát; text và role reveal vẫn đọc được.  
**Finished:** dùng trạng thái kết thúc hiện có, không triển khai recap mới.

Forged corners và ornament nhẹ ở HUD; các panel nghiệp vụ ưu tiên rõ ràng. Không thêm artwork nền lớn, texture nặng, neon glow, glassmorphism hay particle system. Ưu tiên asset local sẵn có, CSS và SVG.

Transition pha khoảng 180–300ms, chỉ chạy khi public phase thực sự đổi, không chạy lại ở mỗi polling/refetch. Tôn trọng `prefers-reduced-motion`. Không animation vĩnh viễn hoặc âm thanh ở phase change.

## 9. Technical implementation

1. Audit component navigation, layouts, mode selection, public projection, player role card và các breakpoint thực tế.
2. Tạo/reuse `GameShell`, `GameHud`, `PhaseIndicator`, `ConnectionStatus`, `LifeStatus` hoặc tên tương đương. Tách host-only content khỏi player bundle/props nếu có thể; server vẫn là ranh giới quyền.
3. Dùng một bộ semantic token Day/Night có scope. Không làm ảnh hưởng landing hoặc trang tài liệu.
4. Map từ authoritative phase, gameNo, publicRevision, mode và published status sang view state bằng hàm thuần, có test.
5. Tích hợp host UI mà không đổi rule logic, không bỏ qua review/publish gate.
6. Tích hợp Mortal View, role privacy, trạng thái tử vong và lỗi reconnect.
7. Giữ Guided controls và existing feature behavior; dùng shared component chỉ khi không ảnh hưởng quyền hoặc logic.
8. Chạy test, kiểm tra screenshot và cập nhật tài liệu cần thiết.

### Realtime and resilience

Dùng Cloudflare Durable Objects / WebSocket invalidation / polling fallback hiện có. Không tạo thêm socket hoặc polling loop chỉ cho HUD.

- Chỉ render state từ response hợp lệ và đúng room/gameNo; bỏ qua response cũ/out-of-order.
- Khi mất mạng, giữ trạng thái công khai cuối được xác nhận, gắn nhãn stale/reconnecting; không tự đánh dấu chết, sống, thắng hoặc đổi pha.
- Reconnect/focus phải re-fetch authoritative state. Nếu server báo room expired/seat invalid, hiển thị lỗi phù hợp.
- Host không hiển thị “Đã công bố” khi request chưa được server xác nhận. Không retry mutation thiếu idempotency.
- Không phát public invalidation do host draft hoặc preview riêng, theo SPEC-01.
- Không lưu host token, toàn bộ role map hoặc private log trong player state. Duy trì no-store và cơ chế xác thực hiện hành.
- Không thêm request do transition, ticker hoặc animation.

## 10. Localization & accessibility

Hỗ trợ VI/EN thông qua cơ chế i18n hiện có, không hardcode chuỗi trong nhiều component.

| VI | EN |
|---|---|
| Đêm thứ {n} | Night {n} |
| Ngày thứ {n} | Day {n} |
| Còn sống | Alive |
| Đã tử vong | Eliminated |
| Bấm giữ để xem bài | Hold to reveal |
| Đang kết nối lại | Reconnecting |
| Đang chờ quản trò | Waiting for the host |
| Ván chơi kết thúc | Game over |

Touch target tối thiểu 44×44px khi khả thi. Focus visible, label có nghĩa, không phụ thuộc màu sắc. Dùng aria-live phù hợp cho thay đổi pha/trạng thái công khai, không đọc đếm ngược mỗi giây và không đọc secret role khi bài đang úp.

Kiểm tra màn nhỏ 320px, 390×844, tablet 768×1024, desktop 1440×900 và 1920×1080. Kiểm tra landscape, safe area, chữ tiếng Việt dài, zoom 200%, keyboard-only và reduced motion.

## 11. Acceptance tests

| ID | Scenario | Expected |
|---|---|---|
| HUD-01 | Landing / room navigation | Landing giữ navbar; room có Game HUD; không mất routing |
| HUD-02 | Host review đêm chưa publish | Host thấy preview; tất cả player vẫn ở pha công khai cũ |
| HUD-03 | Sói cắn A nhưng A được cứu | A vẫn sống; không có thông báo hay dấu hiệu riêng |
| HUD-04 | A chết sau publish | UI cập nhật đúng một lần theo server; không hiện nguyên nhân |
| HUD-05 | Host chỉnh draft nhiều lần | Player UI không đổi; không có public private-event invalidation |
| HUD-06 | Nhiều vai khác nhau trong Manual Night | UI và public notifications giống nhau khi bài úp |
| HUD-07 | Giữ/thả bài, pointercancel, đổi tab, keyboard | Vai chỉ hiển thị theo thao tác hợp lệ; tự úp khi mất tương tác |
| HUD-08 | Reload/reconnect trong ngày/đêm | Phục hồi đúng trạng thái và bài úp mặc định |
| HUD-09 | Offline hoặc room hết hạn | Nhãn lỗi/stale rõ; không giả trạng thái mới |
| HUD-10 | Response cũ đến sau response mới | Không rollback gameNo/publicRevision hoặc resurrect nhầm |
| HUD-11 | Dead player qua đêm tiếp theo | Giữ trạng thái đã chết; không lộ nguyên nhân, không tự sống lại |
| HUD-12 | Rematch/reset theo behavior hiện có | Xóa state ván trước và role reveal; không hiển thị vai cũ |
| HUD-13 | Guided Mode | Tất cả task/vote/timer và các role được hỗ trợ vẫn hoạt động |
| HUD-14 | Public timer hết giờ (nếu triển khai) | Không chuyển pha hoặc tự quyết định kết quả Manual |
| HUD-15 | Mobile, desktop, VI/EN, reduced motion | Không tràn ngang, che nút, mất chữ hoặc mất focus |
| HUD-16 | Network/HTML/WebSocket/DOM/ARIA | Không lộ bí mật người khác, pending death hoặc draft |
| HUD-17 | Hai client cùng phòng và host hai tab | HUD đồng bộ authoritative state, không duplicate mutation |
| HUD-18 | Kết thúc đã công bố | Hiển thị winner công khai đúng quyền, không tự lật tất cả vai |

Chụp screenshot đối chiếu trước/sau ở host lobby, host night/preview/day, player card úp/lật, night/day/dead/reconnecting và Guided tasks. Dùng dữ liệu test giả lập; không ghi secret hoặc token production vào ảnh.

## 12. Implementation gates and definition of done

### Gate 1 — Foundation
- Xác minh SPEC-01, public projection và publish gate.
- Baseline tests hiện có được chạy hoặc ghi rõ blocker.

### Gate 2 — HUD
- SiteNav và Game HUD tách rõ, role-aware.
- Host/Player view đồng nhất Blood Moon, responsive.

### Gate 3 — Phase experience
- Manual day/night/dead/finished bám server, privacy được kiểm thử.
- Role card press-to-reveal hoạt động trên mobile và keyboard.
- Guided không regression.

### Gate 4 — Verification
- Chạy `npm test`, `npm run build`, `npm run test:e2e` nếu scripts còn tồn tại và môi trường hỗ trợ. Kiểm tra package.json; không giả định có lint.
- Test đa thiết bị hoặc nhiều browser context, mất mạng/reconnect, screenshots VI/EN.
- Ghi rõ test nào đã chạy, test nào chưa chạy và nguyên nhân.
- Báo cáo file thay đổi, contract tái sử dụng, quyết định kỹ thuật, blocker, screenshot và các việc defer.
- Không đánh dấu hoàn tất nếu chưa kiểm tra ranh giới thông tin và regression Guided.

## 13. Instruction to implementation agent

Triển khai theo từng gate, giữ diff tập trung và tái sử dụng source hiện tại. Không thêm framework, thay kiến trúc realtime, sửa Game Engine ngoài phạm vi cần thiết hoặc tạo một hệ thống role/state mới. Đọc những file cần thiết; tránh scan node_modules, .next, .git. Sử dụng index/codegraph nếu dự án đã thiết lập, không bắt buộc cài thêm công cụ.

Nếu source khác với baseline, source và các test nghiệp vụ hợp lệ là cơ sở triển khai; báo cáo khác biệt với SPEC-01/02. Không suy diễn luật mới. Không làm lộ secret để thuận tiện render UI.

**Final design principle:** Quản trò nhìn thấy tất cả những gì cần để điều hành; người chơi chỉ nhìn thấy những gì được phép biết. Game HUD phục vụ cuộc chơi trực tiếp, không tranh sự chú ý với những người đang ngồi cùng bàn.
