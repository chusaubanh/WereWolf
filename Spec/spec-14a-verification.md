# SPEC-14A · Chronicle Foundation

**OPEN.** Tích hợp lifecycle và recap tương thích đã thực hiện trên nhánh phát triển `spec-14a-foundation`. Xem [kết quả tích hợp ngày 15/12](#tích-hợp-lifecycle--2026-12-15). Bản source SPEC-12 ngày 14/12/2026 có SHA-256 `13e6fff73a63da3a5a5e9c55ea3837e377aa4fd9796967629c4b8ccd9406b76c`.

## Phase 0 · Audit

Graphify index `30395b05` nối `route.ts`, `manual.ts`, `manual-console.ts`, `game.ts`, store/CAS, host và player. Index có trước các thay đổi working tree. Các cạnh liên quan được đối chiếu lại với source và SPEC-06/09/11/12.

| Điểm ghi/đọc | Ranh giới cần giữ |
|---|---|
| `deal` | CAS lưu game và story. Phase 2 phải đặt ID và thời điểm cùng CAS. Receipt hiện chỉ ràng revision và payload. |
| `manualConsole`, record, preview | Draft và phản hồi riêng. Không đưa lượt gọi giả, lượt sửa hoặc kết quả chưa commit vào stream. |
| `manualPublishNight` | Có facts lựa chọn và một số hiệu ứng. Chưa có đầy đủ chủ thể, kết quả thông tin và nguyên nhân. |
| `manualPublishDay`, `manualResolveHunter` | Facts theo commit. Hai phiếu trong một ngày có cùng phase, cần giữ thứ tự ghi và xác minh nguồn trước khi gắn chỉ số phiếu. |
| `manualStartNight` | Có chuyển trạng thái phase và role engine. Chưa ghi sự kiện Drunk tại đây. |
| `manualOverride` | Audit nội bộ khác với death/revive công khai. Vai và quan hệ cần bằng chứng riêng, bỏ lý do tự do. |
| `saveGame`, legacy | Có đường cập nhật ngoài Manual V2. Giữ coverage partial/unknown cho dữ liệu không đủ. |
| `manualPublishFinish`, GET | Winner theo engine, snapshot lưu dưới CAS. Preview hiện dùng chung kiểu với snapshot. GET legacy có thể dựng partial từ public finish đã xác minh. |
| `rematch`, `reset`, recovery/transfer | Rematch xóa snapshot hiện tại. Đổi quyền giữ dữ liệu ván, không tạo fact. Không thêm endpoint lịch sử. |

### Ca cần kiểm thêm khi tích hợp

- Room cũ đang chơi qua lần nâng cấp có thể có một phần story nhưng chưa có `startedAt` hoặc ID. Giữ recap cũ và trạng thái không đủ điều kiện Chronicle V1. Đọc GET nhiều lần không được tạo ID mới hoặc đổi roster.
- Cần fixture reset và tái dùng mã phòng, response `deal`/publish bị mất, hai request cùng CAS và tiến trình dùng bản cũ trong lúc nâng cấp. `gameNo` và revision riêng của một phòng không đủ làm archive key.
- Sau rematch, thiết bị có thể còn response cũ đang bay. Quyền đọc dựa trên token, room và ván hiện hành tại server. Game ID là định danh dữ liệu. WebSocket chỉ invalidation. Không lưu dữ liệu nhận được từ preview vào cache tương lai.
- Tách số chết cuối ván khỏi số sự kiện chết và số ghế từng chết. Hồi sinh rồi chết lại có hai sự kiện. Hai câu chuyện giống nhau không chứng minh cùng nguyên nhân.
- Validator có trần 10.000 facts để giới hạn dữ liệu đầu vào. Trần này chưa phải quota lưu trữ. Đo byte 7/15/20 và kích thước room thực tế trước khi quyết định giới hạn lưu. Không cắt silently.
- Kiểm thứ tự phase qua các ca override, hai lượt biểu quyết và Hunter. Với legacy hoặc log không đủ căn cứ, không chuẩn hóa bằng cách dựng lại diễn biến.

### Ledger 53 vai

`tests/chronicle.test.ts` khóa danh sách ID. Bằng chứng hiện có đối chiếu với `lib/manual.ts`, `lib/manual-console.ts`, `lib/game.ts` và fixture nguồn trong [ma trận vai SPEC-09](role-ability-matrix.md). Các giới hạn trong bảng là phạm vi chưa có fixture Chronicle V1 tương ứng.

| RoleId | Bằng chứng hiện có và phân loại khoảng trống |
|---|---|
| `villager` | Phiếu tổng hợp. Hành vi cá nhân không quan sát được. |
| `seer` | Target trong story. Verdict lịch sử ở console draft, cần instrument tại commit. |
| `guard` | Target và hiệu ứng guarded đã có. Không suy ra sống sót. |
| `witch` | Choice cứu/độc, saved và chết đã có. Trạng thái bình do engine quản lý. |
| `hunter` | Response và death facts đã có. Actor của chuỗi cần audit. |
| `cupid` | Lovers và chết dây chuyền đã có. Chuyển phe giữa ván cần instrument. |
| `elder` | Outcome `elder` đã có. Suy giảm quyền về sau cần audit. |
| `idiot` | Miễn xử và phase vote có fact. Việc nói/bỏ phiếu ngoài bàn chưa quan sát. |
| `prince` | Miễn xử có fact. |
| `cursed` | Outcome converted có fact. Lịch sử phe đầy đủ cần instrument. |
| `lycan` | Faction roster có, verdict tại thời điểm xem cần instrument. |
| `mason` | Lượt nhận mặt có thể riêng tư. Tương tác thực chưa quan sát. |
| `littlegirl` | Nhìn lén thực tế chưa quan sát. |
| `medium` | Target có, bao gồm ghế chết. Verdict cần instrument. |
| `fox` | Target có. Kết quả nhóm và mất năng lực cần instrument. |
| `beartamer` | Growl boolean có fact. Không suy ra lập luận người chơi. |
| `apprentice` | Holder có trong console. Thời điểm kế thừa cần instrument. |
| `scapegoat` | Cause thay thế có fact. Hạn chế cử tri cần audit. |
| `mayor` | Tally tổng hợp. Trọng số và danh tính cử tri cần nguồn rõ ràng. |
| `wolf` | Target bầy 1/2 ghế. Không có phiếu riêng từng Sói. |
| `wolfchief` | Target chung của bầy. Người chọn thực tế không suy ra. |
| `alphawolf` | Curse choice và converted outcome. Không đồng nhất hai việc. |
| `wolfcub` | Chết có fact. Việc được hoặc bỏ lượt cắn thứ hai cần nguồn commit. |
| `wolfseer` | Target có. Verdict cần instrument. |
| `minion` | Lượt nhận mặt trong console. Hành vi thực không quan sát. |
| `sorcerer` | Target có. Verdict cần instrument. |
| `whitewolf` | Choice, death cause và winner hiện có. Nguồn ngăn hiệu ứng cần audit. |
| `tanner` | Engine xác nhận thắng và cause xử. Không suy diễn từ chết bất kỳ. |
| `serialkiller` | Choice và cause có. Việc ngăn hiệu ứng cần nguồn rõ ràng. |
| `piper` | Choice có. Chênh lệch giữa target và charm thực cần instrument. |
| `auraseer` | Engine/console biết verdict. Story chưa có verdict lịch sử. |
| `mysticseer` | Engine/console biết vai lúc xem. Không dùng vai cuối thay thế. |
| `beholder` | Nhận biết trong phần thi hành vai. Người chơi thực biết gì chưa quan sát. |
| `pi` | Kiểm tra một lần ở engine. Verdict nhóm cần instrument. |
| `diseased` | Có death cause. Lượt hạn chế kế tiếp cần fact riêng. |
| `oldman` | Chết định kỳ có cause. Không suy ra đồng hồ thực. |
| `oldhag` | Target có nếu record. Việc ra khỏi bàn chưa quan sát. |
| `spellcaster` | Target có nếu record. Việc nói ngoài bàn chưa quan sát. |
| `toughguy` | Chết vì vết cắn phát tác có cause. Thời điểm lập lịch cần instrument. |
| `troublemaker` | Hai vote facts theo thứ tự commit. Chỉ số phiếu cần audit. |
| `pacifist` | Nghĩa vụ bỏ phiếu thực tế không quan sát. |
| `ultimateidiot` | Nghĩa vụ bỏ phiếu thực tế không quan sát. |
| `ghost` | Death cause và ghostClue có fact. Không suy đoán thông điệp ngoài app. |
| `insomniac` | Console có feedback. Việc người chơi thực nhìn thấy chưa quan sát. |
| `priest` | Target nếu được ghi. Chặn chết do blessing cần output có kiểu. |
| `martyr` | Death cause hy sinh có. Quan hệ nhân quả với án xử cần audit. |
| `lonewolf` | Target bầy và winner từ engine. Không suy ra quyết định của riêng vai. |
| `dreamwolf` | Engine cập nhật thức tỉnh. Cần fact từ commit trước khi dùng trong lịch sử. |
| `vampire` | Có target và death cause trễ. Lịch hẹn in-app cần instrument nếu dùng. |
| `cultleader` | Target và winner có. Transition phe cần instrument. |
| `hoodlum` | Cặp target và co-winner từ recap. Không tạo điểm số. |
| `doppelganger` | Target và vai cuối có. Timing kế thừa cần instrument. |
| `drunk` | Vai cuối có. Chuyển vai trong `manualStartNight` cần instrument. |

## Phase 1 · Hợp đồng thuần

`lib/chronicle.ts` tái sử dụng `FinishedGameSnapshot` và `StoryFact`. Validator chấp nhận V1 có publication rõ ràng, UUID, phạm vi ghế và sequence hợp lệ. Preview, legacy và schema chưa hỗ trợ tiếp tục dùng recap cũ. Đây là kiểm tra cấu trúc dữ liệu. Quyền truy cập và nguồn publication vẫn phải do route đảm bảo. Selector trả số lượng quan sát được kèm cờ coverage và trả `null` khi không có thời lượng đáng tin.

Khi vào Phase 2 cần xác minh compatibility đọc trước/ghi sau với mixed writers, đo serialized payload và bổ sung ma trận A01–A24. Phase 1 chưa thay dữ liệu production hoặc đường đi của recap.

## Bằng chứng chạy thực tế

- Baseline `npm test` PASS trên working tree đã đối chiếu với ZIP. Kết quả full E2E ngày 14/12 của chính ZIP được ghi trong [SPEC-12](spec-12-verification.md).
- `npm test` với suite Chronicle PASS. Fixture dùng recap thực từ `buildRecap` và kiểm legacy, preview, schema lạ, tham chiếu ghế, trường private, hai biến thể Double Face, revive rồi chết lại, hai vote, timing thiếu/đảo chiều và đúng 53 ID. Đây là bằng chứng từng phần của A08, A09, A14, A17, A19, A20, A21. Các ca tích hợp còn lại NOT RUN cho Chronicle V1.
- `npm run build`, TypeScript, full E2E production build local (15/15) và hồi quy `cloudflare-v2.mjs` local PASS. E2E dùng quota dành cho fixture. Test WS dùng origin của URL test đã cấu hình. Quota thấp và transfer expiry PASS trên các tiến trình dev cô lập. Xem [điều tra E2E và cấu hình lần chạy](spec-12-verification.md#kiểm-tra-kỹ-thuật-sau-design-freeze).
- Ước lượng bằng `Buffer.byteLength(JSON.stringify(snapshot))` trên fixture tổng hợp 60 vòng, 302 facts. Recap cũ → V1 là 39.442 → 50.275 byte (7 ghế), 43.996 → 54.829 byte (15 ghế) và 46.881 → 57.714 byte (20 ghế). Mức tăng 10.833 byte chủ yếu từ UUID lặp trong event ID. Phase 2 cần cân nhắc lưu sequence riêng rồi tạo ID ổn định lúc đóng băng. Số đo này chưa bao gồm room CAS, network compression hoặc latency.
- Kết quả trên là của Phase 1 trước khi nối lifecycle. Số liệu mới nằm ở phần dưới.

## Tích hợp lifecycle · 2026-12-15

### Integration Gate

- Nhánh đích của lượt phát triển là `spec-14a-foundation`, base Commit `30395b0` cùng toàn bộ working tree SPEC-12. Xác nhận tích hợp ở working tree local và không cập nhật `main` hoặc remote. Khi vào lượt, 245/253 mục ZIP khớp từng byte. Tám mục khác là cập nhật kỹ thuật đã ghi ở lượt trước, gồm `package.json`, CSS reduced motion, ba file test và ba báo cáo. Room API, Role Engine, Manual V2, Console và recap khớp ZIP trước tích hợp. `npm test` baseline PASS. SPEC-12 giữ OPEN 15/18. UX13–15 thuộc SPEC-13.

### Lifecycle, dữ liệu và tương thích

- `route.ts` tạo UUID và giờ bắt đầu server trong bản ghi `deal` của chính CAS. Retry thắng cùng receipt trả ID và timestamp đã lưu. Finish dùng winner hiện có và lưu recap đã đóng băng cùng public revision và receipt. CAS thất bại không giữ UUID, facts hoặc snapshot của lần thử đó. Rematch/reset xóa tham chiếu ván hiện hành. Recovery/transfer giữ nguyên dữ liệu ván.
- Host preview có `publication: "preview"`. GET chỉ xuất bản V1 khi ván công khai đã finished, không còn Hunter đang chờ và snapshot khớp gameNo, public revision và identity. Người không có ghế không thấy recap. Phòng thiếu identity đọc `legacy`. Nếu snapshot lưu sai thành preview, GET dùng legacy fallback từ public winner đã xác minh. Không backfill ID trên GET.
- Nguồn fact là story đã commit, với `specialOutcome` cho blessing và vết cắn trễ, `identityChange` từ diff qua biên resolve/start/override, `investigation` từ kết quả console đã xác nhận, và `voteIndex` từ trạng thái lượt phiếu. Bốn kiểm tra được lưu có kiểu là Seer, kiểm tra Tiên tri, Fox và Medium. Kết quả được ghi lúc quyết định, không tính lại từ vai cuối. Verdict của các vai thông tin khác, thay đổi trung gian trong một batch và những điều diễn ra ngoài bàn vẫn có coverage partial.
- Các outcome mới có fact kind riêng để bản UI cũ không gặp enum mới trong bảng `nightOutcome`. Recap hiện tại bỏ qua kind chưa hiểu và giữ nguyên Cards/Story. Nếu dữ liệu không qua validator hoặc vượt trần, chỉ phục vụ legacy recap partial. Không mất events vì trần validator. Worker giới hạn raw room `1.000.000` byte. Chưa có chính sách lưu thêm hoặc tự cắt dữ liệu.
- Data contract và fixture đã loại dữ liệu nhạy cảm dùng cho SPEC-14B–14E. [Data contract](spec-14a-data-contract.md) · [Fixture JSON](fixtures/chronicle-v1.json).

### Acceptance trên nhánh tích hợp

| ID | Trạng thái | Bằng chứng hoặc giới hạn |
|---|---|---|
| A01 | PARTIAL | Hai phòng cùng gameNo và ván sau rematch dùng UUID khác. Chưa ép tái cấp đúng cùng mã phòng sau TTL. |
| A02 | PASS | Deal song song trả cùng ID/time, một replay. Deck browser gây mất response thật. |
| A03 | PASS | Recovery/transfer trước finish, token cũ bị thu hồi, ID và giờ khởi tạo còn nguyên sau publish. |
| A04 | PASS | Preview có discriminator. Pending Hunter và winner chưa xác nhận chặn publish. |
| A05 | PASS | Guest, token rỗng và người chơi trước finish không nhận snapshot. Kiểm projection, WS và DOM trong Worker suite. |
| A06 | PASS | Hai finish cùng operation và retry trả cùng snapshot. Player GET `no-store`. Browser giả mất response sau commit và so snapshot với GET. |
| A07 | PASS | Rematch dọn ván cũ, ván mới dùng UUID mới. Reset và lệnh sai gameNo được kiểm trong E2E. |
| A08 | PASS | Fixture stored legacy, preview lưu nhầm và schema lạ qua Worker. Fallback không tạo danh tính mới hoặc project facts lạ. |
| A09 | PASS | Unit kiểm thời gian thiếu, NaN và đảo chiều. |
| A10 | PASS | Chỉnh mục tiêu, preview nhiều lần, stale commit và lượt gọi giả. Chỉ verdict chốt được ghi. |
| A11 | PASS | Hai override khác operation cạnh tranh cùng revision, một thành công. Dòng death–revive–death không có bản sao. |
| A12 | PASS | Engine fixture guard/save/convert và poison giữ nguyên. Lựa chọn và hiệu ứng có fact riêng. |
| A13 | PARTIAL | Lycan có verdict “là Sói” và faction cuối Dân. Chưa có fact lịch sử cho mọi vai thông tin. |
| A14 | PASS | Hunter precedence, Cupid và chết–hồi sinh–chết lại có trong API fixtures. |
| A15 | PARTIAL | Diff role/faction qua nhiều commit, override có ranh giới rõ. Chưa có fixture tích hợp đầy đủ mỗi nhánh Drunk/Doppelgänger. |
| A16 | PARTIAL | Fixture blessing chặn chết và bite deferred. API Troublemaker ghi hai vote cùng ngày với `voteIndex` 1/2. Vampire và Martyr dùng cause có sẵn. Chưa có fixture V1 riêng cho hai chuỗi đó. |
| A17 | PASS | Unit và E2E giữ phiếu thiếu, zero, null, tally tổng hợp và miễn xử. |
| A18 | PASS | Fixture winner từ engine cho Sói, Dân, solo, hòa, Cupid, ma cà rồng và Hoodlum co-win giữ nguyên label và ghế khi freeze V1. Tanner + Hunter được kiểm qua API. |
| A19 | PASS | Ledger 53 ID và assertion đối chiếu Role registry. |
| A20 | PASS | Hai Double Face rulesets có API/browser và validator fixture kiểm thứ tự hai lá. |
| A21 | PASS | Reject phiên bản lạ, ghế sai, fact không biết, ID/sequence sai và payload quá trần qua unit. |
| A22 | PASS browser | VI/EN, 390/768/1440, tên dài hợp lệ, fact lạ bị bỏ qua và recap báo thiếu dữ liệu. |
| A23 | PASS local | Đo 30 vòng qua API trên cả ZIP baseline và bản tích hợp, Worker local và năm lượt player GET sau publish ở mỗi cỡ bàn. Xem số đo bên dưới. |
| A24 | PASS | Worker legacy/WS, security/recovery và reliability regression. Không thay policy bảo mật. |

### Đo ván dài trên Worker local

`tests/chronicle-load.mjs --baseline` và `tests/chronicle-load.mjs` chạy 30 đêm và 30 lượt biểu quyết cho mỗi cỡ bàn, 63 facts mỗi snapshot. Baseline được build từ source đối chiếu từng byte với ZIP. Hai bản dùng cùng máy và Worker local, với quota dành cho dữ liệu test. Median dựa trên năm GET sau finish. Các lượt có thể chịu tải từ E2E đang chạy và không đại diện cho SLA production.

| Ghế | Player payload trước finish, byte cũ → mới | Snapshot, byte cũ → mới | Room lưu trong Worker, byte cũ → mới | GET sau finish, median ms cũ → mới |
|---|---:|---:|---:|---:|
| 7 | 640 → 644 | 7.422 → 10.320 | 32.912 → 36.338 | 62 → 48 |
| 15 | 787 → 781 | 8.755 → 11.652 | 35.004 → 38.438 | 126 → 66 |
| 20 | 877 → 875 | 9.590 → 12.487 | 36.326 → 39.723 | 67 → 61 |

Player trước finish không có ID hay recap. Các chênh lệch nhỏ ở payload trước finish thuộc fixture động, gồm vị trí ghế, dữ liệu và ticket. Room lớn nhất trong phép đo là 39.723 byte trên trần Worker 1.000.000 byte. Nếu storage từ chối room quá lớn, mutation phải thất bại theo CAS hiện có và không trả recap thành công. Chưa đo sát trần hoặc game nhiều hiệu ứng riêng trên production thật.

### Chạy lại và giới hạn

- `npm test`, TypeScript và production build PASS. API integration PASS cả dev và production build local. API fixture bổ sung xác minh preview cũ bị từ chối sau khi Tiên tri đổi mục tiêu và hai phiếu cùng ngày có thứ tự riêng.
- Full `npm run test:e2e` trên production build local với Worker và quota fixture PASS 15/15, exit 0. Reliability polling sync 836 ms. Sau khi thêm guard cho schema lạ trong GET, chạy lại build và các suite Worker migration/lifecycle tập trung vào đường đọc vừa đổi.
- `WEREWOLF_TEST_LEGACY_STORAGE=1 node tests/cloudflare-v2.mjs` PASS trên Worker local. Các thao tác tạo shape cũ chỉ chạm phòng tổng hợp trong Worker local. Rà log server không thấy lý do override mẫu, identity, host token hoặc recovery code trong payload log. Browser xác minh player storage không lưu Chronicle sau khi đọc recap. Payload WebSocket tiếp tục chỉ thông báo thay đổi tối thiểu.
- Tại revision `c7c927e`, bốn tiêu chí còn PARTIAL là A01, A13, A15 và A16. Kết quả revision tiếp theo ở bên dưới.

## Kiểm chứng tiếp từ `c7c927e` · 2026-12-15

Baseline vẫn là nhánh `spec-14a-foundation` có SPEC-12 ngày 14/12. SPEC-12 giữ OPEN 15/18, UX13–15 thuộc SPEC-13. Phần thuần và audit Phase 0/1 giữ nguyên. Các bảng trên ghi kết quả của revision trước.

| ID | Trạng thái revision này | Bằng chứng |
|---|---|---|
| A01 | PASS local | `tests/chronicle-ttl.mjs` dùng Next production build và Worker cô lập với TTL 5 giây. Trước khi hết hạn có recap cũ, sau hết hạn cả hai API đọc trả 404. Tiếp theo bộ cấp mã dùng lại chính `AAAA` với `gameNo=1`, UUID và winner khác. Host cũ bị từ chối với 403. Các token cũ không nhận recap mới. |
| A08, A21 | PASS local | Worker fixture đi qua GET và replay receipt thực tế. Legacy đúng namespace giữ nguyên facts. Preview, schema lạ, V1 có trường thừa ở root/roster/event, ghế sai, roster null, nhãn thắng lệch và legacy có trường ngoài contract đều rơi về recap partial. Player và host nhận cùng fallback, raw state không bị ghi đè. |
| A13 | PASS với bằng chứng quan sát được | `investigation` tiếp tục ghi verdict Seer/Apprentice và Lycan, Wolf Seer/Sorcerer, Fox, Medium. `knowledgeVerdict` ghi Beholder, Insomniac, Mystic Seer, Aura Seer và P.I. Verdict lấy cùng kết quả engine dùng cho console và chỉ commit sau khi được xác nhận. Việc chia sẻ ngoài bàn, fake wake, thao tác còn cần review và bản nháp cũ thiếu verdict có kiểu vẫn là unknown. |
| A15 | PASS local | API ghi Doppelgänger kế thừa Seer khi Seer chết, Cursed đổi sang Sói và Drunk mở vai Sói ở đêm 3. Lượt API khác rút Dân thường nên không ghi transition. Fixture xác định thứ tự ba đêm với vai dự trữ Guard. Thay đổi trung gian trong một lần resolve chưa quan sát được. |
| A16 | PASS local | API xác minh lựa chọn Vampire → lịch hẹn đêm → thực thi sau phiếu thứ hai. Martyr thế chỗ ghế bị xử và death fact trỏ đến đúng người chết. Unit kiểm lịch bị giữ khi Hunter còn chờ, mục tiêu đã chết cho `noDeath` khi tiêu thụ lịch, và xử lý hai lượt biểu quyết. |

### Nguồn thông tin và giới hạn

| Nguồn | Dữ liệu có thể ghi |
|---|---|
| Seer, Apprentice, Lycan | Verdict đối với mục tiêu theo engine lúc ghi. Lycan có thể hiện là Sói trong verdict dù phe là Dân. Holder chỉ xuất hiện khi xác định duy nhất. |
| Wolf Seer, Sorcerer, Fox, Medium | Lần lượt kiểm tra Tiên tri, nhóm có Sói, hoặc linh hồn Sói. Mục tiêu Medium có thể đã chết. |
| Beholder, Mystic Seer, Aura Seer, P.I., Insomniac | Ghế Tiên tri hoặc null, vai hiệu dụng, có vai đặc biệt, nhóm có Sói, hoặc kết quả dựa trên lượt kề đã ghi. Insomniac cần kiểm lại nếu có sửa lượt liên quan. |
| Bear Tamer, Ghost, Witch | Growl của engine, chữ cái đã nhập, và các lựa chọn/kết quả cắn–cứu có fact riêng. Thấy hay truyền tin ở bàn vẫn là unknown. |
| Mason, Minion, Little Girl, nhận mặt bầy Sói và Cặp đôi | Lượt nhận mặt hoặc ghép đôi có thể hiện trong ứng dụng. Không ghi ai thực sự nhìn thấy, nghe được hay nhận ra vai nào. |

### Data integrity và tương thích

- Kiểm tra toàn bộ tree ở điểm trả snapshot sau khi đã qua điều kiện quyền xem, trạng thái finished, public revision và nhãn winner. Đối chiếu cả `gameId` và thời điểm bắt đầu từ identity nội bộ. Lượt polling trước finish không duyệt events. Lượt polling sau finish đọc và kiểm snapshot đã lưu, không chạy lại luật hoặc dựng lại Chronicle V1. Tái dựng tối thiểu chỉ dùng cho fallback legacy.
- Xử lý payload tuyến tính, giới hạn 10.000 facts ở validator và 1.000.000 byte ở Worker. Benchmark thuần Node 24 với 100 lần kiểm sau warm-up dùng 20 ghế. Với 63/1.000/10.000 facts, median lần lượt là 0,053/0,497/5,755 ms, p95 là 0,323/1,629/9,266 ms. Mẫu 10.000 facts dài 1.352.189 byte vượt trần lưu của Worker, chỉ đo CPU validator. Không thêm cache vì mỗi read có thể gặp raw revision mới từ CAS hoặc thay đổi quyền xem.
- Audit mixed writers theo source: CAS so exact raw state, vì vậy writer cũ không thể ghi kết quả dựa trên raw revision đã bị writer mới thay thế. Writer cũ reload thành công vẫn có thể commit thiếu fact mới, hoặc downgrade recap V1 về legacy nếu validator chưa hiểu kind mới. GET tại `c7c927e` chỉ kiểm discriminator và identity, nên rollback về bản đó mất kiểm tra cấu trúc ở biên đọc. Giữ bản vá projection trên mọi instance phục vụ API. Không backfill các fact vắng mặt.
- GET không migrate và không tạo identity. Cửa sổ Redis fallback của SPEC-11 có thể trả dữ liệu Redis cũ nếu Worker miss và cửa sổ legacy vẫn mở. Test TTL chỉ dùng Durable Object cô lập. Chưa chạy hai revision thật chung backend hoặc kiểm rollback sang Redis thật. Vé WebSocket cũ còn hạn gắn với mã phòng và chỉ nhận invalidation; GET kiểm tra token trên room instance hiện hành.

### Kết quả chạy trên revision này

- `npm test`, `npx tsc --noEmit` và `npm run build` PASS với Node 24.18 và Next.js 16.4.5. `node --experimental-strip-types tests/chronicle-lifecycle.mjs` và `node --experimental-strip-types tests/chronicle-ttl.mjs` PASS với Next production local.
- `WEREWOLF_TEST_LEGACY_STORAGE=1 node tests/cloudflare-v2.mjs` PASS với Worker local. Ca transfer hết hạn đặt đồng hồ hết hạn trong bản ghi tổng hợp qua CAS, rồi xác minh host GET ẩn transfer, claim trả từ chối chung HTTP 403 và host cũ giữ quyền. Production TTL không được rút ngắn. `npm run test:limits` PASS với quota thấp trên Worker local riêng, kiểm 429, `Retry-After`, `no-store`, giả header IP và lobby 20 thiết bị.
- Lượt full E2E đầu dừng trong recovery với HTTP 503 thay vì 403. Log limiter Worker local ghi timeout cho `recovery`, `recoveryRoom` và `recoveryIp`. Lượt chạy lại trên build cuối dùng Worker local mới và `WEREWOLF_LIMITER_TIMEOUT_MS=5000` cho môi trường kiểm thử. `npm run test:e2e` PASS 15/15, exit 0. Browser fault injection đo polling sync 817 ms. Card Inspection và hai biến thể Double Face đều qua.

### Đo ván dài trên revision này

`tests/chronicle-load.mjs 7 15 20` PASS qua Next production và Worker local. Mỗi bàn chạy 30 đêm, 30 phiếu và công bố 63 facts. Median dựa trên năm lượt GET của người chơi sau công bố. Baseline đối chiếu thuộc bảng lịch sử ở trên. Các lượt chạy đồng máy với browser E2E.

| Ghế | Player payload trước finish, byte | V1 snapshot, byte | Room lưu, byte | Median GET sau finish, ms |
|---|---:|---:|---:|---:|
| 7 | 644 | 10.320 | 36.389 | 64 |
| 15 | 787 | 11.653 | 38.447 | 45 |
| 20 | 877 | 12.488 | 39.732 | 57 |

### Source và handoff

- ZIP trước dùng `git archive`. SPEC-10A, `.gitattributes` và `HANDOFF-ma-soi.md` đều tồn tại ở máy làm việc nhưng chưa được Git theo dõi. SPEC-10A và `.gitattributes` được đưa vào source. Root handoff ngày 11/12 là ghi chú làm việc cũ, giữ ở máy gốc. Handoff dùng khi review là [Spec/spec-14a-handoff.md](spec-14a-handoff.md).
- Worker chuẩn nằm ở `cloudflare/werewolf-ws`. Hai checkout lồng nhau không có trong commit hoặc ZIP source. Script đóng gói source/evidence không đổi. Ảnh kiểm thử cũ và dữ liệu local giữ nguyên.
- 11 snapshot tổng hợp có trong [fixture handoff](fixtures/chronicle-v1-handoff.json) và [data contract](spec-14a-data-contract.md). Kiểm thử unit so từng fixture xuất với dữ liệu sinh từ source. SPEC-14A giữ OPEN với giới hạn xác minh mixed writers/rollback thực tế và dữ liệu ngoài bàn đã ghi rõ. Kết quả kiểm thử thuộc production build chạy local.
