# SPEC-06 — WereWolf End Game, Story Chronicle & Rematch

**Product:** WereWolf — Table & Phone  
**Target:** V2.7 (đề xuất; không phụ thuộc số phiên bản release thực tế)  
**Dependencies:** SPEC-01 — God View; SPEC-02 — Game HUD; SPEC-03 — Voting & Execution.  
**Art Direction:** Nordic Dark Fantasy × Blood Moon  
**Priority:** P0 — hoàn thiện vòng đời ván chơi.

## 1. Product intent

WereWolf hỗ trợ Ma Sói chơi trực tiếp quanh bàn. Trong ván, quản trò giữ góc nhìn Thượng Đế và người chơi chỉ biết thông tin được phép biết. Khi quản trò chính thức công bố ván đã kết thúc, ranh giới thông tin thay đổi: tất cả người chơi được xem toàn bộ vai trò và diễn biến câu chuyện của chính ván vừa chơi.

Mục tiêu không chỉ là thông báo phe thắng, mà còn tạo ra một khoảnh khắc để cả bàn cùng bàn tán: ai đã lừa ai, ai từng bị Sói cắn nhưng được cứu, ai đã đổi phe, Phù thủy dùng bình lúc nào, vì sao một quyết định làm thay đổi cục diện.

- Tự động mở toàn bộ lá bài sau khi kết quả kết thúc được quản trò công bố. Không yêu cầu host bấm thêm nút tiết lộ, không yêu cầu người chơi bấm giữ từng lá.
- Mỗi người chơi xem được cùng một bản recap trên điện thoại của mình. Không yêu cầu TV, laptop hay Arena.
- Câu chuyện dựa trên các sự kiện thực tế đã được ghi nhận, không bịa diễn biến.
- Chơi ván mới nhanh, giữ nguyên phòng, người tham gia và cấu hình hợp lệ; không mang theo vai hoặc trạng thái của ván cũ.
- Quản trò vẫn là người thông báo và điều hành trực tiếp. Không tự chạy ván mới, không tự công bố winner trong Manual Mode.

**Product principle:** Bí mật trong ván, mở toàn bộ câu chuyện sau ván, bắt đầu lại thật nhanh.

## 2. Baseline & dependency gate

Trước khi chỉnh code, đọc `AGENTS.md`, SPEC-01/02/03 và source hiện tại. Các điểm tích hợp từ baseline đã thảo luận (tên có thể đã thay đổi):

| Khu vực | Điểm cần kiểm tra |
|---|---|
| Engine | `lib/game.ts`: `GameState`, `checkWinner`, `kill`, `hang`, `normalize`, pending Hunter và log |
| Role catalog | `lib/roles.ts`: vai, phe, điều kiện thắng, chuyển phe |
| Host | `app/host/[code]/page.tsx`: DayControl, NightControl, review/publish, reset/deal |
| Player | `app/p/[code]/page.tsx`: Mortal View, RoleCard, gameNo, published status |
| Guided | `lib/guided.ts`, `components/GuidedRoom.tsx`: winner, reveal, reset hiện có |
| API | `app/api/room/route.ts`: xác thực, projection, host actions, gameNo, revision, CAS |
| Store & realtime | `lib/store.ts`, `lib/client.ts`: Durable Objects, WS invalidation, polling fallback |
| UI | Game HUD, Manrope, Blood Moon tokens, brand assets, localization VI/EN |

Xác nhận SPEC-01/02/03 đã được tích hợp và có test cho public snapshot, publish gate, night/day Chronicle, pending actions. Nếu chưa hoàn thành, bổ sung dependency nhỏ cần thiết hoặc báo blocker; không bypass bảo mật để làm màn recap chạy được.

Lập inventory các event thực tế mà engine ghi nhận. Không suy ra một mục tiêu bị cắn, được bảo vệ hay cứu từ trạng thái sống cuối ván. Nếu log cũ thiếu dữ liệu, hiển thị thông tin có thể xác minh và ghi rõ phần không được ghi nhận.

Không rewrite engine hoặc thêm database, route hệ thống hay dependency lớn chỉ cho hậu ván. Bỏ SPEC-04 Arena; SPEC-05 Audio không phải dependency. Giữ nguyên routing, QR/mã phòng, gameplay, các giới hạn người chơi và bộ vai hiện có.

## 3. Scope & priorities

| Priority | Feature | Deliverable |
|---|---|---|
| P0 | Victory detection & confirmation | Tái dùng luật thắng hiện tại; host công bố kết thúc |
| P0 | Full role reveal | Tất cả lá bài của ván vừa kết thúc mở mặc định trên mọi thiết bị người chơi |
| P0 | Story Chronicle | Timeline ngày/đêm từ committed events; kể lại các quyết định và kết quả thật |
| P0 | Finished snapshot | Winner, roster, vai, phe, diễn biến; chỉ được cấp sau publish finish |
| P0 | Quick Rematch | Giữ phòng và ghế; trở về sảnh; chia vai mới theo lệnh host |
| P0 | Privacy & concurrency | Phân quyền, gameNo, CAS, idempotency, reconnect, stale event guards |
| P1 | Game statistics | Thời lượng, số ngày/đêm, số người chơi, số bị loại từ dữ liệu thật |
| P1 | Deck / roster adjustment | Tận dụng sảnh để thêm bớt người, sửa bộ bài trước khi chia |
| P1 | Host transfer | Chỉ tích hợp nếu đã có cơ chế chuyển quyền an toàn; nếu chưa có, defer |
| P1 | Recap polish | Nhóm sự kiện nổi bật, filter theo ngày/đêm, mobile/desktop |

P0 cần hoàn thành trước khi phát hành. Không giảm chất lượng recap P0 để ưu tiên animation, thống kê phụ hay host transfer.

## 4. End-game lifecycle

```mermaid
flowchart TD
    A[Last night/day result committed] --> B{Mandatory actions pending?}
    B -->|Yes| C[Host resolves remaining action]
    C --> B
    B -->|No| D{Engine winner?}
    D -->|No| E[Continue game]
    D -->|Yes| F[Host reviews winner and recap]
    F -->|Host confirms| G[Atomic finish publication]
    G --> H[All player cards revealed + shared story]
    H --> I[Table discussion]
    I -->|Host requests rematch| J[Confirm and reset to same room lobby]
    J --> K[Adjust roster/deck if needed]
    K -->|Host deals| L[New game with new roles]
```

Map các bước này vào state machine hiện tại. `WinnerReview` là trạng thái nội bộ của host; không biến thành pha công khai và không để player thấy dự báo phe thắng.

### 4.1 Victory detection

- `checkWinner` và rule handlers hiện tại là nguồn duy nhất xác định winner và thứ tự ưu tiên điều kiện thắng.
- Kiểm tra sau commit hợp lệ của đêm, hành quyết, follow-up hoặc tác vụ bắt buộc khác theo engine.
- Nếu còn pending Hunter, tử vong dây chuyền, kỹ năng bắt buộc hoặc chưa công bố kết quả cần thiết: chưa được chốt winner cuối.
- Không đơn giản mặc định chỉ có phe Dân hoặc Sói. Tôn trọng phe riêng, thắng chung, thắng đặc biệt hoặc trường hợp khác nếu engine thực sự hỗ trợ.
- Nếu engine không đủ thông tin cho vai xử lý thủ công, host xử lý theo contract SPEC-01; không tự bịa winner hay thay luật.
- Ván hủy/dừng giữa chừng không được gán winner giả hoặc tự động công bố toàn bộ thông tin bí mật. Giữ hành vi hủy hiện có hoặc tách action rõ khỏi kết thúc hợp lệ.

### 4.2 Host review

God View hiển thị:

- Phe/người thắng theo engine, lý do nghiệp vụ và các hiệu ứng đã chốt.
- Những pending action hoặc trạng thái không hợp lệ cần giải quyết.
- Preview recap cuối ván; phần nào thiếu dữ liệu sẽ được đánh dấu.
- Thông báo rõ: **Khi công bố kết thúc, mọi người chơi sẽ thấy toàn bộ lá bài và diễn biến ván này.**
- CTA chính: **Công bố kết quả & mở toàn bộ bài**.
- CTA phụ quay lại kiểm tra; không cho quay lại gameplay đã hoàn tất bằng cách bypass engine.

Không tự công bố do timer, reload, mất kết nối hay chỉ vì engine đã tính ra winner.

### 4.3 Publish finish

Server xác thực host, mode, gameNo, revision, trạng thái, pending actions; tính lại kết quả theo engine; tạo snapshot hậu ván từ committed state và Chronicle; commit kết thúc, winner đã công bố và snapshot trong cùng transaction/CAS.

Khi thành công:
- Quản trò thông báo bằng lời cho cả bàn.
- Mọi điện thoại chuyển sang màn hình kết thúc và tự mở toàn bộ lá bài.
- Story Chronicle được phép đọc ngay, không có công tắc reveal riêng.
- Player đang offline nhận trạng thái kết thúc + recap khi reconnect, nếu phòng và ván vẫn còn hiệu lực.

Nếu kết nối lỗi, không render recap lạc quan từ host draft. Refetch authoritative state trước retry. Không phát kết quả hai lần.

## 5. Full Role Reveal — mở toàn bộ lá bài

### 5.1 Hành vi trên điện thoại người chơi

Sau `finished` đã công bố, mặc định hiển thị toàn bộ bài của roster cuối ván ở trạng thái mặt ngửa. Không yêu cầu press-to-reveal ở màn hậu ván. Tên người, số ghế, nhân vật và phe hiện tại được trình bày dễ đối chiếu.

- Người còn sống/đã bị loại được đánh dấu bằng chữ và icon.
- Nếu có đổi vai hoặc đổi phe, hiển thị vai/phe ban đầu → cuối ván và chỉ rõ thời điểm chuyển đổi nếu có event thật.
- Đánh dấu người hoặc phe thắng theo winner contract, không suy từ màu role.
- Người đã chết vẫn có quyền xem recap như người sống sau khi kết thúc.
- Danh sách phải bao phủ toàn bộ roster của ván vừa chơi, kể cả ghế bị loại hoặc mất kết nối. Dùng roster đã đóng băng, không lấy danh sách lobby mới để dựng ván cũ.
- Tận dụng artwork/RoleCard hiện có. Không tạo hình nhân vật mới trong spec này.

Trong active game, kể cả người đã chết hoặc host đang review winner, giữ nguyên press-to-reveal và mọi giới hạn thông tin của SPEC-01/02/03.

### 5.2 Finished screen

Thứ tự hiển thị trên mobile:
1. Winner banner: “Ván chơi kết thúc”, phe/người thắng đúng luật.
2. Thống kê gọn (nếu dữ liệu có thật).
3. **Tất cả lá bài đã được lật** — lưới hoặc danh sách nhân vật.
4. **Câu chuyện của ván đấu** — timeline, sự kiện đáng nhớ.
5. Trạng thái chờ quản trò bắt đầu ván mới.

Có thể dùng tab **Lá bài** / **Diễn biến** để giảm cuộn với 20 người; tab mặc định mở danh sách bài. Cả hai tab đọc cùng finished snapshot. Không cần tất cả điện thoại cùng phát hiệu ứng hoặc âm thanh.

## 6. Story Chronicle — câu chuyện sau ván

### 6.1 Nguồn dữ liệu

Tái sử dụng Night/Day Chronicle của SPEC-01/03 và committed engine events. Mở rộng structured event logging nếu cần để đủ dữ liệu kể chuyện, không xây một engine chạy lại trận đấu.

Mỗi event cần định danh ổn định theo gameNo, thứ tự authoritative, round/phase, loại, các ghế liên quan, kết quả và quan hệ nhân quả nếu đã được engine xác định. Event dùng seat ID và roster frozen; không dùng tên người chơi làm khóa.

Chỉ ghi hành động đã được host xác nhận/commit hoặc quyết định chính thức được lưu theo contract hiện có. Không đưa thao tác draft bị sửa, preview bị hủy hoặc retry trùng vào câu chuyện. Nếu host override, kể kết quả cuối thực tế; lý do riêng/tự do của host không đưa vào recap mặc định.

### 6.2 Timeline

Chia theo đêm/ngày và trình tự thực tế:
- Bắt đầu: thành phần ván và sự kiện ghép đôi/chọn vai nếu có.
- Ban đêm: hành động được ghi nhận của Sói, Bảo vệ, Tiên tri, Phù thủy và các vai khác.
- Kết quả ban đêm: tấn công thành công/thất bại, cứu, bảo vệ, chuyển phe, tử vong dây chuyền, các trigger được giải quyết.
- Ban ngày: người bị treo/không treo, kết quả biểu quyết, lượt vote lại nếu có dữ liệu, miễn hành quyết, hành động phát sinh.
- Kết thúc: sự kiện quyết định và phe/người thắng.

Không giả định mọi bộ bài đều có mọi chức năng. Nếu chỉ lưu kết quả treo trực tiếp, không dựng danh sách người bỏ phiếu hoặc số phiếu giả. Không có lời thoại ngoài đời thì không dựng lời thoại.

### 6.3 Narrative format

Tạo câu chuyện bằng template deterministic từ structured event. Không dùng LLM, API tạo văn bản, AI narrator hoặc suy diễn tâm lý. Tách localization VI/EN khỏi dữ liệu sự kiện.

Ví dụ minh họa, không phải luật cố định hoặc dữ liệu thật:

> **Đêm 1 — Một mạng sống được giữ lại**  
> Bầy Sói nhắm vào Minh. Bảo vệ cũng chọn Minh trong đêm đó. Theo kết quả engine đã chốt, Minh sống sót.
>
> **Ngày 1 — Hội đồng làng**  
> Cả làng quyết định treo Hùng. Kết quả được quản trò công bố: Hùng bị loại.
>
> **Đêm 2 — Bình cứu cuối cùng**  
> Bầy Sói tấn công Linh. Phù thủy sử dụng bình cứu. Linh vẫn sống khi trời sáng.
>
> **Kết thúc — Phe Dân chiến thắng**  
> Ván đấu kết thúc theo điều kiện thắng đã được engine xác nhận.

Nếu nhiều hiệu ứng cùng tác động, chỉ giải thích nguyên nhân khi rule event xác nhận. Phân biệt “Bảo vệ chọn Minh” với “Bảo vệ đã cứu Minh”; không tự gán công cứu nếu kỹ năng khác mới là nguyên nhân thực sự.

### 6.4 Highlights (P1)

Chọn một số event nổi bật từ dữ liệu có cấu trúc: được cứu, đổi phe, tử vong dây chuyền, miễn hành quyết, phiếu hòa, sự kiện kết thúc. Không gán danh hiệu “MVP”, “kẻ nói dối hay nhất” hoặc đánh giá con người nếu không có dữ liệu.

Tất cả người chơi có thể xem toàn bộ timeline; highlights chỉ là lối tắt, không thay thế diễn biến.

## 7. Privacy & publication boundary

Đây là một thay đổi có chủ đích so với việc giữ kín thông tin trong SPEC-01/02/03: thông tin gameplay bí mật được mở rộng quyền đọc **chỉ sau khi host publish finish của ván tương ứng**.

| Dữ liệu | Host trong ván | Player trong ván (kể cả đã chết) | Player sau published finish |
|---|---|---|---|
| Vai của mình đã công bố | Có | Có | Có |
| Vai/phe của cả roster | Có | Không | Có, frozen finished roster |
| Mục tiêu kỹ năng, kết quả cứu/bảo vệ | Có | Không (trừ quyền riêng của Guided theo luật) | Có, event đã commit |
| Nguyên nhân chết, chuyển phe | Có | Không mặc định | Có, theo recorded events |
| Preview, draft bị hủy, private revision | Có theo quyền | Không | Không |
| Ghi chú cá nhân, lý do override nội bộ, audit kỹ thuật | Có theo quyền | Không | Không |
| Token, session secret, IP, thông tin kỹ thuật nhạy cảm | Không đưa vào UI/recap | Không | Không |
| Phe thắng chưa công bố | Có | Không | Chỉ winner đã công bố |

- Recap dành cho người chơi đã xác thực thuộc roster của ván đó và host. Biết mã phòng không mặc nhiên cho quyền đọc recap.
- Không cho player mới vào sảnh rematch truy cập lịch sử ván trước nếu không thuộc roster đủ quyền của ván đó.
- Không export raw `GameState`, host log, host notes, raw error hay toàn bộ audit trail. Tạo allowlist recap riêng từ domain events.
- Không gửi recap sớm trong prefetch, HTML/SSR, client props, hidden DOM, localStorage, Service Worker cache, WebSocket, analytics.
- `Cache-Control: no-store` cho game/recap response. Escape tên và dữ liệu text; không render HTML do người chơi nhập.
- Finished reveal không bao giờ tiết lộ role/draft của gameNo mới.
- Giữ Guided Mode riêng: trong ván tuân thủ projection hiện tại; không đổi timing thắng hay behavior đang chạy chỉ để khớp Manual. Chỉ tích hợp recap với Guided khi kết thúc authoritative và có đủ structured events; thiếu dữ liệu phải ghi rõ, không tạo sự kiện giả.

## 8. Technical contract (proposed)

Các tên dưới là gợi ý. Reuse domain model và action hiện hành nếu tương đương.

```ts
type FinishedPlayer = {
  seat: number;
  displayName: string;
  initialRoleId?: string;
  finalRoleId: string;
  initialFactionId?: string;
  finalFactionId: string;
  status: "alive" | "dead";
};

type RecapEvent = {
  id: string;
  sequence: number;
  phase: "setup" | "night" | "day" | "finish";
  round?: number;
  kind: string; // registered event types only
  // typed, allowlisted payload per kind (seat IDs, role IDs, actual outcome).
};

type FinishedGameSnapshot = {
  gameNo: number;
  publicRevision: number;
  publishedAt: number;
  winner: PublishedWinner; // map from actual engine winner contract
  roster: FinishedPlayer[];
  events: RecapEvent[];
  coverage: "complete" | "partial";
  stats?: {
    durationMs?: number;
    days?: number;
    nights?: number;
    players: number;
    eliminated?: number;
  };
};
```

`RecapEvent` phải có discriminated union/schema thực tế khi triển khai; không dùng free-form raw payload. `coverage` chỉ là complete nếu dữ liệu đã ghi đủ theo contract; thiếu lịch sử phải đánh dấu partial.

Finished snapshot đóng băng sau publish, không recompute từ lobby mới. Winner, stats và events phải nhất quán với cùng committed revision. Dùng timestamp server; tính thời lượng từ mốc bắt đầu/kết thúc đã lưu (bao gồm thời gian pause nếu không có dữ liệu pause riêng), không dựng giá trị ước lượng.

### 8.1 API & atomicity

Giữ `/api/room` và xác thực hiện có. Các action tên đề xuất:

| Action | Quyền | Hành vi |
|---|---|---|
| `manualPublishFinish` | Host | Recompute winner, check pending, tạo snapshot, commit/publish atomically |
| `getFinishedRecap` hoặc projection GET tương đương | Host / eligible player | Trả finished snapshot đúng gameNo khi đã published |
| `rematch` hoặc reset action hiện có | Host | Xác nhận finished, reset atomically về lobby, giữ room/ghế/config hợp lệ |
| `deal` | Host | Validate cấu hình và chia vai mới sau rematch |

Nếu recap lớn, GET có thể tách riêng hoặc fetch theo nhu cầu sau finished; không thêm socket loop. Snapshot phải sẵn sàng khi finish publish, không công bố rồi mới chạy tác vụ không đảm bảo hoàn thành.

Mutation phải check token, mode, gameNo, revision, phase, operation ID. CAS ngăn ghi đè từ hai tab. Duplicate publish/rematch trả kết quả đã commit hoặc xác nhận authoritative state; không tăng gameNo hoặc reset hai lần. Stale request trả conflict theo contract hiện hành.

### 8.2 Realtime & storage

- Tái sử dụng Durable Objects/store và WebSocket invalidation + polling fallback.
- Public event chỉ báo thay đổi công khai tối thiểu; không mang toàn bộ role map hoặc Chronicle.
- Client fetch recap sau khi nhận finished authoritative, validate gameNo trước khi render.
- Không phát invalidation cho preview winner hoặc log riêng trong active game.
- Nếu reset xảy ra giữa lúc fetch recap, client bỏ response gameNo cũ, clear recap state, trở về sảnh.
- Giữ TTL hiện tại; không thêm kho lịch sử vĩnh viễn. P0 chỉ cần giữ snapshot khi ván đã kết thúc còn là ván hiện tại. Sau rematch không cấp endpoint lịch sử công khai và không trộn state ván trước. Không hứa thu hồi thông tin đã thực sự được người chơi nhìn thấy/chụp lại.
- Phòng legacy thiếu event data: nếu trạng thái kết thúc đã công bố được xác minh, hiển thị recap partial từ nguồn đáng tin; nếu không xác minh được publication, giữ kín.
- Tránh tạo hai hệ thống revision hoặc hai mutation path có thể bypass publish gate.

## 9. Quick Rematch — chơi lại trong phòng cũ

### 9.1 Happy path

1. Ván kết thúc và mọi người xem bài/recap, bàn tán trực tiếp.
2. Quản trò bấm **Chơi ván mới**.
3. Hộp xác nhận nêu rõ: recap ván này sẽ không còn mở trong phòng, vai và trạng thái được đặt lại, người chơi không cần quét QR lại.
4. Server kiểm tra quyền và gameNo, atomically reset về lobby.
5. Người chơi đang kết nối tự trở về sảnh; offline reconnect nhận lobby mới. Không cần tham gia phòng lại nếu session/ghế vẫn hợp lệ.
6. Quản trò kiểm tra bộ bài, số ghế, mode và bắt đầu chia vai mới bằng thao tác riêng.
7. Người chơi nhận bài mới úp mặc định; không còn nhìn thấy recap hoặc role map của ván trước trong UI.

Không auto-deal khi bấm rematch; giữ bước sảnh để thêm/bớt người và chỉnh bộ bài. Không auto-reset theo timer; cả bàn được quyền bàn tán bao lâu tùy thích.

### 9.2 Preserve / reset matrix

| Giữ qua rematch | Xóa hoặc khởi tạo lại |
|---|---|
| Room code, QR/link phòng | Role assignments, initial/final faction state |
| Host session/token hợp lệ | Alive/dead status, conversion, lovers, role flags |
| Ghế, tên, player session hợp lệ | Skill usage, bình thuốc, cooldown, previous targets |
| Deck configuration và rule settings còn hợp lệ | Night/day draft, preview, ballots, pending Hunter/effects |
| Ngôn ngữ và preference không phụ thuộc ván | Winner, finished snapshot, public announcement, Chronicle |
| Hạ tầng socket/polling hiện tại | Timer/deadline, round/phase, role-reveal local state, pending client mutation |

Không đổi gameNo ở mỗi refresh. Mỗi ván mới phải có identity khác ván cũ ngay khi reset hoặc tại điểm lifecycle hiện có, với guard đủ mạnh để request của ván trước không mutate lobby/ván mới. Không reset revision theo cách khiến stale request hợp lệ.

Nếu config deck không còn khớp roster, giữ làm draft và chặn deal cho đến khi host sửa. Không tự bỏ vai/người chơi để vừa số lượng.

### 9.3 Roster & host management (P1)

Tái sử dụng cơ chế lobby: thêm/bớt người, ghế trống, đổi tên theo hành vi hiện có. Việc thay quản trò chỉ được làm nếu có transfer contract xác thực và nguyên tử, thu hồi quyền host cũ, cấp quyền host mới đúng đối tượng. Không chia sẻ host token hoặc thêm transfer không an toàn để đạt P1.

## 10. UI/UX — Blood Moon Epilogue

Giữ Manrope, Game HUD và brand assets hiện tại. Màn hậu ván là một chương kết của trò chơi, không phải trang dashboard phân tích nặng nề.

- Winner banner dùng màu phe/semantic token hợp lệ, typography mạnh, không để animation che kết quả.
- Role reveal: grid 2 cột hoặc danh sách trên mobile tùy độ dài label; desktop mở rộng theo container. Tất cả mặt bài đã mở; hỗ trợ xem chi tiết mà không buộc bấm từng lá.
- Story: vertical timeline, phân nhóm Ngày/Đêm; icon phù hợp, tên và số ghế nhất quán; các tình tiết cứu người/đổi phe được nhấn nhẹ.
- Host có cùng màn recap cùng điều khiển rematch. Player chỉ có trạng thái chờ host, không có nút reset/deal gây hiểu nhầm.
- Không tự chuyển tab, ép cuộn, mở modal fullscreen hoặc yêu cầu thiết bị chung.
- Hỗ trợ reduced motion; có thể dùng reveal animation nhẹ một lần nhưng không được trì hoãn quyền đọc hoặc lặp lại khi refetch.
- Tương phản, keyboard focus, touch targets 44px, VI/EN, không overflow ở 390×844, 768×1024 và 1440×900.
- Dùng trạng thái lỗi/reconnect rõ ràng. Khi chưa fetch được recap, hiển thị kết quả đã xác nhận nếu có và nút thử lại; không render dữ liệu giả.

## 11. Acceptance tests

| ID | Scenario | Expected |
|---|---|---|
| END-01 | Winner theo engine, host chưa publish | Chỉ host thấy; player chưa thấy kết thúc/recap |
| END-02 | Pending Hunter/chain action | Chặn finish cho đến khi hoàn tất đúng luật |
| END-03 | Phe thắng đặc biệt/chuyển phe | Winner đúng precedence engine |
| END-04 | Host publish hợp lệ | Winner + finished snapshot atomic, mọi người thấy kết thúc |
| END-05 | Player sống và chết | Đều xem được toàn bộ lá bài và timeline sau finish |
| END-06 | Tất cả role cards | Mặt ngửa mặc định; không press-to-reveal |
| END-07 | Bán Sói/role conversion | Initial/final role/faction đúng event đã commit |
| END-08 | Bị cắn nhưng được bảo vệ | Trong ván không lộ; recap sau finish kể đúng sự kiện |
| END-09 | Bị cắn nhưng được Phù thủy cứu | Trong ván không lộ; recap ghi cứu đúng, không bịa |
| END-10 | Bảo vệ và cứu cùng mục tiêu | Không gán nguyên nhân sai; tuân engine |
| END-11 | Hành động draft bị sửa/hủy | Không xuất hiện trong story |
| END-12 | Vote trực tiếp không có tally | Không dựng số phiếu/cử tri giả |
| END-13 | Chronicle thiếu log | Recap partial, hiển thị rõ thiếu dữ liệu |
| END-14 | Preview winner bị stale | Publish reject/conflict, refetch trước xác nhận |
| END-15 | Player/anonymous gọi publish/reset | Reject, không mutate hoặc trả host data |
| END-16 | Người không thuộc roster đọc recap | Reject; không lộ role map |
| END-17 | HTTP/WS/DOM/SSR trước finish | Không có full role map, private events, winner dự kiến |
| END-18 | Recap sau finish | Không có token, private notes, raw draft, private revision |
| END-19 | Duplicate publish/retry timeout | Một snapshot, một finish commit |
| END-20 | Refresh/reconnect sau finish | Snapshot đúng gameNo, đủ bài/story |
| END-21 | Hủy ván giữa chừng | Không tự đặt winner hay full reveal |
| END-22 | Host rematch | Giữ code, ghế và config hợp lệ; trở về lobby |
| END-23 | Reset toàn bộ trạng thái | Không còn role, skill, deadline, vote, winner, log cũ |
| END-24 | Deck không khớp roster mới | Chặn deal, host có thể chỉnh |
| END-25 | Deal ván mới | Chia vai mới bằng engine; thẻ úp, không recap cũ |
| END-26 | Hai host tab rematch đồng thời | Một reset hợp lệ; không tăng identity hai lần |
| END-27 | Response/event ván cũ tới sau reset | Client bỏ qua; server reject stale mutation |
| END-28 | Người chơi mới vào lobby | Không được cấp recap ván trước |
| END-29 | Guided regression | Timing, winner, nhiệm vụ, reset, privacy hiện hành không hỏng |
| END-30 | Legacy room + TTL hết hạn | Tương thích an toàn, không suy đoán event; báo hết hạn rõ |
| END-31 | Mobile/tablet/desktop, VI/EN | Đọc đủ bài/story; không overflow, focus đúng |
| END-32 | Full match → finish → rematch → second match | Hai ván độc lập, chung room, không leak và không state carryover |

Dùng fixture đúng role catalog/test hiện có, không hardcode luật khác. Kiểm tra nhiều browser context, host và player thật; test API negative, websocket/poll fallback và concurrency. P1 test bổ sung cho thống kê và host transfer nếu triển khai.

## 12. Implementation sequence

1. Audit source, đối chiếu SPEC-01/02/03, xác định winner/publish/reset/projection và Chronicle contracts. Dùng codegraph/index có sẵn nếu phù hợp; không scan node_modules/.next/.git hay cài tooling lớn chỉ vì spec.
2. Implement hoặc tái sử dụng structured committed events và pure recap builder; unit test ordering, role mapping, causal outcomes và missing data.
3. Bổ sung finish publication server-side, frozen roster/snapshot, CAS/idempotency, permission & allowlist tests.
4. Tích hợp God View review và nút công bố; Mortal View finished screen với toàn bộ bài mở và Story Chronicle.
5. Tái sử dụng reset/rematch hiện tại, kiểm tra preserve/reset matrix, stale gameNo guard, reconnect và Guided.
6. Polish Blood Moon, accessibility, localization; thống kê/P1 chỉ sau khi P0 ổn định.
7. Chạy scripts thực tế trong package.json: unit tests, build, typecheck/lint, E2E nếu môi trường hỗ trợ. Test hai ván liên tiếp nhiều client, mất mạng ngay lúc finish/reset. Chụp screenshot host review, winner, role reveal, timeline, mobile và lobby sau reset.

Ghi rõ lệnh đã chạy, kết quả thật, test chưa chạy, blocker môi trường/secret và tính năng defer. Không đánh dấu pass nếu chưa kiểm chứng. Không deploy production hay thay đổi hạ tầng nếu không được yêu cầu.

## 13. Definition of Done

- Manual Mode kết thúc đúng luật, host có quyền xác nhận cuối, không bỏ qua pending action.
- Sau publish finish, tất cả người chơi đã xác thực đều thấy toàn bộ lá bài mở và cùng bản diễn biến của ván trên điện thoại.
- Story Chronicle phản ánh hành động/kết quả thật, giải thích các lần bị cắn nhưng được cứu, bảo vệ, đổi phe hoặc bị loại khi dữ liệu có thật.
- Không lộ recap hoặc vai của người khác trong active game; không lộ thông tin kỹ thuật/ghi chú nội bộ ở hậu ván.
- Quick Rematch giữ room, người chơi và config hợp lệ; reset sạch và chia vai mới riêng.
- Không duplicate commit, stale write, cross-game leak, lỗi reconnect hay Guided regression.
- Có automated tests, screenshot và báo cáo thay đổi. Cập nhật README/How to Play để nêu rõ mọi vai và diễn biến gameplay được mở sau khi host công bố kết thúc.

## 14. Out of scope & next step

Không xây WereWolf Arena (SPEC-04 đã loại bỏ), hệ thống Audio (SPEC-05 tùy chọn), LLM storytelling, video replay, tài khoản, lịch sử vĩnh viễn, leaderboard, chia sẻ recap public bằng URL, custom roles hoặc automatic game master trong scope này.

Sau khi SPEC-06 hoạt động ổn định, ưu tiên SPEC-07 — Advanced Deck Builder: tương thích vai, cân bằng bộ bài, preset theo số người và mức độ phức tạp. Không thêm vai mới trước khi vòng lặp hai ván liên tiếp đã được kiểm thử.

**Final product statement:** Trong ván, mọi bí mật được giữ kín. Khi màn đêm cuối cùng khép lại, cả bàn được nhìn thấy câu chuyện thật sự của ván Ma Sói — và có thể bắt đầu một câu chuyện mới ngay trong cùng căn phòng.
