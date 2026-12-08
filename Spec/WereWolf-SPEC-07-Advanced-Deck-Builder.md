# SPEC-07 — WereWolf Advanced Deck Builder

**Product:** WereWolf — Table & Phone  
**Target:** V2.8 (đề xuất)  
**Dependencies:** SPEC-01 God View, SPEC-02 Game HUD, SPEC-03 Voting & Execution, SPEC-06 End Game & Rematch.  
**Art Direction:** Nordic Dark Fantasy × Blood Moon  
**Scope:** Cấu hình bộ bài trước khi chia vai, gợi ý bộ bài và kiểm tra tính tương thích.

## 1. Product intent

Quản trò có thể chuẩn bị một bộ bài phù hợp với số người thực tế trong vài thao tác, hoặc tự xây dựng bộ bài theo kinh nghiệm. WereWolf hỗ trợ kiểm tra luật, giải thích những tương tác đáng chú ý và ghi nhớ cấu hình giữa các ván.

- Không bắt người chơi chọn vai hoặc biểu quyết bộ bài trên điện thoại.
- Không tự thay đổi lựa chọn của quản trò.
- Không thêm nhân vật, thay luật thắng hay thay thế Game Engine trong spec này.
- Không dùng LLM hoặc dịch vụ AI trả phí để đề xuất bộ bài.

**Success principle:** Bộ bài dễ chuẩn bị, hợp lệ theo luật, dễ hiểu với quản trò và không lộ phân vai trước khi chơi.

## 2. Baseline & dependency gate

Đọc `AGENTS.md`, SPEC-01/02/03/06 và source mới nhất. Baseline từ các spec trước: 3–20 người chơi, catalog 30 vai, Manual/Host-assisted và Guided là hai mode riêng. Các giới hạn này phải xác minh lại trên branch đang triển khai; không hardcode nếu đã có constants hoặc cấu hình khác.

| Khu vực | Điểm cần tìm trong source |
|---|---|
| Role catalog | `lib/roles.ts`, role IDs, phe, preset, giới hạn số bản sao, NIGHT_STEPS |
| Engine | `lib/game.ts`, khởi tạo ván, điều kiện thắng, tương tác giữa các vai |
| Guided | `lib/guided.ts`, danh sách vai hỗ trợ và validation hiện có |
| Host lobby | `app/host/[code]/page.tsx`, component chọn bộ bài, danh sách ghế và chia vai |
| API | `app/api/room/route.ts`, host auth, deal/reset, gameNo/revisions, server validation |
| Storage/realtime | `lib/store.ts`, `lib/client.ts`, CAS, Durable Objects và invalidation |
| Rematch | Lobby/reset contract theo SPEC-06 |
| UI | Manrope, Blood Moon, localization VI/EN, card assets hiện có |

Tên file/component là baseline tham khảo, không phải yêu cầu tạo mới. Lập inventory các preset, validation và rule interactions đang có. Tái sử dụng logic hiện hữu. Nếu dependency chưa hoàn thành, triển khai phần độc lập trước, báo rõ integration blocker; không bypass publish gate hoặc sửa state ván đang chơi.

Không mở Arena (SPEC-04); Audio (SPEC-05) không phải dependency.

## 3. Scope and priorities

| Priority | Feature | Deliverable |
|---|---|---|
| P0 | Deck Builder | Chọn preset, chỉnh số lượng từng vai, xem tổng lá |
| P0 | Roster-aware sizing | Số lá bằng số ghế đủ điều kiện nhận bài |
| P0 | Rule validation | Kiểm tra mode, role ID, số bản sao, dependency, điều kiện khởi tạo |
| P0 | Compatibility feedback | Phân biệt lỗi chặn, cảnh báo và thông tin |
| P0 | Safe deal | Chốt cấu hình và chia bài bằng cơ chế server hiện có |
| P0 | Rematch integration | Giữ deck config, kiểm tra lại roster, reset sạch ván |
| P1 | Smart recommendations | Gợi ý từ preset và heuristic minh bạch |
| P1 | Role interaction matrix | Giải thích tương tác và mức hỗ trợ engine |
| P1 | Local saved decks | Lưu bộ bài riêng trên thiết bị quản trò |
| P1 | UX refinement | Tìm kiếm, lọc phe, độ phức tạp, mobile/VI/EN |

P0 là điều kiện phát hành. P1 không được làm chậm hoặc làm giảm độ tin cậy của P0.

## 4. Host flow

```mermaid
flowchart TD
    A[Create room or rematch lobby] --> B[Select mode]
    B --> C[Read eligible roster]
    C --> D[Choose preset or edit deck]
    D --> E[Validate configuration]
    E -->|Blocking errors| D
    E -->|Warnings| F[Host reviews warnings]
    E -->|Valid| G[Review deck]
    F --> G
    G --> H{Roster or revision changed?}
    H -->|Yes| C
    H -->|No| I[Host confirms deal]
    I --> J[Server validates and deals atomically]
    J --> K[Existing game lifecycle]
```

Chỉ áp dụng chỉnh bộ bài trong lobby trước khi chia. Không cho sửa cấu hình ván đã bắt đầu. Nếu cần hủy ván, dùng luồng hiện có với xác nhận rõ, không tự coi đó là rematch đã hoàn thành.

## 5. Deck Builder UX

Tích hợp vào lobby hiện có, không tạo wizard nhiều bước bắt buộc.

### 5.1 Composition panel

- Hiển thị số người đủ điều kiện nhận vai, số lá đã chọn, số lá thiếu/thừa.
- Phân biệt quản trò không nhận bài với người có ghế chơi, theo mode và behavior thực tế; không lấy tổng số thiết bị kết nối làm số lá.
- Danh sách vai: artwork thumbnail hiện có, tên, phe ban đầu, mô tả ngắn, số lượng, nút +/-.
- Tìm kiếm tên VI/EN; lọc theo phe và khả năng tương thích với mode.
- Chi tiết luật: tái sử dụng role catalog; cho phép quản trò xem giới hạn, tương tác, khả năng engine hỗ trợ.
- Hiển thị tổng số lá theo phe ban đầu; không coi phe có thể đổi trong ván là phe cố định cuối ván.
- Không tự tạo số lượng vai, tự thêm Dân hoặc tự bỏ lá khi roster thay đổi. Có thể đề xuất thao tác điều chỉnh, chỉ áp dụng khi host xác nhận.
- Chỉ hiện CTA **Chia bài** khi cấu hình hợp lệ và host đã xem các cảnh báo cần xác nhận.

### 5.2 Presets

Dùng các bộ bài mẫu đang có trước khi thêm mới. Hiển thị số người tương ứng, mode, thành phần, các vai đặc biệt và độ phức tạp nếu có metadata đã xác minh.

Khi chọn preset khác, hiển thị rõ các thay đổi; không ghi đè bản đang chỉnh mà không có thao tác xác nhận nếu sẽ mất cấu hình. Preset không khớp roster chỉ được xem trước hoặc điều chỉnh theo đề xuất; không được chia bài khi tổng số lá sai.

### 5.3 Quick adjust

Khi người vào/rời phòng, cập nhật số lá cần thiết và đánh dấu review cũ hết hiệu lực. Quản trò có thể tự sửa, hoặc chọn một gợi ý như thêm/bớt vai phổ thông nếu hợp lệ theo catalog. Không tự kick người, đổi mode hay đổi role của ai.

### 5.4 Mobile & visual

Blood Moon, Manrope, khung vát góc tiết chế. Trên mobile ưu tiên danh sách vai có thao tác +/- nhanh, bộ đếm số lá và thanh hành động không che nội dung. Trên desktop có thể đặt catalog cạnh summary. Touch target 44px, keyboard, focus visible, reduced motion, VI/EN. Không redesign landing page.

## 6. Validation engine — tính hợp lệ và độ cân bằng là hai việc khác nhau

Tách hàm validation thuần chạy được trên server. Client có thể dùng cùng hàm để phản hồi tức thời, nhưng server là nguồn sự thật.

### 6.1 Blocking error

Chặn chia bài nếu:

- Role ID không tồn tại, count không phải số nguyên không âm, vượt giới hạn bản sao đã xác minh hoặc vượt giới hạn payload.
- Tổng số lá khác số ghế đủ điều kiện hoặc số người nằm ngoài giới hạn được hỗ trợ.
- Vai không được phép trong mode đã chọn (ví dụ vai ngoài tập Guided hỗ trợ).
- Vi phạm dependency/mutual exclusion thực sự được luật repo quy định.
- Engine không thể khởi tạo an toàn hoặc bộ bài tạo trạng thái kết thúc ngay trước khi bắt đầu theo luật được hỗ trợ.
- Host token, gameNo, lobby phase hoặc roster/deck revision không còn hợp lệ tại thời điểm deal.

Không tự đặt ra luật như “bắt buộc có Tiên tri”, “chỉ một Sói”, “không được có hai vai đặc biệt” nếu source không quy định. Nếu một vai Manual chỉ có hướng dẫn và cần host xử lý, không mặc định coi đó là lỗi; phân biệt khả năng hỗ trợ thủ công với tổ hợp thực sự không thể chạy.

### 6.2 Warning

Không chặn ván hợp lệ chỉ vì khác bộ bài mẫu. Cảnh báo có thể gồm:

- Tỷ lệ Sói/Dân hoặc sức mạnh kỹ năng lệch so với preset cùng quy mô, nếu có baseline phù hợp.
- Nhiều vai thay đổi phe, kỹ năng dây chuyền hoặc điều kiện thắng riêng.
- Nhiều bước gọi vai, đòi hỏi quản trò có kinh nghiệm.
- Một số kỹ năng cần xử lý thủ công.
- Tương tác phức tạp chưa có đủ bằng chứng về cân bằng.

Cảnh báo phải có lý do, vai liên quan và gợi ý có thể bỏ qua. Quản trò được xác nhận để tiếp tục nếu không có lỗi. Việc xác nhận cảnh báo gắn với phiên bản deck, mode và roster; thay đổi một trong các yếu tố này phải review lại.

Không hiển thị “cân bằng 95%”, tỷ lệ thắng hoặc điểm số chính xác giả tạo. Không coi tỷ lệ Sói 1/4 là quy tắc bắt buộc.

### 6.3 Information

Giải thích các đặc điểm không phải lỗi: số vai có hành động ban đêm, khả năng đổi phe, kỹ năng tiêu hao, số phe/điều kiện thắng theo catalog. Không dự đoán vai của từng người.

## 7. Smart Recommendation (P1)

Mục tiêu là gợi ý cấu hình, không phải engine tự quyết định.

Input: số ghế hợp lệ, mode, độ phức tạp mong muốn (Cơ bản / Tiêu chuẩn / Nâng cao), các vai host muốn giữ hoặc loại nếu có. Có thể cho phép chọn bộ bài hiện tại làm điểm xuất phát.

Output: tối đa 3 cấu hình hợp lệ, tổng số lá chính xác, breakdown phe ban đầu, giải thích ngắn và cảnh báo. Ưu tiên preset đã có và các biến thể được validate; không sinh thêm role ID.

Thuật toán tham khảo:

1. Lọc các preset và vai tương thích với mode và catalog version.
2. Chọn preset phù hợp nhất về số người; ưu tiên khớp chính xác.
3. Nếu cần điều chỉnh số lượng, thử các thay đổi nhỏ hợp lệ, tôn trọng role locks và giới hạn bản sao.
4. Chạy full validation cho từng candidate, bỏ candidate có error.
5. Xếp theo độ gần preset, độ phức tạp và số cảnh báo có căn cứ; dùng tie-break ổn định.
6. Trả kết quả cùng lý do. Nếu không có candidate hợp lệ, nói rõ lý do và cho host chỉnh thủ công.

Giới hạn không gian tìm kiếm và thời gian thực thi; không brute-force toàn bộ 30 vai. Không thêm simulation engine riêng, không tuyên bố đây là thuật toán cân bằng đã được kiểm chứng. Chỉ áp dụng gợi ý sau khi host chọn.

## 8. Role Interaction Matrix (P1)

Đây là công cụ giải thích cho quản trò trước ván, không phải một Game Engine mới.

Mỗi interaction được định nghĩa dựa trên source/catalog/test hiện có, có role IDs, rule reference, loại tương tác và mức hỗ trợ:

- `required`: điều kiện bắt buộc có thật trong luật.
- `excluded`: tổ hợp không được phép có thật trong luật.
- `interaction`: tương tác kỹ năng hợp lệ nhưng đáng chú ý.
- `manual`: cần quản trò ghi nhận hoặc xử lý trực tiếp.
- `unknown`: chưa xác minh, không khẳng định sai luật.

Ví dụ cần audit: Sói × Bảo vệ × Phù thủy; Bán Sói × tấn công/chuyển phe; Cupid × tử vong dây chuyền; Thợ săn × pending action. Đây là danh sách cần kiểm tra, không phải luật bổ sung.

Giao diện chỉ trình bày các interaction liên quan đến bộ bài đang chọn, ưu tiên nhóm cần chú ý; không ép host đọc bảng 30×30. Không thay thế logic resolveNight/hang/checkWinner bằng ma trận này. Nếu rule semantics thay đổi, đồng bộ test và metadata từ cùng nguồn.

## 9. Technical contract (proposed)

Tên type/action dưới đây là gợi ý; dùng model sẵn có nếu đáp ứng.

```ts
type DeckConfig = {
  mode: "manual" | "guided";
  counts: Record<string, number>; // stable role ID; validate allowlist
  presetId?: string;
  catalogVersion?: string;
};

type DeckIssue = {
  code: string;
  severity: "error" | "warning" | "info";
  roleIds?: string[];
  params?: Record<string, string | number>;
};

type DeckValidation = {
  expectedCards: number;
  actualCards: number;
  issues: DeckIssue[];
};
```

Validation input gồm roster/mode/config/rules authoritative. Không nhận phe, tên role, skill, eligibility hoặc winner do client khai báo như nguồn sự thật. Issue code ổn định, dịch message ở UI; không phụ thuộc vào ngôn ngữ để tính luật.

Giữ deck config tách khỏi dealt role map. Nếu hiện có cấu trúc mảng role ID hoặc deck preset, có thể canonicalize counts sang cấu trúc hiện hành, không tạo nguồn dữ liệu thứ hai.

### 9.1 API

Giữ `/api/room`, dùng action tương đương đã có.

| Action (gợi ý) | Quyền | Behavior |
|---|---|---|
| `updateDeck` | Host | Chỉnh cấu hình lobby; có thể lưu draft chưa đủ lá |
| `validateDeck` | Host | Validation thuần, không chia bài |
| `recommendDeck` | Host | Gợi ý thuần; có thể tính local nếu dùng chung rule module |
| Existing `deal` | Host | Revalidate authoritative state, atomically chia bài |
| Existing rematch/reset | Host | Giữ config hợp lệ, xóa state ván cũ theo SPEC-06 |

Không cần endpoint riêng nếu validation/recommendation dùng chung module và deal đã có kiểm tra server. Mọi mutation kiểm tra token, room, lobby, mode, gameNo và revision. Request thiếu quyền bị từ chối theo contract hiện hành; stale/conflict không ghi đè.

### 9.2 Atomic deal

- Đọc roster đủ điều kiện trong cùng transaction/CAS với kiểm tra cấu hình và deal.
- Xác nhận warning acknowledgement cho đúng version nếu có.
- Dùng server randomization hiện tại, không cho host chọn mapping ghế–vai trong feature này.
- Không gửi thứ tự bộ bài, seed shuffle hoặc toàn bộ role map xuống player.
- Commit config và phân vai một lần; duplicate request hoặc timeout retry không được chia lại một ván đã thành công.
- Nếu roster/config đổi sau review, reject và refetch; không dùng số người từ client để bù thiếu lá.
- Phát public invalidation sau commit theo cơ chế đã có; private draft không phát tín hiệu gameplay riêng.

### 9.3 Persistence and rematch

- Giữ config/preset đã chọn trong lobby và rematch theo SPEC-06. Khi roster/mode thay đổi, validate lại trước khi deal.
- Không giữ dealt map, draft ngày đêm, skill consumption, vote, pending effect, private/public snapshot hoặc recap trong dữ liệu khởi tạo ván mới.
- Nếu catalog thay đổi, role bị bỏ hoặc mode không còn tương thích, đánh dấu preset cần sửa; không tự map sang một role khác.
- Room legacy: sử dụng migration/normalize hiện hành; không thay đổi luật bộ bài của ván đang diễn ra.

### 9.4 Privacy

Deck composition không đồng nghĩa phân vai. Giữ chính sách hiển thị thành phần bộ bài công khai hiện có; nếu chưa có, mặc định chỉ host thấy bản đang chỉnh. Không tự mở quyền xem catalog counts cho player chỉ vì dùng UI chung.

Mortal View chỉ nhận vai riêng và trạng thái đã công bố trong ván. SPEC-06 chỉ mở toàn bộ vai và Story Chronicle sau host publish finish. Rematch phải ngăn cache/event từ ván trước xuất hiện trong ván mới. Không có host token, role assignment, log riêng trong saved deck hoặc analytics.

## 10. Saved Decks (P1)

Cho phép host lưu cấu hình cá nhân trên thiết bị, đặt tên, đổi tên, sao chép và xóa. Ưu tiên storage client hiện có nếu phù hợp; không thêm account/backend riêng.

Chỉ lưu role IDs/counts, mode, tên bộ bài và catalog/schema version; không lưu tên người, room code, token, assignment, vote, lịch sử hay dữ liệu cá nhân. Validate lại khi load và trước deal. Nếu local storage bị xóa, ứng dụng vẫn chơi bình thường.

Share/import bằng link hoặc mã cộng đồng, workshop, rating và custom roles thuộc SPEC-08; không triển khai trong SPEC-07. Có thể chuẩn bị schema version để tương thích tương lai, nhưng không mở API chia sẻ chưa cần thiết.

## 11. Acceptance tests

| ID | Scenario | Expected |
|---|---|---|
| DECK-01 | Preset đúng roster/mode | Thành phần đúng, không error |
| DECK-02 | Host không chiếm ghế chơi | Tổng lá chỉ tính người nhận bài |
| DECK-03 | Roster có ghế không đủ điều kiện | Sizing theo rule hiện có |
| DECK-04 | Thiếu hoặc thừa một lá | Chặn deal; hiện số chênh lệch |
| DECK-05 | Count âm, thập phân, NaN, overflow | Server reject |
| DECK-06 | Role ID lạ / payload quá lớn | Reject an toàn |
| DECK-07 | Vượt giới hạn bản sao | Error theo rule thật |
| DECK-08 | Role không hỗ trợ Guided | Chặn deal ở Guided |
| DECK-09 | Vai Manual cần host xử lý | Cảnh báo đúng; không chặn nếu hợp lệ |
| DECK-10 | Dependency/mutual exclusion thật | Chặn đúng catalog và engine |
| DECK-11 | Tổ hợp có chuyển phe | Thông tin/cảnh báo; không tự đổi phe |
| DECK-12 | Deck hợp lệ nhưng lệch preset | Warning, host có thể tiếp tục |
| DECK-13 | Bộ bài kết thúc ngay theo luật | Chặn hoặc xử lý đúng contract baseline đã xác minh |
| DECK-14 | Host chỉnh sau khi xác nhận warning | Acknowledgement hết hiệu lực |
| DECK-15 | Người vào/rời sau review | Stale deal bị từ chối; không tự sửa deck |
| DECK-16 | Hai host tab chỉnh cùng lúc | CAS chống ghi đè |
| DECK-17 | Double-click deal / retry timeout | Một lần chia, không đổi assignment |
| DECK-18 | Player/anonymous chỉnh hoặc chia bài | Reject; không đổi state |
| DECK-19 | Sửa bộ bài khi đang chơi | Reject |
| DECK-20 | Player inspect network trước/sau deal | Không lộ role map, shuffle seed, host draft |
| DECK-21 | Rematch cùng roster | Giữ config, role map và trạng thái mới |
| DECK-22 | Rematch thay đổi roster | Yêu cầu validate lại |
| DECK-23 | Legacy room đang chơi | Không bị thay luật hoặc reset ngoài ý muốn |
| DECK-24 | Recommendation hợp lệ (P1) | Candidate đúng số lá, mode, rule |
| DECK-25 | Role lock không thể thỏa (P1) | Không bịa candidate; giải thích rõ |
| DECK-26 | Load saved deck version cũ (P1) | Validate, báo role không còn tương thích |
| DECK-27 | Saved deck inspect (P1) | Không có token, assignment, log |
| DECK-28 | VI/EN, mobile, keyboard | Đọc rõ, thao tác được, không overflow |
| DECK-29 | Manual full match + SPEC-06 | Vòng đời, winner, reveal, recap và rematch đúng |
| DECK-30 | Guided regression | Giữ behavior, giới hạn, nhiệm vụ và vote hiện có |

Dùng fixtures theo rule catalog hiện hành; đánh dấu P1 chưa triển khai là deferred, không phải pass. Kiểm tra các combination có điều kiện thắng riêng bằng test engine đã có và bổ sung case còn thiếu; không giả định thắng chỉ từ số lượng phe.

## 12. Implementation sequence

1. Audit source và dependencies; dùng CodeGraph/Graphify nếu đã có index, không cài mới tooling lớn hay scan node_modules/.next/.git.
2. Tái sử dụng/chuẩn hóa validation và preset; unit tests trước khi đổi UI.
3. Siết deal server-side, CAS/idempotency, roster race và permission.
4. Tích hợp lobby Deck Builder, summary, errors/warnings, VI/EN, mobile.
5. Tích hợp rematch, regression privacy và gameplay.
6. P1: recommendation, interaction notes, saved decks; chỉ sau khi P0 pass.
7. Chạy test/build/typecheck/lint theo package.json, E2E nếu môi trường hỗ trợ. Dùng nhiều browser contexts, hai host tabs, thay đổi roster và mất mạng tại deal. Screenshot lobby tại 390×844, 768×1024, 1440×900 cho valid/error/warning và hai ngôn ngữ.

Không đổi Next.js, Cloudflare Durable Objects, WebSocket/fallback hoặc engine architecture chỉ cho feature này. Không đưa thêm database, tài khoản hay LLM.

## 13. Definition of Done

- Quản trò chọn preset hoặc chỉnh tay, biết chính xác cần bao nhiêu lá.
- Server từ chối cấu hình sai luật; warning không tước quyền lựa chọn của host.
- Chia bài an toàn, không race, không lộ role map hoặc ghi đè ván đang chơi.
- Rematch giữ bộ bài nhưng không giữ secret state của ván trước.
- Manual vẫn chơi trực tiếp, Guided không regression, SPEC-06 recap/reveal vẫn đúng.
- P0 tests thực sự chạy pass; báo rõ blocker, P1 chưa làm và môi trường test còn thiếu.
- Báo cáo file thay đổi, rule mapping, preset audit, screenshot, test output, migration/backward compatibility; cập nhật hướng dẫn chơi nếu behavior đổi.

## 14. Out of scope & next step

Custom Role Builder, Community Workshop, chia sẻ bộ bài qua link/mã, leaderboard, account, tournament, automatic game master, Arena và AI narrative generation đều nằm ngoài scope.

Sau SPEC-07, ưu tiên playtest nhiều nhóm thật và thu thập feedback về preset, thời gian chuẩn bị và các cảnh báo. Chỉ chuyển sang SPEC-08 Community Workshop nếu việc chia sẻ bộ bài thực sự có nhu cầu.

**Product principle:** Quản trò chọn bộ bài. WereWolf kiểm tra, giải thích và hỗ trợ chia bài đúng luật — không quyết định cách cả bàn chơi.
