# SPEC-03 — WereWolf Voting & Execution Engine

**Target:** V2.4 (đề xuất)  
**Dependencies:** SPEC-01 — God View & Assisted Game Master; SPEC-02 — Game HUD & Phase Experience  
**Scope:** Quy trình ban ngày trong Manual / Host-assisted Mode, từ thảo luận tới công bố kết quả và chuyển đêm.  
**Art Direction:** Nordic Dark Fantasy × Blood Moon.

## 1. Product objective

WereWolf — Table & Phone hỗ trợ chơi Ma Sói trực tiếp quanh bàn. Ban ngày, người chơi tranh luận, đề cử, giơ tay hoặc chỉ định trực tiếp; quản trò ghi nhận quyết định của cả bàn trên thiết bị riêng.

- Quản trò được chọn trực tiếp người bị treo cổ hoặc sử dụng bộ đếm phiếu.
- Engine hỗ trợ kiểm tra luật, tính toán kỹ năng, hiệu ứng dây chuyền và điều kiện thắng.
- Quản trò kiểm tra kết quả, quyết định thời điểm công bố và thông báo bằng lời.
- Người chơi chỉ nhận trạng thái sống/chết và thông tin công khai đã được phép công bố.
- Không thêm nút vote, chọn mục tiêu, xác nhận hành quyết hay nhiệm vụ riêng trên điện thoại người chơi Manual.
- Guided Mode vẫn có luồng biểu quyết điện tử riêng và phải được giữ nguyên.

**Success principle:** Hệ thống ghi nhớ và tính toán thay quản trò; không thay quyền điều hành của quản trò và không thay tương tác trực tiếp của người chơi.

## 2. Baseline & dependency gate

Đọc `AGENTS.md`, SPEC-01, SPEC-02 và source mới nhất trước khi chỉnh sửa. Đối chiếu các điểm tích hợp từ baseline của SPEC-01:

| Khu vực | Điểm cần kiểm tra |
|---|---|
| Engine | `lib/game.ts`: `GameState`, `hang`, `kill`, `checkWinner`, `startNight`, pending Hunter |
| Role rules | `lib/roles.ts`: catalog và luật của các vai hiện có |
| Host | `app/host/[code]/page.tsx`: `DayControl`, danh sách ghế, Chronicle, review/publish |
| Player | `app/p/[code]/page.tsx`: Mortal View và public phase/life status |
| Guided | `lib/guided.ts`, `components/GuidedRoom.tsx`: logic biểu quyết riêng |
| Room API | `app/api/room/route.ts`: host auth, CAS, gameNo, revisions, projections |
| Store & realtime | `lib/store.ts`, `lib/client.ts`: Durable Objects, WebSocket invalidation, fallback |
| UI | Game HUD, semantic design tokens Blood Moon, localization VI/EN |

Tên file và action có thể đã thay đổi. Đây là baseline từ SPEC-01/02, không phải xác nhận source đã triển khai hai spec.

**Dependency gate:** Xác minh Manual đã có public snapshot độc lập, host-only mutation, publish gate, revision checks, reconnect và Game HUD như hai spec trước. Nếu thiếu, hoàn thiện prerequisite tối thiểu trong cùng hệ thống hoặc ghi rõ blocker; không dùng state client để giả lập bảo mật và không tạo engine thứ hai.

Lập danh sách behavior hiện tại của `hang`, tie handling, pendingHunter và các vai liên quan trước khi sửa. Nguồn luật là source, role catalog và test hiện có; không nhập luật từ một biến thể Ma Sói khác.

## 3. Scope and priorities

| Priority | Feature | Deliverable |
|---|---|---|
| P0 | Direct Execution | Host chọn người bị treo hoặc không treo |
| P0 | Vote Counter | Nhập số phiếu thủ công, kiểm tra tổng và hòa phiếu |
| P0 | Review & Publish | Preview thuần; công bố có xác nhận, atomic và idempotent |
| P0 | Role resolution | Dùng engine hiện có xử lý miễn chết, hiệu ứng dây chuyền, pending action |
| P0 | Win condition & transition | Không mở đêm khi còn tác vụ bắt buộc hoặc kết quả chưa công bố |
| P0 | Privacy & persistence | Draft riêng, public snapshot, CAS, refresh/reconnect |
| P1 | Revote & weighted tally | Chỉ hỗ trợ luật đã xác minh, có audit trail |
| P1 | Day Chronicle | Lịch sử nội bộ, kết nối Night Chronicle |
| P1 | Discussion timer | Tái sử dụng timer của SPEC-02; không tự chuyển pha |
| P1 | UX refinement | Mobile, keyboard, VI/EN, feedback lỗi, Blood Moon |

P0 là điều kiện phát hành; P1 triển khai sau khi P0 ổn định. Không thêm vai, sửa luật cốt lõi hoặc phát triển Arena/Audio trong spec này.

## 4. Day lifecycle

Luồng logic tham khảo; map vào state machine hiện có thay vì thêm state song song.

```mermaid
flowchart TD
    A[Day published] --> B[Discussion]
    B --> C[Host records decision]
    C --> D{Direct or tally}
    D --> E[Direct target or no execution]
    D --> F[Tally votes]
    F --> G{Tie or unresolved?}
    G -->|Yes| H[Revote or permitted host decision]
    H --> C
    G -->|No| I[Execution review]
    E --> I
    I -->|Edit| C
    I -->|Host confirms| J[Publish result atomically]
    J --> K{Mandatory action pending?}
    K -->|Yes| L[Host resolves and publishes follow-up]
    L --> K
    K -->|No| M{Winner?}
    M -->|Yes| N[Host publishes game over]
    M -->|No| O[Host starts next night]
```

`Discussion`, `VoteDraft`, `Review` là tiến độ riêng của host, không mặc định là phase công khai mới. Trừ thông tin timer đã được phép công bố, Mortal View vẫn ở ngày hiện tại đến khi host publish.

Các kỹ năng bắt buộc cần tuân thủ đúng thứ tự hiện có. Nếu engine cần xử lý một hiệu ứng trước publication, đưa vào review; nếu kỹ năng cần được gọi sau khi người đó chết (ví dụ Thợ săn theo luật hiện hành), giữ bước follow-up riêng, khóa chuyển đêm và chưa công bố winner khi còn pending.

### 4.1 Discussion

- Host bắt đầu/dừng/đặt lại timer nếu SPEC-02 đã có contract phù hợp.
- Timer lưu deadline authoritative trên server; client hiển thị từ deadline, không request mỗi giây.
- Hết giờ chỉ nhắc host. Không tự mở bỏ phiếu, chọn người chết hoặc chuyển đêm.
- Cho phép bỏ qua timer và điều hành hoàn toàn bằng lời.

### 4.2 Record decision

Sau thảo luận, host chọn phương thức Direct hoặc Tally. Giữ lựa chọn trong draft; có thể chuyển phương thức trước khi publish, yêu cầu xác nhận nếu bỏ dữ liệu đã nhập. Một ngày chỉ có một quyết định hành quyết chính đã commit, trừ khi luật hiện có cho phép nhiều lượt xử lý; follow-up không phải lượt vote mới.

Phân biệt rõ chưa nhập, không treo (quyết định chủ động) và kết quả có mục tiêu.

## 5. Voting methods

### 5.1 Direct Execution — mặc định đề xuất

Đây là cách nhanh nhất cho nhóm chơi trực tiếp.

- Host chọn một ghế còn sống và hợp lệ từ danh sách.
- Có tùy chọn **Không treo ai** nếu luật ván cho phép; nếu dùng quyền điều hành thủ công ngoài luật chuẩn, ghi rõ override.
- Host không cần nhập người nào đã bỏ phiếu cho ai.
- Hệ thống không được tự chọn mục tiêu thay host.
- Bấm **Xem trước kết quả** để engine xử lý `hang` hoặc hành vi không treo đã được xác minh.
- Mục tiêu bị loại dự kiến không đồng nghĩa chắc chắn chết (ví dụ miễn hành quyết hoặc kỹ năng đặc biệt).

### 5.2 Vote Counter — tùy chọn

Host ghi số phiếu thực tế nghe/đếm tại bàn. Giao diện hiển thị danh sách ứng viên hợp lệ, số ghế, tên, bộ đếm +/−, nhập số nguyên trực tiếp và tổng phiếu đã ghi.

- Chỉ ghế hợp lệ theo luật mới là ứng viên; không dùng tên làm khóa.
- Số phiếu không âm, hữu hạn, nguyên trong phạm vi hợp lệ. Validate trên server.
- Nếu luật thông thường có một phiếu mỗi người, tổng phiếu không vượt số người có quyền bỏ phiếu; nếu có trọng số, dùng ngân sách phiếu hợp lệ theo luật.
- Không mặc định mọi người sống đều có quyền bỏ phiếu nếu vai/hiệu ứng hiện hành có ngoại lệ.
- Có thể ghi nhận bỏ phiếu trắng hoặc không bỏ phiếu; không đồng nhất dữ liệu chưa nhập với phiếu trắng.
- Nếu chỉ nhập tổng phiếu theo ứng viên, không tuyên bố xác minh được từng cử tri hoặc chống bầu hai lần.
- Host xác nhận đã đếm xong; hệ thống không tự kết thúc biểu quyết chỉ vì số phiếu đạt ngưỡng.
- Tính người dẫn đầu theo quy tắc hiện hành: không giả định luôn là plurality hoặc đa số tuyệt đối nếu luật yêu cầu khác.
- Nếu luật cần dữ liệu từng cử tri hoặc hiệu ứng phức tạp không thể xác minh từ tổng phiếu, yêu cầu host nhập dữ liệu cần thiết hoặc chuyển Direct; không đoán.

### 5.3 Weighted voting (P1)

Chỉ kích hoạt với role/rule đã tồn tại và được test. Không tự thêm vai Trưởng làng hoặc mặc định phiếu gấp đôi.

Tái sử dụng rule hiện hành để tính eligibility, trọng số, và hạn chế. Nếu nhập số phiếu đã tính trọng số, UI phải ghi rõ đơn vị; không nhân trọng số lần hai. Nếu cần tự tính, sử dụng danh sách cử tri theo seat ID, mỗi cử tri chỉ có một lựa chọn hợp lệ trong lượt vote.

### 5.4 Tie & revote

- Khi hòa phiếu hoặc không đạt ngưỡng: hiển thị trạng thái chưa phân xử, danh sách ứng viên liên quan và lựa chọn hợp lệ.
- Không tự chọn ngẫu nhiên người chết.
- Cho phép vote lại theo luật hiện tại, chọn không treo hoặc ghi quyết định trực tiếp của host nếu hợp lệ.
- Nếu luật giới hạn ứng viên ở lượt vote lại, enforce giới hạn trên server.
- Revote tăng ballot round riêng, không tăng ngày và không thay trạng thái tử vong.
- Lưu lượt vote cũ trong draft history/Chronicle riêng; không cộng dồn phiếu giữa các lượt trừ khi luật quy định.
- Không tự treo khi tất cả phiếu bằng 0 hoặc host chưa hoàn tất nhập.

## 6. Execution preview & rule resolution

### 6.1 Pure preview

Preview được tính từ committed state + draft + rule configuration, trên bản sao hoặc hàm thuần. Không mutate game đang chơi, không tiêu hao kỹ năng, không ghi official log, không đổi winner/public phase.

Host thấy:
- Quyết định ban đầu, mục tiêu, phương thức, lượt bỏ phiếu.
- Kết quả theo engine: người chết, người được miễn, hiệu ứng, thay đổi quyền bỏ phiếu hoặc vai/phe.
- Hiệu ứng dây chuyền và tác vụ còn phải giải quyết.
- Điều kiện thắng dự kiến (nếu có), cảnh báo chưa thể xác định khi còn pending.
- Lý do nghiệp vụ, override và tác động; tất cả chỉ host thấy.

Preview hết hiệu lực khi đổi target, phiếu, luật hoặc revision nền. Nếu cần randomness theo luật, dùng outcome/seed do server quản lý, ổn định cho cùng draft/review; không để preview và publish ngẫu nhiên khác nhau ngoài ý muốn.

### 6.2 Role interactions

Tận dụng `hang`, `kill`, `checkWinner` và các handler hiện có. Audit các vai liên quan như Kẻ khờ, Hoàng tử, Kẻ chán đời, Thợ săn, Cupid và vai có miễn chết/điều kiện thắng riêng nếu catalog có. Không giả định chi tiết kỹ năng chỉ dựa trên tên.

Kiểm thử riêng:
- Mục tiêu được miễn hoặc không chết: không đánh dấu tử vong sai; theo dõi kỹ năng/hiệu ứng đúng luật.
- Tử vong dây chuyền: không giết trùng ghế, không tiêu hao skill nhiều lần, không bỏ sót trigger.
- Pending Hunter: host ghi nhận mục tiêu/bỏ lượt nếu được phép; không cho player chọn trong Manual.
- Điều kiện thắng đặc biệt: giữ precedence theo engine, không ưu tiên phe Sói/Dân tùy ý.
- Không treo: không gọi kill giả, vẫn kết thúc bước biểu quyết đúng quy định.

Nếu vai chưa được hỗ trợ tự động, giữ khả năng điều hành thủ công có kiểm tra invariant; không giả vờ engine đã hỗ trợ đầy đủ 30 vai.

### 6.3 Host correction / override

Trước publish, host được sửa target, phiếu hoặc quay lại thảo luận. Tính lại preview sau thay đổi. Đây là Undo của draft, không phải rollback public state.

Nếu host cần điều chỉnh kết quả ngoài quy tắc thông thường, dùng cơ chế override của SPEC-01: lý do riêng, xác nhận tác động, resolve lại toàn bộ hiệu ứng phụ thuộc. Nếu không đảm bảo nhất quán, reject với thông báo rõ.

Không cung cấp nút sửa chết/sống trực tiếp bỏ qua engine. Sau publish không âm thầm rollback; correction hậu công bố nằm ngoài scope, trừ cơ chế đã có với quyền và audit phù hợp.

## 7. Publish, pending actions & end of day

CTA **Xác nhận & công bố** chỉ khả dụng khi preview hợp lệ, không conflict, không thiếu quyết định bắt buộc và kết nối cho phép gửi mutation.

Server:
1. Xác thực host, room, mode, gameNo, phase và revision.
2. Kiểm tra operation ID/idempotency và preview reference.
3. Recompute bằng engine; không tin danh sách tử vong do client gửi.
4. Commit trạng thái, skill changes, log riêng, public snapshot trong cùng transaction/CAS.
5. Chỉ phát public invalidation nếu public projection thực sự thay đổi.

Quản trò bấm công bố khi thông báo kết quả bằng lời cho cả bàn. Điện thoại của người bị loại chỉ hiện **Đã tử vong**, không tự thông báo vai, nguyên nhân hay người bỏ phiếu. Người được miễn vẫn thấy trạng thái sống bình thường, không tự biết mình từng là mục tiêu. Danh sách tử vong chung chỉ hiển thị nếu đã được cấu hình/công bố theo SPEC-01.

Nếu còn pending action, lưu trạng thái riêng và cho host hoàn thành từng bước hợp lệ, với review/publish tương ứng. Không chuyển đêm hoặc công bố kết thúc sớm. Chỉ đánh giá winner cuối cùng khi engine cho phép; host xác nhận công bố kết thúc. Nếu chưa có winner và ngày đã hoàn tất, CTA **Bắt đầu đêm tiếp theo** mới khả dụng. Không tự chuyển theo timer.

## 8. UI/UX — Village Council

Tái sử dụng Game HUD, `DayControl` và God View của SPEC-01/02. Không thêm route/dashboard mới nếu component hiện có đáp ứng được.

### 8.1 Host

- Header: ngày N, mã phòng, kết nối, trạng thái lưu, số sống/chết đã công bố.
- Discussion: timer tùy chọn, thao tác bắt đầu/dừng, nút mở biểu quyết.
- Segmented control: **Chọn trực tiếp** / **Đếm phiếu**; Direct là mặc định đề xuất.
- Danh sách ghế: tên, số ghế, vai thật và eligibility theo quyền host; ghế không hợp lệ disabled kèm lý do.
- Tally panel: số phiếu, tổng, trạng thái chưa đủ dữ liệu/hòa/đã phân xử; không dùng màu làm dấu hiệu duy nhất.
- Review: nhãn rõ **Kết quả dự kiến — Chưa công bố**, hành động gốc, rule effects, pending actions, winner dự kiến.
- Footer: **Quay lại chỉnh sửa**, **Xác nhận & công bố**; CTA destructive phải khác nút +/− và navigation.
- Sau commit: trạng thái đã công bố, Chronicle, follow-up hoặc bắt đầu đêm.

### 8.2 Mortal View

Giữ giao diện ngày theo SPEC-02, thẻ úp mặc định, press-to-reveal. Không mở bảng đếm phiếu, không hiện role/target/override riêng, không tự bật notification cho người bị đề cử. Nếu host công bố một public announcement hợp lệ thì render đúng allowlist, không suy diễn nội dung từ log riêng.

### 8.3 Design requirements

Blood Moon ban ngày: nền tối ấm, Ancient Bronze / Old Bone cho UI, đỏ trầm cho hành động nguy hiểm. Manrope, icon/label dễ đọc, forged ornament tiết chế.

Responsive một cột trên mobile; tránh cuộn qua nhiều panel để chọn mục tiêu. Touch target 44px, focus visible, label rõ, không che thao tác bằng sticky footer, hỗ trợ bàn phím và reduced motion. VI/EN qua localization hiện hành. Không thay landing page hoặc thêm animation nặng.

## 9. Technical contracts (proposed)

Các tên dưới đây chỉ minh họa, Agent phải reuse model/action thực tế nếu tương đương.

```ts
type DayDecision =
  | { kind: "undecided" }
  | { kind: "noExecution" }
  | { kind: "execute"; targetSeat: number };

type BallotDraft = {
  gameNo: number;
  day: number;
  ballotRound: number;
  draftRevision: number;
  mode: "direct" | "tally";
  tallies?: Record<number, number>;
  abstentions?: number;
  countConfirmed?: boolean;
  decision: DayDecision;
};

// Preview is derived from authoritative committed state + draft.
// Never expose private draft or preview via player/public projection.
```

Tận dụng existing gameNo, gameRevision, draftRevision, publicRevision và publication contract SPEC-01. Không tạo revision domain song song nếu đã có cơ chế phù hợp. Giữ day draft riêng, không để `GameState.announce`, log, pending roles hoặc engine candidate state trở thành public payload.

### 9.1 API

Giữ `/api/room`, ưu tiên action domain server-side. Action đề xuất, không bắt buộc tên:

| Action | Quyền | Hành vi |
|---|---|---|
| `manualRecordVote` | Host | Validate & lưu draft Direct/Tally |
| `manualRevote` | Host | Mở ballot round mới hợp lệ |
| `manualPreviewDay` | Host | Pure preview + revision reference |
| `manualPublishDay` | Host | Recompute, kiểm tra revision, commit + publish |
| `manualResolveHunter` | Host | Tái sử dụng action của SPEC-01 cho pending action |
| `manualStartNight` | Host | Kiểm tra day hoàn tất, không pending, chưa kết thúc |
| `manualPublishFinish` | Host | Tái sử dụng publish winner nếu đã có |

Không thêm action trùng nếu SPEC-01 đã triển khai. Player/anonymous không được gọi action host; trả lỗi xác thực phù hợp (403 cho truy cập trái quyền), 409 cho revision/phase conflict theo contract hiện có. Validate payload size/type, seat eligibility, round, mode, rule constraints. Không để legacy `saveGame` bypass publish gate.

### 9.2 Storage, concurrency & realtime

Dùng Durable Objects/store/CAS hiện có. Draft/ballot history lưu bền vững riêng theo gameNo/day; preview có thể tính lại. Giữ TTL và tương thích room legacy theo SPEC-01, không migrate dữ liệu bí mật thành public.

- Hai tab host cùng sửa: reject stale revision; tải lại dữ liệu, yêu cầu kiểm tra trước khi publish.
- Hai lần publish cùng operation: trả kết quả đã commit hoặc xác nhận trạng thái authoritative; không double-kill, double-log, double-consume.
- Request timeout: hiện chưa xác nhận, refetch trước retry; không báo thành công lạc quan.
- Reload/reconnect: phục hồi draft/lượt vote và public snapshot đúng ván; preview stale phải tính lại.
- Reset/new game: xóa draft, pending actions và log cũ theo contract; giữ ghế theo behavior hiện có.
- WebSocket chỉ invalidation công khai; không broadcast vote draft, target, số phiếu chưa công bố, private revision hoặc nguyên nhân chết. Không tạo thêm socket/polling loop.
- Player/arena future dùng projection allowlist; không trả host fields qua HTTP, WS, HTML, cache, client props, error hoặc analytics. `no-store` theo contract hiện tại.

## 10. Day Chronicle

Mở rộng Chronicle đã có thay vì tạo hệ thống nhật ký độc lập.

Mỗi ngày ghi private decision, ballot rounds (nếu có), tie handling, kết quả engine, role effects, follow-up, override reason, thời điểm publish và winner. Official log chỉ được thêm khi commit hoặc chốt lượt vote theo thiết kế audit riêng; preview không tạo log chính thức. Dữ liệu dùng seat ID và hiển thị tên theo ngữ cảnh.

Người chơi không được đọc Chronicle nội bộ, kể cả sau khi chết. End-game recap và quyền tiết lộ vai sẽ được đặc tả riêng ở SPEC-06.

## 11. Acceptance tests

| ID | Scenario | Expected |
|---|---|---|
| DAY-01 | Direct target hợp lệ | Preview đúng engine, chỉ host thấy |
| DAY-02 | Không treo ai hợp lệ | Không chết giả; kết thúc bước vote đúng luật |
| DAY-03 | Tally bình thường, đủ dữ liệu | Kết quả đúng rule, host vẫn phải xác nhận |
| DAY-04 | Phiếu âm, thập phân, vượt ngân sách | Server reject; không đổi state |
| DAY-05 | Target chết/không tồn tại/không hợp lệ | Reject ở API, không chỉ UI |
| DAY-06 | Tất cả phiếu 0 / chưa nhập xong | Không tự treo hoặc coi là quyết định không treo |
| DAY-07 | Hòa phiếu | Không chọn ngẫu nhiên; cho phép phân xử hợp lệ |
| DAY-08 | Revote | Đúng tập ứng viên theo rule, không cộng phiếu cũ, không đổi ngày |
| DAY-09 | Weighted vote (nếu hỗ trợ) | Đúng eligibility/trọng số; không tính hai lần |
| DAY-10 | Nhân vật miễn hành quyết | Giữ trạng thái/kỹ năng đúng luật; không chết nhầm |
| DAY-11 | Cupid/hiệu ứng dây chuyền | Resolve đúng luật, không trùng death event |
| DAY-12 | Pending Hunter | Host xử lý; không chuyển đêm/winner sớm |
| DAY-13 | Điều kiện thắng đặc biệt | Winner và thứ tự ưu tiên khớp engine |
| DAY-14 | Preview nhiều lần/hủy | Committed state, skill, log và public revision không đổi |
| DAY-15 | Sửa draft sau preview | Không publish preview cũ |
| DAY-16 | Publish hợp lệ | Mortal View chỉ cập nhật kết quả đã công bố; không lộ nguyên nhân |
| DAY-17 | Target được miễn | Người chơi không nhận dấu hiệu mình từng bị đề cử |
| DAY-18 | Player/anonymous gọi host API | Reject; không trả secret |
| DAY-19 | HTTP/WS/DOM trước publish | Không có target, tally, draft, role map, pending effects, private invalidation |
| DAY-20 | Hai host tab / duplicate publish | Một commit hợp lệ, không ghi log/kill hai lần |
| DAY-21 | Mất mạng ngay khi publish | Refetch đúng state, retry an toàn |
| DAY-22 | Reload giữa các lượt vote | Khôi phục đúng draft; player không đổi trạng thái |
| DAY-23 | Timer hết giờ (nếu có) | Chỉ nhắc; không tự treo hoặc chuyển đêm |
| DAY-24 | Chuyển đêm/kết thúc khi còn pending | Reject; chỉ cho phép sau khi đủ điều kiện |
| DAY-25 | Reset/rematch và room legacy | Không mang draft/role/log ván trước sang |
| DAY-26 | Guided Mode regression | Vote, tie, nhiệm vụ, timers và permissions hiện hành vẫn đúng |
| DAY-27 | VI/EN, mobile, keyboard | Không mất chữ, tràn ngang, che CTA, hoặc thao tác nhầm |
| DAY-28 | Full Manual match | Night → Day → Vote → Publish → Night/Finish nhất quán |

Dùng fixtures đúng luật repo; không hardcode kỳ vọng của vai từ mô tả bên ngoài. P1 test chỉ đánh dấu pass nếu tính năng tương ứng đã triển khai và chạy thực tế.

## 12. Implementation sequence

1. **Audit & dependency gate:** đọc hai spec trước, xác định các handler, rule tests, public snapshot và behavior baseline. Dùng codegraph/index nếu đã có; không scan node_modules/.next/.git, không cài thêm tooling lớn.
2. **Engine & tests:** pure preview/recompute, Direct và Tally validation, tie/no execution, role effects/pending/winner; tái sử dụng logic hiện có.
3. **API & persistence:** host-only commands, CAS, idempotency, migration, private/public projection và realtime regression.
4. **Host UI:** DayControl + HUD, Direct/Tally, Review/Publish, follow-up và Chronicle.
5. **Player integration:** chỉ dùng published snapshot của SPEC-01/02; bảo toàn press-to-reveal, privacy, reconnect và Guided.
6. **P1 features:** revote, weighted tally và timer nếu contract/rules hỗ trợ; defer rõ ràng nếu không.
7. **Verification:** chạy `npm test`, `npm run build`, `npm run test:e2e` nếu scripts tồn tại và môi trường hỗ trợ; kiểm tra typecheck/lint thực tế theo package.json. Test đa browser context, hai tab host, mất mạng, cả VI/EN; screenshot host direct/tally/tie/review/published và player trước/sau publish ở 390×844, 768×1024, 1440×900.

Không đánh dấu pass nếu chưa chạy; ghi rõ dịch vụ/secret cần thiết còn thiếu. Không đổi Next.js/Cloudflare architecture, thêm dependency lớn hoặc rewrite engine để triển khai spec.

## 13. Definition of Done

- Một ván Manual hoàn chỉnh với vote trực tiếp ngoài đời, host điều khiển toàn bộ ngày/đêm.
- Host có thể chọn trực tiếp hoặc đếm phiếu, xem trước, chỉnh draft và công bố; tie, no execution, death triggers, winner đúng luật hiện hành.
- Không có dữ liệu bí mật hoặc tín hiệu riêng lọt sang người chơi trước/sau publish; không tự thông báo nguyên nhân tử vong hoặc lần được cứu/miễn.
- Không double-commit, stale overwrite, tự chuyển pha hoặc bỏ qua pending action.
- Guided, routing, localization, Blood Moon HUD và realtime fallback không regression.
- Báo cáo file thay đổi, thiết kế/state contract, rule mapping, test thực tế, screenshots, blocker và P1 deferrals; cập nhật README/How to Play nếu behavior đổi.

## 14. Out of scope & next step

WereWolf Arena (SPEC-04), Sound & Atmosphere (SPEC-05), End Game & Rematch nâng cao (SPEC-06), custom roles, AI narrator, automatic game master, account system, tournament, LAN offline và redesign toàn bộ giao diện.

SPEC-04 chỉ nên tích hợp vào public projection đã ổn định, không lấy God View rồi ẩn dữ liệu bằng CSS.

**Product principle:** Cả bàn quyết định ngoài đời. Quản trò ghi nhận, phân xử và công bố. WereWolf giữ luật, trạng thái và bí mật nhất quán — không chơi thay con người.
