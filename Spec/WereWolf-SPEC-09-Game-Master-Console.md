# WereWolf — SPEC-09: Game Master Console & Ability Resolution

**Trạng thái:** Proposed / implementation contract  
**Baseline:** bản bàn giao `ma-soi(2).rar` sau SPEC-08; đối chiếu HEAD thực tế trước khi sửa.  
**Phạm vi:** God View trong ván, Night/Day Action Console, ability state, phản hồi riêng, Fake Wake, correction, triggered events.  
**Ngôn ngữ:** UI VI/EN; spec tiếng Việt.

> Quản trò điều khiển câu chuyện. Engine hỗ trợ xử lý luật. Người chơi vẫn tương tác trực tiếp.

## 1. Mục tiêu sản phẩm

Thay thế màn hình điều hành dạng form dài và dropdown bằng console tập trung theo từng lượt. Quản trò nhìn lá bài đang được gọi, chọn kỹ năng khi cần, chạm vào ghế mục tiêu và nhận phản hồi ngay sau khi máy chủ xác nhận. Giảm thao tác và gánh nặng ghi nhớ, không thay thế quyết định của người chơi hay người kể chuyện.

- Một kỹ năng rõ ràng: chạm mục tiêu trực tiếp, không thêm nút kích hoạt thừa.
- Nhiều kỹ năng hoặc vật phẩm: chọn kỹ năng rồi chọn mục tiêu hợp lệ.
- Kỹ năng đã dùng hết: ẩn khỏi vùng hành động, vẫn giữ lịch sử.
- Tách lượt gọi, hành động và hiệu lực thực tế; không đánh đồng ghi nhận với kết quả cuối đêm.
- Duy trì nhịp gọi vai kể cả vai đã chết/hết kỹ năng nếu lịch gọi và luật yêu cầu giữ bí mật.
- Hiển thị thông tin quản trò cần truyền đạt, khác với sự thật nội bộ của engine.
- Hỗ trợ ngoại lệ, chuỗi kích hoạt, sửa sai và resume khi mạng gián đoạn.
- Không tạo thêm Guided Mode, không yêu cầu người chơi thao tác kỹ năng hoặc bỏ phiếu trên điện thoại.

### 1.1. Không thuộc phạm vi

Không Village View, Soundboard, matchmaking, AI quản trò, gameplay tự động, voice chat, workshop, monetization, đổi stack/database, hoặc viết lại toàn bộ engine. Không tự bổ sung house rules chưa được xác định. Không thay đổi Player Lobby, deck catalog hay assets ngoài phần cần tích hợp console. Không tuyên bố hoàn thành SPEC-08 thay cho các mục còn thiếu.

### 1.2. Điều kiện bắt đầu

Đọc AGENTS.md, các SPEC trước (đặc biệt Manual V2, day vote, recap, deck builder và SPEC-08), tests, actual HEAD. Dùng CodeGraph/Graphify nếu đã có index; không bắt buộc cài đặt thêm. Kiểm tra snapshot, public/private API và cả hai storage backend. Chạy baseline test trước khi sửa; lưu kết quả và phân biệt lỗi có sẵn với hồi quy mới.

Bản bàn giao được kiểm tra có 53 vai trong registry, `DeckId = "classic" | "expanded"`, `Roles = Record<string, RoleId>`. Double Face chưa hiện diện ở baseline này. SPEC-09 phải không khóa kiến trúc vào đúng một vai/người, nhưng không được giả vờ đã hỗ trợ Hai Mặt; tính năng đó vẫn là phần còn mở của SPEC-08, phải tích hợp qua interface đã thống nhất nếu HEAD mới có.

## 2. Audit và điểm tích hợp

| Module baseline | Trách nhiệm / hướng xử lý |
|---|---|
| `components/ManualHost.tsx` | Thay list dài, `SeatSelect`, `UltimateStepControls` bằng shell và các primitive tương tác; giữ chức năng cũ. |
| `app/host/[code]/page.tsx` | Giữ xác thực, controller, fetch/mutate, HUD, tab bàn chơi/nhật ký/luật; kết nối console vào Manual V2. Không hồi sinh luồng legacy cho phòng mới. |
| `lib/roles.ts` | `ROLES`, `NIGHT_STEPS`, metadata role, lịch first/even/after-first night; thêm descriptor tương tác, lời dẫn và chính sách gọi nếu thiếu. |
| `lib/game.ts` | `effectiveRole`, `hasRolePower`, `gameFaction`, `seerSeesWolf`, `nightHolders`, `resolveNight`, `kill`, `checkWinner`, `pendingHunterSeats`; dùng lại thay vì tính luật trong JSX. |
| `lib/manual.ts` | `ManualNightDraft`, `recordManualAction`, `previewManualNight`, `commitManualNight`, `commitManualDay`, `commitManualHunter`, `ultimateNightResult`, `applyManualOverride`, `toPublicGameState`; mở rộng có mục tiêu. |
| `lib/manual-day.ts` | Dùng lại day candidates/voters, parse, resolve, review quyết định. |
| `lib/recap.ts` | Giữ `StoryFact`, `recordStory`, recap đã commit; thêm causal facts nếu cần. |
| `app/api/room/route.ts` | Dùng lại host authorization, `gameNo`, `gameRevision`, `draftRevision`, preview/publish, `opId`; mở rộng action receipts, private feedback và persisted cursor. |
| `lib/deck-collections.ts` | Deck/ruleset xác định khả năng và lịch gọi tương thích. |
| Cloudflare DO / Redis / WS | Giữ transport và atomicity hiện hữu, đảm bảo hành vi tương đương khi thay đổi schema/API. |

### 2.1. Các điểm xác nhận từ source baseline

- `activeNightSteps` lọc theo `nightHolders` và lịch đêm; `isStepAvailable` kiểm tra sống/chết, chặn Sói, once-per-game, Cáo mất kỹ năng và ngoại lệ Hồn ma. Cần audit các bước bị mất khi chuyển vai; không giả định hiện tại không có bất kỳ lượt gọi giả nào.
- `initManualNightDraft` dùng `pending/recorded/skipped/unavailable`, bước `none` được đánh dấu recorded ngay khi khởi tạo. Chưa đủ biểu diễn việc quản trò thực sự đã đọc lời gọi.
- Draft đã có `tonight`, `lovers`, `revision`, `previewedRevision`, `notes`. `manualRecordAction` kiểm tra revision; `manualPublishNight` yêu cầu preview đúng revision và có receipt cho lần publish gần nhất.
- Phù thủy hiện dùng các trường `save` và `poison` trong draft; khi tách nút bình phải giữ hành động còn lại, không vô tình ghi đè/xóa.
- Engine đã xử lý liên kết tình yêu, Thợ săn chờ bắn, Sói con, Người bệnh, Nhân bản và một số kỹ năng mở rộng; không xây lại các resolver nếu đã đúng.
- `ManualOverrideInput` đã có kill/revive/setLovers/note; mở rộng có kiểm soát, không thêm API sửa GameState tùy ý.
- Các điểm trên là audit tĩnh có mục tiêu, không phải xác nhận toàn bộ 53 vai đúng luật hoặc tất cả backend đã được kiểm thử.

## 3. UX: Game Master Console

### 3.1. Desktop

```text
┌──────────────────────────────────────────────────────────────────────┐
│ ROOM 2QHM  ·  ĐÊM 2  ·  7 sống / 1 chết  ·  Đã lưu  ·  VI/EN        │
├──────────────────┬────────────────────────────────┬──────────────────┤
│ NIGHT TIMELINE   │ ACTIVE ROLE / ACTION           │ TABLE / TARGETS  │
│ ✓ Bảo vệ        │ [Artwork] TIÊN TRI             │ [01] [02] [03]    │
│ ✓ Bầy Sói       │ Minh · Ghế 01                  │ [04] [05] [06]    │
│ ● Tiên tri      │ Lời gọi + điều kiện kỹ năng     │ [07] [08]         │
│ ○ Phù thủy      │                                │ tên, ghế, trạng   │
│ ○ ...          │ KẾT QUẢ CẦN BÁO: Là Ma Sói      │ thái hợp lệ        │
│                  │ [Thông tin engine thu gọn]      │                   │
├──────────────────┴────────────────────────────────┴──────────────────┤
│ Sửa lượt    Bỏ qua (nếu hợp lệ)    Hoàn tất lượt →    Xem trước đêm   │
└──────────────────────────────────────────────────────────────────────┘
```

- Timeline theo thứ tự luật, icon hoặc thumbnail lá bài, trạng thái dễ quét; chỉ quản trò xem.
- Active Role: artwork thật của dự án, tên, ghế sở hữu, lời gọi, kỹ năng và trạng thái. Không tạo hình minh họa thay cho chức năng.
- Target board luôn dễ truy cập; ưu tiên số ghế lớn, tên người chơi, dấu sống/chết, lựa chọn hiện tại; chi tiết thân phận riêng thu gọn nếu không cần.
- Feedback ưu tiên kết quả cần báo cho người chơi, sau đó giải thích nội bộ (nếu có). Không cần mở modal cho mỗi lần chọn.
- Footer cố định khi phù hợp: thao tác sửa, hoàn tất, review; không che nội dung.
- Các tab Điều hành, Bàn chơi & Vai, Nhật ký, Luật và các chức năng kết thúc ván cũ vẫn sử dụng được.

### 3.2. Mobile

Timeline ngang gọn, active card + lời gọi, kỹ năng, lưới ghế, feedback tại chỗ, footer trong tầm tay. Không ép layout desktop vào màn nhỏ. Cho xem chi tiết qua disclosure/sheet không làm mất lựa chọn. Kiểm tra 360px, 390px, 768px, 1280px và 1440px; 20 ghế vẫn thao tác được. Target tối thiểu 44×44 CSS px, focus keyboard, contrast đọc được trong phòng tối, reduced motion, không âm thanh/rung mặc định. Không bắt buộc bàn tròn nếu làm giảm khả năng chọn.

### 3.3. Visual language

Premium Gothic Game UI theo SPEC-08 và design tokens hiện hữu. Không tự thay brand. Tận dụng artwork nhân vật, biểu tượng phe, typography serif cho tiêu đề và sans-serif cho chức năng. Vai chưa có artwork dùng fallback trung tính ghi nhận là thiếu asset, không dùng hình mặt sau như bằng chứng đã hoàn thiện artwork. Không tải ảnh internet trong gameplay. Trạng thái không chỉ dựa vào màu. Không tự thêm hiệu ứng nặng hay animation ảnh hưởng bí mật.

## 4. Interaction primitives (data-driven, không phải 53 màn hình)

| Kiểu | Hành vi |
|---|---|
| none / information-only | Lời gọi, thông tin cần báo, xác nhận đã gọi; không chọn mục tiêu giả. |
| single-target | Click ghế hợp lệ gửi action, nhận feedback; không nút xác nhận dư thừa. |
| multi-target | Chọn đủ số ghế, hiển thị tiến độ; commit một nhóm nguyên tử. |
| ordered-target | Phân biệt mục tiêu thứ nhất/thứ hai khi luật có ý nghĩa thứ tự. |
| self-target / binary | Dùng nút ngắn, ràng buộc theo luật. |
| ability-choice | Chọn kỹ năng rồi hiện target/decision tương ứng. |
| consumable | Hiện tài nguyên khả dụng theo draft + committed state. |
| role-selection | Chọn role hợp lệ từ registry nếu ruleset cho phép. |
| group-action | Một hành động của nhóm hoặc từng holder theo luật. |
| passive / delayed | Hiển thị giải thích và trigger, không tạo lượt bấm vô nghĩa. |
| reactive | Tạm dừng flow để giải quyết trigger cần quyết định. |
| fake-wake | Lời gọi và hoàn tất lượt gọi; không tạo hiệu ứng. |
| specialized | Adapter nhỏ khi primitive chung không đủ (ví dụ Hồn ma chọn chữ); không bỏ vai chưa map. |

Mỗi role/ability phải map vào descriptor hoặc adapter đã kiểm thử. Không có fallback âm thầm bỏ qua vai. Nếu thiếu hỗ trợ, ghi rõ và chặn cấu hình không tương thích trước khi chia bài, hoặc hỗ trợ thao tác thủ công đã được đặc tả đúng luật; không bịa logic. Lập `role-ability-matrix.md` cho toàn bộ vai ở HEAD, gồm nguồn luật, call schedule, holders, target constraints, usage, result visibility, trigger, interactions, primitive, test status.

## 5. Tách lịch gọi, quyền hành động, và hiệu lực

Không gộp ba trục thành một enum.

- Call: scheduled / active / acknowledged (lượt đã gọi) / not-scheduled.
- Eligibility: available / exhausted / suppressed / no-eligible-holder / no-valid-target; hỗ trợ ngoại lệ được phép hành động sau chết.
- Decision: pending / recorded / declined / not-applicable / needs-review.
- Resolution: not-resolved / applied / blocked / no-effect / pending-trigger / cancelled.

Tên cụ thể tùy style repo. `unavailable` cũ phải migrate không thành `acknowledged` giả. Bước `none` có thể không cần action nhưng vẫn cần host xác nhận đã gọi.

Định danh action instance theo gameNo, phase, stepId, holder hoặc group, abilityId và occurrence nếu có. Không dùng roleId đơn lẻ để đại diện mọi trường hợp; tránh đụng khi nhiều holder hoặc có thêm kỹ năng do đổi vai/sao chép. Không cần đổi toàn bộ `Roles` sang array ngay trong SPEC này. Dùng identity/ability query adapters để future Double Face có điểm nối.

## 6. Lịch gọi bí mật (Fake Wake)

Xác định lịch gọi từ ruleset + cấu hình đã chia, các biến đổi hợp lệ, và chính sách che giấu. Không tạo lượt hàng đêm cho vai chỉ thức đêm đầu, hoặc gọi Thợ săn hàng đêm nếu luật chỉ kích hoạt khi chết. Không lộ các vai bí mật mới thông qua thêm/bớt lượt gọi một cách tùy tiện.

- Vai thường kỳ không còn holder có thể hành động vẫn xuất hiện theo lịch; quản trò nhận nhãn riêng “Gọi giả”.
- Nếu Tiên tri tập sự thừa hưởng, xác định holder hiện tại; không fake-wake nếu vẫn có người thực thi.
- Phù thủy hết bình / Cáo mất kỹ năng / bị khóa tạm thời: giữ lượt gọi nếu cần che giấu, không cấp lại tài nguyên.
- Hồn ma và các vai có trigger sau chết phải được xử lý đúng, không blanket fake-wake.
- Fake call không gửi action có hiệu lực, không trừ tài nguyên, không sinh sự kiện hành động thật; chỉ lưu private call acknowledgement nếu cần.
- Lời gọi, khoảng nghỉ, chuyển lượt do quản trò chủ động. Không ép countdown, không auto-skip. Nhắc giữ nhịp giống những lượt thật.
- Không phát âm thanh/rung hoặc gửi public updates, payload hay event riêng để người chơi suy ra trạng thái kỹ năng. Không đảm bảo che giấu tuyệt đối hành vi ngoài đời; giải thích giới hạn trong tài liệu host.

## 7. Server-authoritative action flow

1. Host mở lượt, server/state projection trả private descriptor + eligibility + targets.
2. Host chọn kỹ năng nếu cần và chọn mục tiêu. Client không tính verdict bằng tên/phe tự suy.
3. Server kiểm tra host token, room/gameNo, phase, gameRevision, draftRevision, action instance, mục tiêu và quyền sử dụng.
4. Ghi draft nguyên tử; cập nhật reservation/usage dự kiến, decision, private result, receipts.
5. Trả canonical draft + host feedback + revisions. UI chỉ báo “đã ghi nhận” khi nhận xác nhận hoặc reconcile receipt.
6. Host truyền đạt kết quả trực tiếp; hoàn tất lượt. Không tự chuyển lượt trước khi host đọc/phản hồi.
7. Khi hết lượt, review private, xử lý trigger cần quyết định, publish qua flow hiện có.

Có thể dùng `manualRecordAction` mở rộng và endpoint hiện có; không bắt buộc thêm route cho mỗi role. Ví dụ contract đề xuất (không phải API đã tồn tại):

```ts
type ConsoleCommand = {
  gameNo: number; gameRevision: number; draftRevision: number;
  opId: string; stepInstanceId: string; abilityId?: string;
  decision: "record" | "decline" | "acknowledge-call" | "correct";
  targets?: number[];
};
type HostFeedback = {
  status: "recorded" | "rejected" | "needs-review";
  timing: "immediate" | "deferred";
  tellPlayer?: { kind: string; messageKey: string; args: unknown };
  privateExplanation?: { messageKey: string; args: unknown };
};
```

Dùng kiểu cụ thể/validated union trong code thật, không `unknown` làm payload tùy ý. Server trả error có mã và nội dung VI/EN, không trừ tài nguyên khi reject. Target UI chỉ là hỗ trợ; server luôn kiểm tra.

## 8. Phản hồi đúng luật

Tách actual identity, effective role, faction, perceived result và win condition. Dùng `seerSeesWolf`, `ultimateNightResult` và resolver hiện hữu sau khi xác minh ruleset; không `role === "wolf"` hoặc đơn giản hóa mọi kết quả thành boolean. Kết quả ghi nhận phải gắn revision/context, giữ đúng thời điểm đã soi ngay cả khi đổi phe sau đó.

| Ví dụ | Phản hồi host |
|---|---|
| Tiên tri chọn ghế 6 | Hiện đúng kết quả cần ra hiệu theo luật; không thêm nút Soi. |
| Nhân vật ngụy trang | Có thể khác actual faction; ưu tiên vùng “Báo cho Tiên tri”, explanation nội bộ thu gọn. |
| Bảo vệ chọn ghế đêm trước | Reject/disable với lý do; không đánh dấu đã dùng. |
| Sói chọn mục tiêu | Đã ghi nhận tấn công, chưa công bố chết. Hỗ trợ 2 mục tiêu khi engine cho phép. |
| Phù thủy | Hiện nạn nhân đủ điều kiện cứu theo luật, chọn bình và mục tiêu; không cho cứu tùy ý nếu ruleset không cho phép. |
| Cáo/Thầy đồng/tiên tri đặc biệt | Render kết quả định dạng phù hợp từng năng lực, không ép yes/no. |
| Cupid | Chọn hai ghế khác nhau, ghi cặp và hướng dẫn ra hiệu nhận mặt nếu luật yêu cầu. |

Feedback host-only. Khi trời sáng, render hai vùng: private resolution (nguyên nhân, tương tác, notes) và public announcement (đúng luật tiết lộ của deck). Không đưa dữ liệu private vào HTML/API của người chơi rồi chỉ ẩn bằng CSS.

## 9. Tài nguyên và draft

Phân biệt tài nguyên committed (đã tiêu ở đêm trước) và reservation trong draft hiện tại. Effective remaining = committed remaining trừ reservation hợp lệ. Ẩn bình/ability đã hết khỏi action palette ngay sau server ack, nhưng còn audit/undo. Không tự reset khi đổi tab, reload hay đổi holder.

Phù thủy: bình cứu và độc là hai quyết định riêng; thay một bình không được xóa bình kia. Có thể bỏ qua từng bình và hoàn tất không dùng bình. Đối chiếu luật về tự cứu, mục tiêu kép, tương tác bảo vệ, điều kiện tiêu hao; không tự thêm biến thể. Khi sửa/hủy trước publish phải release reservation đúng. Sau publish tiêu tài nguyên đúng một lần; retry không tiêu thêm.

Kỹ năng thừa hưởng/sao chép/đổi vai/hồi sinh: cần policy về usage theo ability instance hoặc holder, không mặc định reset hoặc copy. Chốt hành vi dựa vào luật; nêu rõ mục nào chưa có nguồn hoặc chưa triển khai.

## 10. Pending Events & chuỗi xử lý

Tái sử dụng `kill`, `resolveNight`, `pendingHunterSeats`, day decision, winner checks. Chỉ tổng quát hóa phần queue nếu audit chứng minh cần.

Event cần ID ổn định, loại, actor/target, nguồn causal action, trạng thái, visibility, điều kiện xử lý. Phân biệt auto-resolvable và host decision. Không gọi lại một trigger đã xử lý; có guard chống vòng lặp, không nuốt lỗi. Xử lý thứ tự/đồng thời theo ruleset đã xác minh. Không tự quyết định tất cả trigger luôn trước mọi victory condition; dùng terminal precedence của từng luật.

Ví dụ test: Thợ săn chết kéo theo người yêu; nhiều Thợ săn hoặc holder kế thừa nếu hợp lệ; phát súng gây thêm trigger; Người bệnh ảnh hưởng lượt Sói sau; Sói con kích hoạt lượt cắn; Nhân bản đổi role. Khi trigger cần quyết định, console giữ context và hiện interruption card; sau khi xong quay lại điểm phù hợp. Không bắt buộc phát súng trước công bố trời sáng nếu luật hiện tại gọi Thợ săn vào ban ngày; giữ đúng phase và chỉ công bố những sự kiện đã hợp lệ. Không công bố chiến thắng cuối cùng khi còn trigger bắt buộc chưa xử lý, trừ terminal exception được đặc tả.

## 11. Correction & Manual Override

- Sửa hành động trong draft: hiển thị hành động cũ, mục tiêu mới, ảnh hưởng; recompute state từ committed baseline + decisions hoặc cơ chế tương đương đã kiểm thử.
- Nếu sửa hành động upstream (Sói đổi nạn nhân sau Phù thủy), invalidate downstream phụ thuộc và preview; không tự đổi bình cứu sang người khác. Host xử lý lại hoặc xác nhận ngoại lệ đúng luật.
- Kết quả đã truyền đạt ngoài đời không thể thu hồi. Khi sửa quyết định đã được xác nhận gọi/tiết lộ, cảnh báo rõ, ghi corrective note; không giả vờ người chơi chưa biết.
- Sau publish: không rollback bí mật một cách âm thầm. Tận dụng manual override có reason, permission và audit; giới hạn thao tác được phép, review hệ quả trước commit.
- Không sửa trực tiếp JSON GameState, bỏ qua host auth, chọn ghế không tồn tại hoặc vượt ràng buộc integrity.
- Skip hợp lệ theo từng ability. Trước chốt đêm phân biệt chưa gọi, chưa quyết định, đã từ chối, unavailable, fake đã gọi. Nếu flow cũ cho publish incomplete, giữ cảnh báo/acknowledgement rõ ràng và partial recap; không âm thầm tự điền hành động.

## 12. Day / Voting / Execution / Finish

Dùng cùng console shell và target board cho ngữ cảnh ban ngày. Giữ day draft, review vote, tie rules, số phiếu và candidate/voter constraints hiện hữu. Không chuyển voting sang điện thoại người chơi. Quản trò vẫn ghi nhận kết quả biểu quyết trực tiếp.

Hành quyết có thể kích hoạt martyr, hunter, death chain, biến đổi phe hoặc thắng đặc biệt; dùng resolver hiện có. Render các pending decision theo đúng thời điểm. Giữ các bước preview/publish, start night, publish finish, full reveal, rematch. Không cho end-game chỉ vì UI timeline đã hết. Giữ quyền công bố của quản trò.

## 13. Reliability & privacy

- Persist draft và call acknowledgement/cursor; reload khôi phục chính xác trạng thái được server lưu, không replay tác vụ.
- `opId` idempotency theo room/game/command, cùng ID khác payload phải reject. Giữ receipts đủ cửa sổ retry, bounded, reset khi đổi game. Không chỉ tin button disabled.
- Khi timeout sau mutation, đọc canonical state/receipt trước khi retry cùng ID. Không tự gửi action mới. Với conflict 409: refresh, hiển thị thay đổi, host xác nhận lại nếu cần.
- Hai tab host không ghi đè lẫn nhau; compare-and-set revisions tại storage boundary. Preview phải pure/deterministic, commit đúng revision và kết quả; nếu có RNG, dùng persisted server decision/seed phù hợp với kiến trúc cũ, không reroll khi review.
- Xác minh Redis và Cloudflare DO đường xử lý atomic/retry tương đương. Không thay transport chỉ vì refactor.
- Public projection whitelist; không public roles, actions, fake call, targets, unused resource, private verdict, hidden faction, unpublished deaths, internal cause, pending secret trigger. Giữ public fields đang được phép theo luật.
- Không gửi WS notify riêng cho từng secret action đến Mortal client; không tạo timing leak rõ ràng từ polling/publicRevision. Public state đổi khi sự kiện thực sự được công bố.
- Không ghi thông tin bí mật vào analytics, localStorage người chơi, URL, generic error, cache public hay log client công khai. Private host response no-store theo cơ chế hiện có.
- Chỉ full reveal khi finish đã publish; recap cũ và rematch không rò dữ liệu giữa các gameNo.

## 14. Story Chronicle

Giữ facts hiện có và mở rộng theo kiểu dữ liệu có cấu trúc: actor/ability instance nếu cần, target(s), result (applied/blocked/no-effect), source event ID, phase, reason, correction. Không viết lại toàn bộ recap thành AI narrative. Phân biệt draft, private audit và committed story. Không trình bày fake call là hành động thật, không nhân đôi facts khi retry, không viết lại verdict đã truyền đạt thành thông tin mới sau đổi phe. Nếu không đủ thông tin lịch sử thì đánh dấu partial, không dựng chuyện.

## 15. Kiểm thử và nghiệm thu

Chạy baseline và after-change: unit, typecheck, lint nếu có, production build, Playwright, integration Cloudflare/Redis theo scripts thực tế. Bổ sung matrix tests; không xóa test để qua build. Bản test mock không thay thế E2E thật.

| ID | Tiêu chí nghiệm thu bắt buộc |
|---|---|
| A01 | Tiên tri chọn ghế trực tiếp, nhận đúng private verdict sau server ack, không thêm nút Soi. |
| A02 | Vai ngụy trang / vai đổi phe / kế thừa cho đúng kết quả theo thời điểm và luật. |
| A03 | Bình cứu/độc tách biệt, hết bình ẩn, reload giữ, undo khôi phục, retry không tiêu hai lần. |
| A04 | Bảo vệ mục tiêu bị cấm không thể commit, hiển thị lý do. |
| A05 | Sói tấn công chưa công bố chết; target count đúng điều kiện, có review trước publish. |
| A06 | Multi-target/ordered/group/none/passive/reactive/delayed và specialized controls đều được map theo vai. |
| A07 | Vai chết/hết kỹ năng/bị khóa vẫn gọi giả theo lịch; không có effect, không auto-skip, không lộ public. |
| A08 | Vai đêm đầu không xuất hiện sai đêm; Tiên tri tập sự/Hồn ma không bị loại nhầm. |
| A09 | Chuỗi chết, liên kết, pending Hunter và thắng đặc biệt xử lý theo ruleset; không bỏ trigger. |
| A10 | Sửa upstream invalidates downstream và preview; không di chuyển target bình tự động. |
| A11 | Chỉnh sau tiết lộ cảnh báo và audit; override trái quyền/invalid seat bị reject. |
| A12 | Reload giữa lượt, timeout sau commit, double-click, stale request, concurrent host tabs không mất/nhân đôi trạng thái. |
| A13 | Public API/WS không lộ private call, result, target, resources hay death cause chưa công bố. |
| A14 | Night/day/voting/execution/finish/rematch và recap cũ không hồi quy. |
| A15 | Mobile 360–390px và desktop 1280–1440px, 7 và 20 ghế, VI/EN; không overflow và thao tác chính không cần dropdown. |
| A16 | Mọi role trong registry được audit bằng matrix; trường hợp chưa hỗ trợ hiển thị rõ, không giả hoàn thành. |
| A17 | Legacy rooms migrate an toàn; ván mới chỉ Manual; không Guided UI mới. |
| A18 | Classic/Expanded hoạt động; nếu Double Face chưa có ở HEAD, ghi rõ dependency chưa xong, không tuyên bố hỗ trợ. |

### 15.1. Scenario tests bổ sung

- Tiên tri chết, tập sự còn sống; Tiên tri chết không có tập sự; Phù thủy hết cả hai bình.
- Sói bị khóa do Người bệnh, Sói con cho cắn kép, target bị bảo vệ và hiệu ứng độc đồng thời.
- Nạn nhân thay đổi sau bình cứu, stale preview, duplicate publish, reconnect sau server ack bị mất.
- Cặp đôi chết kéo theo Hunter, nhiều pending shots theo luật, trigger mới sau phát súng, check winner.
- Chọn mục tiêu bị cấm, tự chọn nếu luật cho/không cho, hai ghế trùng, ghế không tồn tại, request actor giả.
- Player token đọc host endpoints, kiểm tra raw JSON/WS trước trời sáng và trước full reveal.
- Role chuyển đổi/copy, delayed effect, day power, revive/override; mỗi test ghi expected theo nguồn luật. Nếu luật chưa xác định, ghi gap và không tự suy diễn.

## 16. Cách triển khai và bàn giao (không phải roadmap sản phẩm)

1. Audit HEAD và lập role-ability matrix + baseline test report.
2. Tách private projection/interaction descriptors và trạng thái call từ Manual V2; giữ API tương thích hoặc migration có test.
3. Dựng console shell, target board, active role, feedback; dùng fixtures có nhãn trong dev, không hardcode trong production.
4. Tích hợp action/usage/Fake Wake/correction/trigger vào engine hiện hữu; bổ sung tests theo từng thay đổi.
5. Hoàn thiện day/finish, privacy, reconnect, responsive và VI/EN; kiểm tra hồi quy cả hai backend.

Bàn giao source + lockfile + spec + role-ability matrix + test report + screenshots thực tế Host Console (seer result, witch used potion, fake wake, pending event, night review, day vote, mobile). Nêu rõ test đã chạy, test chưa chạy và lý do, role/ruleset còn thiếu, migration, known limitations. Không đóng gói node_modules, .next, .git, secrets hay cache. Không lấy screenshot phiên bản cũ làm bằng chứng mới.

**Definition of Done:** toàn bộ tiêu chí bắt buộc có bằng chứng hoặc gap được nêu rõ và chưa được duyệt; không coi tăng số vai, thêm component hay unit pass là đủ nghiệm thu UX. Giữ mọi thay đổi ngoài phạm vi khỏi commit. Người duyệt kiểm tra một ván trực tiếp hoàn chỉnh từ chia bài đến lật bài/rematch.
