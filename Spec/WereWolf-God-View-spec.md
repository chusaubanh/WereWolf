# WereWolf — God View & Assisted Game Master
**Target:** V2.2 (đề xuất) · **Status:** Ready for implementation planning  
**Scope:** Nâng cấp Manual Mode hiện tại, không rewrite game hoặc hạ tầng.

## 1. Product intent

WereWolf — Table & Phone giữ nguyên trải nghiệm Ma Sói trực tiếp quanh bàn. Điện thoại là lá bài riêng tư, không phải thiết bị để người chơi thực hiện mọi kỹ năng.

- Quản trò là người thật, có góc nhìn Thượng Đế (God View): biết vai, phe, kỹ năng, mục tiêu, hiệu ứng, trạng thái và lịch sử bí mật.
- Người chơi Sói, Bảo vệ, Tiên tri, Phù thủy… chọn mục tiêu bằng lời/ra hiệu trực tiếp theo luật. Quản trò ghi nhận lựa chọn trên thiết bị của mình.
- Game Engine hỗ trợ ghi nhớ và xử lý luật, đề xuất kết quả; quản trò xác nhận kết quả cuối cùng và tự thông báo cho cả bàn bằng lời.
- Điện thoại người chơi chỉ nhận vai riêng, trạng thái sống/chết đã công bố và thông tin công khai. Người bị cắn nhưng được cứu không biết mình từng bị tấn công.
- Không có lựa chọn mục tiêu, nút dùng kỹ năng hoặc bỏ phiếu điện tử trong chế độ này. Việc bỏ phiếu vẫn diễn ra trực tiếp; quản trò ghi nhận kết quả.

Đây là chế độ chơi chủ lực được đề xuất. Duy trì Guided Mode (thao tác trên điện thoại) hiện có như chế độ riêng; không biến nó thành God View và không làm mất tính năng cũ.

## 2. Baseline và ràng buộc

Đã kiểm tra tĩnh các file trong `ma-soi(1).rar`:
- `lib/game.ts`: đã có `GameState`, `Tonight`, `validTonight`, `resolveNight`, `kill`, `hang`, `startNight`, `checkWinner`, `normalize`, `nightHolders`.
- `lib/roles.ts`: catalog vai, `NIGHT_STEPS` và luật liên quan. Dùng đây làm nguồn luật hiện hành.
- `app/host/[code]/page.tsx`: Manual Mode đã có `NightControl`, `DayControl`, nhật ký, chỉnh sửa người chơi, xử lý Thợ săn; `NightControl` gọi `resolveNight` và chuyển ngày ngay trong một thao tác. Host hiện lưu snapshot qua `saveGame`.
- `app/api/room/route.ts`: xác thực `x-token`, CAS, `gameNo`, `gameRevision`; `GET` trả `myRole` nhưng chưa có trạng thái sống/chết công khai cho Manual Mode. `saveGame` hiện không thuộc danh sách action chủ động phát realtime notification.
- `app/p/[code]/page.tsx`: `PlayerState`, `RoleCard`, polling/WebSocket; Manual Mode nhận vai nhưng thiếu màn hình trạng thái sống/chết.
- `lib/guided.ts`, `components/GuidedRoom.tsx`: luồng Guided riêng.
- `lib/store.ts`, `lib/client.ts`: dùng lại hạ tầng lưu phòng, realtime invalidation và polling fallback hiện có.

Không tạo một Game Engine mới. Tách phần resolve hiện đang nằm trong component thành hàm nghiệp vụ thuần, tái sử dụng logic sẵn có. Giữ room code 4 ký tự, QR, ghế, 3–20 người, 30 vai, localizations VI/EN, kiến trúc Next.js và Cloudflare hiện tại. Không thay đổi Art Direction Blood Moon, không thêm LLM, tài khoản hoặc dịch vụ mới.

## 3. Mode selection

Trong sảnh, thay checkbox mơ hồ bằng lựa chọn rõ ràng:
- **Quản trò điều hành trực tiếp / Host-assisted**: tương ứng `mode: "manual"` hiện tại, đề xuất mặc định. Người chơi nhận lá bài; toàn bộ thao tác điều hành do host thực hiện.
- **Thao tác trên điện thoại / Guided**: tương ứng `mode: "guided"` hiện tại; giữ nguyên giới hạn vai tương thích và hành vi.

Không thêm mode thứ ba chỉ để đổi tên Manual. Giữ tương thích phòng cũ: phòng đã chia vai và không có `guided` được hiểu là Manual. Khóa mode sau khi chia vai. Reset ván mới làm sạch draft, lịch sử và kết quả công khai của ván trước, không làm mất ghế hợp lệ.

## 4. Information boundary

| Dữ liệu | Host đã xác thực | Người chơi đã nhận ghế | Màn hình công khai (nếu có) |
|---|---|---|---|
| Vai/phe mọi người, hành động và mục tiêu | Có | Không | Không |
| Vai riêng đã được phép công bố | Có | Chỉ của mình | Không |
| Kỹ năng, bình thuốc, người được bảo vệ | Có | Không | Không |
| Nguyên nhân chết, lịch sử nội bộ | Có | Không | Không |
| Kết quả dự kiến, pending conversion/winner | Có | Không | Không |
| Trạng thái ngày/đêm đã công bố | Có | Có | Có |
| Trạng thái sống/chết đã công bố | Có | Của mình; danh sách công khai nếu được bật | Chỉ dữ liệu công khai |

Người chưa có ghế chỉ nhận thông tin sảnh cần thiết theo hành vi hiện tại; không nhận vai hay trạng thái bí mật. Nếu vai/phe thực sự thay đổi do kỹ năng (Bán Sói, Sói nguyền), chỉ cập nhật vai riêng khi host cho phép công bố tại thời điểm đúng luật; không kèm nguồn gốc bị cắn/nguyền hoặc mục tiêu khác. Giữ các thông báo đặc thù của luật trong tay quản trò.

Không truyền dữ liệu bí mật vào player response, HTML, client props, localStorage, payload WebSocket, public log, error message hoặc dữ liệu analytics. Không dùng CSS để che dữ liệu đã gửi xuống client. Giữ `Cache-Control: no-store`. Xác thực quyền trên server, không dựa vào UI.

## 5. Game flow & state transitions

```mermaid
stateDiagram-v2
    [*] --> Lobby
    Lobby --> NightCollect: Deal
    NightCollect --> NightReview: Preview result
    NightReview --> NightCollect: Edit / cancel
    NightReview --> DayPublished: Host confirms & publishes
    DayPublished --> DayVote: Discuss in person
    DayVote --> DayPublished: Record vote result
    DayPublished --> NightCollect: Start next night
    DayPublished --> Finished: Winner confirmed
    Finished --> Lobby: Reset
```

Sơ đồ là luồng chính; pendingHunter và các bước luật bắt buộc là nhánh blocking, không được bỏ qua. Không thêm auto-advance cho Manual. Không tự công bố do timeout hoặc mất kết nối.

### 5.1. NightCollect — thu thập hành động

Host nhìn thấy số ghế, tên, vai hiện tại, phe, sống/chết đã chốt, khả năng hành động và kỹ năng còn lại. Dùng `NIGHT_STEPS` cùng điều kiện đêm đầu, đêm chẵn, vai còn năng lực, ghế hợp lệ; phân biệt bước thực hiện và bước không khả dụng. Cho phép quản trò vẫn gọi vai đã chết để tránh lộ thông tin ngoài đời, nhưng không ghi hành động trái luật.

Mỗi bước có trạng thái chưa nhập / đã ghi nhận / chủ động bỏ lượt / không áp dụng. Không coi thiếu dữ liệu là chủ động bỏ lượt mà không cảnh báo. Host được sửa lựa chọn trước công bố; xác nhận cảnh báo bước còn thiếu trước khi xem kết quả. Tất cả mục tiêu dùng seat ID, không dùng tên làm khóa.

Ví dụ:
- Bảo vệ chọn ghế; kiểm tra không bảo vệ cùng người liên tiếp theo luật hiện tại.
- Sói thống nhất ngoài đời, host ghi mục tiêu; xử lý Sói Trùm, Sói con và cắn lần hai theo engine.
- Tiên tri chọn ngoài đời, host nhập mục tiêu, xem kết quả soi và ra hiệu trực tiếp.
- Phù thủy: host thấy mục tiêu cắn, bình còn lại, ghi cứu/độc hoặc bỏ lượt.
- Vai khác theo `NIGHT_STEPS`/engine: Cupid, Cáo, Thầy đồng, Sói trắng, Sát nhân, Người thổi sáo… Không giả lập luật mới nếu vai hiện chỉ được xử lý thủ công; giữ khả năng ghi chú và điều hành thủ công, báo rõ mức hỗ trợ.

### 5.2. NightReview — xem trước kết quả tuyệt mật

Tạo preview từ state đã lưu và draft hiện tại; gọi logic resolve thuần trên bản sao, không mutate state đang chơi, không tiêu hao bình, không đổi pha công khai, không ghi nhật ký chính thức. Kết quả gồm danh sách tử vong dự kiến, lý do, cứu/bảo vệ, chuyển phe, kỹ năng đã dùng, hiệu ứng dây chuyền và những việc host cần xử lý tiếp.

Quản trò được quay lại sửa hành động và tính lại. Nút **Xác nhận & công bố trời sáng** là điểm commit duy nhất. Thay đổi draft làm preview cũ hết hiệu lực; re-preview trước commit.

Quản trò có quyền điều chỉnh kết quả cuối cùng khi luật chơi thực tế cần. Ưu tiên sửa hành động gốc và resolve lại. Với xử lý thủ công/override, yêu cầu lý do riêng, xác nhận rõ tác động, tính lại các hệ quả phụ thuộc (Cupid, Thợ săn, phe thắng, tiêu hao kỹ năng, v.v.). Không đơn giản sửa danh sách `dead` rồi bỏ qua invariant. Nếu chưa thể hỗ trợ override nhất quán cho một trường hợp, chặn thao tác đó và báo rõ, không âm thầm tạo state sai.

### 5.3. DayPublished — công bố

Host kiểm tra kết quả và bấm xác nhận tại thời điểm đọc thông báo cho cả bàn. Server commit atomically trạng thái hợp lệ, log riêng và public projection. Trước thao tác này, player vẫn thấy trạng thái ngày/đêm công khai cũ.

- Minh bị Sói cắn và được Bảo vệ bảo vệ: Minh vẫn còn sống, không thông báo về việc bị cắn.
- Minh bị Sói cắn và được Phù thủy cứu: tương tự, bình cứu chỉ được tính đã dùng khi commit.
- Minh bị Sói cắn không được cứu: màn hình Minh chuyển thành **Đã tử vong** khi host công bố; không hiển thị nguyên nhân.
- Đêm không ai chết: không thông báo “bạn được cứu”, không tiết lộ danh tính người bị nhắm.
- Nếu Bảo vệ trùng với bình cứu hoặc các hiệu ứng khác, tôn trọng thứ tự và tiêu hao kỹ năng theo `resolveNight` hiện tại, không tự thay luật.

Nếu Thợ săn cần xử lý sau khi chết, giữ đúng trình tự hiện tại của engine: chặn bước tiếp theo khi `pendingHunter`, cho host ghi nhận bắn hoặc bỏ lượt, commit riêng kết quả được công bố đúng lúc. Không công bố winner trước khi các bước bắt buộc hoàn tất. Nếu luật cần tiết lộ vai công khai, host chủ động thông báo; không tự leak vai qua UI.

### 5.4. Ban ngày

Người chơi tranh luận và bỏ phiếu trực tiếp. Host ghi ghế bị treo hoặc không treo; hệ thống áp dụng `hang` và các ngoại lệ hiện tại, preview khi cần, rồi host công bố. Chỉ cho sang đêm tiếp khi hoàn tất biểu quyết, không còn pending action bắt buộc và chưa có winner. Nếu thắng, host công bố rồi màn hình chuyển kết thúc; không tự lật toàn bộ bài.

## 6. Host UI — God View

Giữ Blood Moon, Manrope, Forged Brand; tách SiteNav khỏi Game HUD trong ván. Không thêm trang hoặc dashboard mới nếu có thể cải tiến `NightControl`, `DayControl` và tab hiện có.

- HUD: mã phòng, ngày/đêm, số sống/chết đã chốt, kết nối và trạng thái lưu.
- Danh sách ghế: tên, số ghế, vai thật, phe hiện tại, trạng thái; chỉ rõ trạng thái dự kiến nếu hiển thị trong review.
- Night actions: từng bước theo thứ tự, mục tiêu, kết quả soi, kỹ năng còn lại, ghi chú; không yêu cầu host cuộn quá nhiều trên mobile.
- Review panel: tách hành động gốc, kết quả engine, điều chỉnh của host, hiệu ứng dây chuyền; hai CTA **Quay lại chỉnh sửa** và **Xác nhận & công bố**.
- Night Chronicle: nhóm theo đêm/ngày, phân biệt hành động, kết quả, nguyên nhân, override và thời điểm công bố. Preview không tạo log chính thức.
- Mất mạng: hiện trạng thái chưa lưu, giữ draft trong phiên host nếu phù hợp, không báo thành công khi server chưa xác nhận. Khi conflict, tải revision mới, không tự ghi đè.

## 7. Player UI — Mortal View

Giữ cơ chế bấm giữ để xem thẻ vai, úp khi thả tay/chuyển tab. Không lộ vai trong màn tử vong.
- Đã chia bài: thẻ riêng + ngày/đêm công khai + nhãn **Còn sống**.
- Ban đêm: UI tĩnh, không âm thanh, rung, timer riêng, nút kỹ năng hoặc thông báo thay đổi mục tiêu.
- Tử vong đã công bố: nhãn **Đã tử vong**, giao diện giảm sắc nhẹ, vẫn xem được thẻ riêng, không hiện ai giết, ai cứu, cách chết hay thời điểm bị nhắm.
- Kết thúc: hiển thị thông báo công khai đã được host xác nhận, không tự tiết lộ vai người khác.
- Reload/reconnect/đổi tab: đọc lại trạng thái công khai đã lưu, không suy diễn từ cache cũ.
- Responsive: kiểm tra 390×844, 768×1024, 1440×900; VI/EN, focus, touch target, reduced motion.

## 8. Technical design (contract đề xuất)

### 8.1. State model

Tận dụng `GameState` đã có cho committed state; giữ `Tonight` làm draft hành động hoặc tách riêng nếu cần để đảm bảo projection không đọc draft. Thêm lớp public snapshot độc lập với draft/review; các tên dưới là đề xuất, Agent có thể điều chỉnh theo codebase:

```ts
type PublicGameState = {
  gameNo: number;
  publicRevision: number;
  phase: { kind: "night" | "day"; n: number };
  status: "playing" | "finished";
  deadSeats: number[]; // chỉ ghế đã công bố
  announcement?: PublicAnnouncement; // cấu trúc allowlist, không chứa nguyên nhân
};

type ManualNightDraft = {
  gameNo: number;
  night: number;
  revision: number;
  tonight: Tonight;
  stepStatus: Record<string, "pending" | "recorded" | "skipped" | "unavailable">;
};

// Private host preview: derived from committed base + draft.
// Never return through player/public view.
```

Không lưu nguyên nhân chết trong public snapshot. Không dùng `GameState.announce` hoặc `log` trực tiếp như public announcement nếu chưa đảm bảo allowlist. Không lấy `myRole` từ conversion chưa được host công bố. Giữ public state nhất quán trong cùng CAS transaction với commit.

### 8.2. API

Giữ `/api/room`. Ưu tiên action nghiệp vụ server-side thay cho gửi snapshot toàn bộ game từ browser đối với Manual mới. Tên action đề xuất:

| Action | Quyền | Hành vi |
|---|---|---|
| `manualRecordAction` | Host | Kiểm tra phase, mục tiêu, năng lực, lưu draft riêng |
| `manualPreviewNight` | Host | Tính kết quả thuần từ revision hiện tại |
| `manualPublishNight` | Host | Recompute, kiểm tra revision, xác nhận và commit công khai |
| `manualRecordVote` / `manualPublishDay` | Host | Xử lý kết quả ban ngày theo cùng nguyên tắc |
| `manualResolveHunter` | Host | Ghi nhận kỹ năng đang chờ, công bố đúng luật |
| `manualStartNight` | Host | Kiểm tra invariant, mở đêm mới |

Mỗi mutation kiểm tra `gameNo`, `gameRevision`/draft revision, mode, token, phase, seat, payload schema. Preview không phải nguồn sự thật; server recompute tại publish, không tin danh sách chết client gửi. CAS chống hai tab ghi đồng thời; publish phải idempotent đối với request retry (operation ID hoặc cơ chế tương đương). Không tiêu hao kỹ năng hoặc ghi log hai lần. Revision mismatch trả 409; token sai trả 403.

`GET` player trả projection allowlist, ví dụ `myStatus`, `publicPhase`, `publicRevision` cùng `myRole` đã được phép biết. Host response chứa game/draft/review riêng. Tách hàm projection thuần và test cả danh sách field bị cấm.

`saveGame` legacy: không để client cũ ghi đè snapshot đã migrate hoặc vượt qua publish gate. Có thể giữ riêng cho room legacy theo schema version; nếu migrate in-place không an toàn, hoàn tất ván cũ bằng code tương thích và chỉ bật flow mới cho ván mới. Không duy trì hai mutation path có quyền sửa cùng committed state mà không kiểm soát.

### 8.3. Storage & realtime

Dùng `lib/store.ts`, CAS và Cloudflare Durable Objects hiện có; không tạo cơ sở dữ liệu mới. Giữ TTL phòng. Bổ sung `normalize`/schema migration và test phòng đang diễn ra. Không suy diễn rằng mọi `dead` cũ đều đã công bố nếu không có bằng chứng; chọn cách tương thích rõ ràng và tài liệu hóa.

Chỉ phát invalidation đến player sau thay đổi công khai (deal, phase publish, vote result, reset, v.v.). Draft, preview và mục tiêu riêng không phát tín hiệu public; ngay cả thời điểm cập nhật cũng có thể làm lộ lượt bí mật. Dùng cơ chế realtime hiện tại, payload tối thiểu, không kèm role/action/target. Nếu channel đang dùng chung cho host và player, host nhận phản hồi mutation trực tiếp hoặc kênh host đã xác thực; không broadcast thay đổi riêng. Kiểm tra quyền subscribe, giới hạn kết nối/rate limit phù hợp. Poll fallback lấy public projection, đồng bộ ngay khi reconnect và trở lại tab; không tăng polling liên tục không cần thiết.

## 9. Acceptance tests

Bổ sung unit test Manual và test API/E2E; bảo toàn Guided Mode.

| ID | Scenario | Expected |
|---|---|---|
| A01 | Sói cắn A, Bảo vệ bảo vệ A | Preview A sống; player không biết; publish A vẫn sống |
| A02 | Sói cắn A, Phù thủy cứu A | Bình không bị tiêu hao khi preview; commit tiêu hao một lần; A không nhận thông báo |
| A03 | Sói cắn A không cứu | A chỉ chuyển chết sau publish, không có lý do trong player payload |
| A04 | Phù thủy đầu độc B | B chết đúng luật khi công bố, lý do chỉ host thấy |
| A05 | Sửa mục tiêu sau preview | Preview cũ không commit được; kết quả được tính lại |
| A06 | Preview nhiều lần hoặc hủy | Không đổi committed state/log/skill/public revision |
| A07 | Cupid, Bán Sói, Sói nguyền, Già làng, Sói con | Giữ semantics hiện tại; không lộ pending death/conversion; test tương tác dây chuyền |
| A08 | Thợ săn chết | Pending action chặn chuyển pha/winner sai; xử lý bắn hoặc bỏ lượt đúng luật |
| A09 | Bỏ phiếu trực tiếp, Kẻ khờ/Hoàng tử/Kẻ chán đời | Giữ luật `hang`, host điều hành; player không có nút vote Manual |
| A10 | Player/anonymous gọi host action | 403; không nhận secret state |
| A11 | DevTools/Network/WebSocket trước publish | Không có mục tiêu, nguyên nhân, draft, preview, role map, host log hoặc event riêng |
| A12 | Hai tab host cùng commit / retry sau mất mạng | Chỉ một kết quả hợp lệ; không ghi đè revision, không double-consume |
| A13 | Refresh/reconnect khi draft hoặc sau publish | Host phục hồi draft hợp lệ; player chỉ thấy committed public snapshot |
| A14 | Reset/rematch/phòng legacy | Không mang dữ liệu bí mật ván cũ; giữ ghế; migration hoặc compatibility đúng |
| A15 | Guided Mode và các role presets | Hành vi cũ không regression |
| A16 | Override hợp lệ và override không nhất quán | Log riêng, tính lại hệ quả; reject nếu không thể bảo toàn luật |
| A17 | VI/EN, desktop/mobile, role card press-to-reveal | Giao diện đọc rõ, không mất tính năng, không lộ vai ngoài ý muốn |

Các test tương tác phức tạp phải lấy kỳ vọng từ engine hiện hành và luật repo, không suy ra từ một biến thể Ma Sói khác.

## 10. Implementation sequence

1. **Audit & contracts:** đọc `AGENTS.md`, map đường đi state, route, store, player projection, xác định behavior baseline và chốt invariant. Không quét node_modules/.next/.git hoặc thêm tooling lớn nếu không cần.
2. **Engine & tests:** tách resolve Manual khỏi UI; preview thuần, kiểm tra phase/targets; bổ sung unit tests và model public state.
3. **API & storage:** host-only domain actions, commit CAS, projection allowlist, migration, realtime public-only; test quyền và concurrency.
4. **Host God View:** chọn mode rõ ràng, draft actions, review/publish, Chronicle, xử lý vote/hunter và override có kiểm soát.
5. **Player Mortal View:** trạng thái ngày/đêm/sống/chết, bảo mật thẻ, reconnect, đồng bộ public snapshot; không có action gameplay Manual.
6. **Verification:** kiểm thử đa thiết bị và hai tab host; `npm test`, `npm run build`, `npm run test:e2e` theo điều kiện môi trường; dùng TypeScript check khi phù hợp. Repo chưa khai báo script lint, không giả định có `npm run lint`. Chụp screenshot VI/EN. Nếu E2E cần dịch vụ/secret không có, ghi rõ phần chưa test; không tuyên bố pass giả.

## 11. Definition of Done

- Một ván Manual diễn ra từ chia bài đến kết thúc với người chơi chỉ dùng điện thoại nhận vai và xem trạng thái đã công bố.
- Quản trò ghi nhận toàn bộ hành động thực tế, theo dõi kỹ năng, xem preview và quyết định thời điểm công bố.
- Bị cắn nhưng được cứu không để lại thông báo hoặc dữ liệu bí mật phía người chơi.
- Các bước xử lý luật, log và kết quả thắng nhất quán, không cập nhật hai lần; phòng có thể phục hồi sau reload/reconnect.
- Guided Mode cũ, routing, nhận diện Blood Moon và lựa chọn ngôn ngữ vẫn hoạt động.
- Báo cáo cuối gồm file thay đổi, quyết định kỹ thuật, kết quả test thực tế, screenshot, hạn chế còn lại; cập nhật README/How to Play nếu hành vi đổi.

## 12. Out of scope

Automatic Game Master, AI narrator, Arena/TV, custom role builder, mở rộng bộ vai, LAN offline, hệ thống tài khoản, redesign toàn bộ UI. Có thể xây sau khi Host-assisted ổn định.

**Product principle:** Người chơi chơi Ma Sói. Quản trò điều hành Ma Sói. WereWolf ghi nhớ, tính toán và công bố đúng lúc — không làm lộ bí mật, không thay thế tương tác ngoài đời.
