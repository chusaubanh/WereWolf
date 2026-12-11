# WereWolf — SPEC-11: Reliability, Security & Game Recovery

**Trạng thái:** Proposed / implementation contract — chưa triển khai.  
**Baseline:** `WereWolf-769a36d(1).zip`; đối chiếu HEAD hiện tại trước khi sửa.  
**Ngôn ngữ:** Spec VI; UI VI/EN.  
**Phạm vi:** API authorization, realtime hardening, host recovery/transfer, reconnect, atomicity, privacy, failure tests.

> Người chơi tương tác ngoài đời. Quản trò điều hành. Máy chủ là nguồn sự thật của ván chơi; mất thiết bị không được làm mất dữ liệu đã xác nhận.

## 1. Mục tiêu và giới hạn

- Không để người ngoài đọc vai, bản nháp, token hoặc điều hành phòng.
- Host có thể đổi thiết bị hoặc khôi phục quyền mà không cần tài khoản, không chia lại bài.
- Khi mạng lỗi, không báo đã lưu nếu chưa xác nhận; không thực hiện cùng hành động hai lần.
- Giữ nguyên Manual V2, Classic, Expanded, Double Face, HUD, deck builder, recap, rematch và luật hiện tại.
- Không thêm Guided Mode, matchmaking, tài khoản, workshop, quảng cáo, history nhiều ván, đồng bộ offline nhiều host, hoặc rewrite engine/UI. Không đóng SPEC-09/10 thay cho các nghiệm thu còn thiếu.
- Không tuyên bố hỗ trợ khôi phục dữ liệu đã hết hạn, mất toàn bộ backend hoặc chưa từng commit. Phòng hiện có TTL 24h tính từ lần ghi gần nhất; không biến GET/ping thành cách kéo dài TTL vô hạn.

## 2. Audit baseline bắt buộc

| File | Điểm cần giữ hoặc sửa |
|---|---|
| `AGENTS.md` | Đọc hướng dẫn Next.js đúng phiên bản cài đặt trước khi sửa. |
| `app/api/room/route.ts` | GET phân quyền host/player; POST create sinh hostToken, mutate kiểm token; CAS loop, gameNo/revisions, receipt. Host GET hiện dùng spread `...room`: chuyển projection sang allowlist trước khi bổ sung secret mới. |
| `lib/store.ts` | Memory dev, Upstash Redis Lua CAS, Cloudflare DO managed CAS; fallback Redis giới hạn bởi `WEREWOLF_V2_LEGACY_UNTIL`. Không phá migration managed. |
| `cloudflare/werewolf-ws/worker.js` | Legacy `stateFor` công khai hostId/player ID, message nhận danh tính từ client. Managed `/state` yêu cầu service bearer; `/ws` hiện chỉ gửi ready/changed, không có credential per room. |
| `lib/client.ts` | Host localStorage/sessionStorage; deviceToken; API x-token; usePoll có reconnect backoff, ping, visibility, 15s polling khi live. Bổ sung timeout, coalescing, heartbeat watchdog và trạng thái UX thay vì viết lại. |
| `app/play/page.tsx` | Create lưu hostToken rồi điều hướng. Tích hợp recovery setup và màn khôi phục. |
| `app/host/[code]/page.tsx` | Load authoritative state, draft, revisions; một số retry dùng opId. Khi token bị thu hồi cần xóa private UI và vô hiệu hóa pending action. |
| `app/p/[code]/page.tsx` | Device token giữ ghế/vai; reload/reconnect không được nhận vai khác. |
| `tests/cloudflare-v2.mjs` | Đã có kiểm raw state 401 và socket ready/changed, private console không broadcast. Mở rộng, không loại bỏ các assertions. |
| `.github/workflows/checks.yml` | npm test/build/e2e; bổ sung test security/failure và job managed Worker local/staging. |

Đọc SPEC-02/03/06/07/08/09/10 và verification. Chạy baseline `npm ci`, `npm test`, `npm run build`, `npm run test:e2e` với dev server theo workflow. Dùng CodeGraph/Graphify nếu index sẵn có; không tự đổi dependency chỉ để tạo index. Ghi rõ lỗi baseline và test chưa chạy được.

## 3. Phase A — Chặn legacy và khóa ranh giới bảo mật (P0)

### A1. Worker managed-only

- Kiểm tra client/deployment thực tế còn dùng legacy không. Nếu không còn, reject mọi request `/api/rooms/...` thiếu `managed=1` ở outer Worker **trước** `get/idFromName` và tại DO `fetch`; chọn 410 cho đường legacy. Không expose state, không auto-create legacy room.
- Đóng socket legacy đang tồn tại khi nhận message; lập quy trình drain/terminate khi deploy, kiểm tra socket hibernation. Sau xác nhận không còn phụ thuộc, xóa handler legacy có thể truy cập; giữ class binding/migration/storage của managed. Không xóa database của phòng hiện hữu. Nếu phát hiện client legacy còn hoạt động, báo blocker và lập cutover; không mở lại endpoint insecure.
- Chỉ chấp nhận mã phòng hợp lệ bốn ký tự, path/method chính xác; `/state` GET/PUT bearer server-only, `/ws` GET upgrade. Origin allowlist production và dev/test rõ ràng; Origin/CORS không thay thế authorization. Giới hạn request/frame size, socket/room, connection rate. Health endpoint không được tuyên bố an toàn vượt quá test thực tế.
- Managed WS: thiết kế ticket ngắn hạn (đề xuất TTL 2–5 phút cho handshake, audience room instance, nonce/signature) cấp bởi API sau khi xác thực đối tượng có quyền theo chính sách. Nếu lobby đang cho người chưa ngồi ghế nhận updates, ưu tiên polling trước khi nhận ghế hoặc ticket lobby giới hạn; không phá join flow. Ticket không chứa token host/player, không có raw secret service; redact URL/query ở log, dùng subprotocol nếu phù hợp. Ticket hết hạn phải xin lại khi reconnect; không buộc socket hợp lệ ngắt cứ mỗi vài phút. Socket chỉ là invalidation channel, tuyệt đối không mutate game. Giữ `ready`, `changed`; heartbeat `ping`/`pong` không chứa dữ liệu. Không gửi signal khi private draft thay đổi. Nếu rollout ticket cần tương thích, deploy theo giai đoạn có deadline, không downgrade sang legacy.
- Không coi private endpoint an toàn chỉ vì URL khó đoán. Kiểm thử missing/wrong bearer, malformed path, unauthenticated upgrade và room mismatch.

### A2. API projection và authorization

- Tách `toHostResponse`, `toPlayerResponse` (tên gợi ý) theo allowlist, không spread toàn bộ Room; host cũng không được thấy recovery verifier/transfer verifier/seat tokens. Giữ trường public contract cũ đang dùng. Bảo toàn các ngoại lệ gameplay đã có (Cupid, Double Face public role, ghost clue, recap chỉ sau publish hợp lệ).
- Guest chỉ nhận dữ liệu cần cho join/public HUD; không nhận vai, bản nháp hoặc recap đầy đủ. Player chỉ nhận vai của mình và thông tin ngoại lệ được luật cho phép; host mới có private state. Token sai không được cấp quyền cao hơn. Không trả secret trong response lỗi, URL, QR join, analytics, console log.
- Bảo vệ JSON body (đề xuất 32 KiB cho command thông thường, route `saveGame` legacy có giới hạn riêng sau đo baseline), Content-Type, kiểu/độ dài token, action allowlist. Không dùng giới hạn mới làm hỏng payload hợp lệ. `Cache-Control: no-store` cho mọi response chứa state. Review CORS, XSS và log redaction; không tự thay toàn bộ mô hình token trong SPEC này.

### A3. Rate limiting phân tán

- Cần distributed limiter ở backend/edge dùng atomic counter + expiry; không dùng process Map trong production. Memory adapter chỉ dành cho dev/test. Không tin `X-Forwarded-For` tùy ý; dựa vào trusted proxy contract, hash identifiers, không log IP/token thô. Rate-limit trước DB lookup với nhóm create/lookup, sau auth với nhóm mutation; limit cả request lỗi để chống enumeration.
- Ngưỡng khởi điểm để tune qua test, không phải số liệu đã đo: create 10/10 phút/IP; lookup chưa xác thực 120/phút/IP; seat 12/phút/token và 120/phút/room; recovery 5/15 phút/room+IP, thêm quota rộng hơn theo room và IP chống phân tán nhưng có cooldown, không khóa host vĩnh viễn; host mutation 120/phút/host với burst đủ cho console. Socket đề xuất 40 kết nối đồng thời/room, kiểm thử 20 người + host và tab reconnect. Giới hạn authenticated GET riêng theo token và room; không áp chung quota thấp theo IP cho cả quán Wi-Fi. Với 21 thiết bị poll 2.5s, có khoảng 504 GET/phút khi mất WS; phải dự phòng burst và tab phụ. Không tính heartbeat là mutation.
- `429` + `Retry-After`, UI VI/EN, backoff có jitter; không báo sai “phòng không tồn tại” khi bị limit. Khi limiter lỗi, recovery/create/transfer fail closed 503; hoạt động ván đã auth áp chính sách có giới hạn được giải thích, không âm thầm bypass mọi giới hạn. Không lưu counter trong Room làm tăng gameRevision hoặc TTL. Rate limiter không cần service mới trả phí nếu nền tảng hiện có đáp ứng; báo rõ nếu cần thay đổi hạ tầng/chi phí.

**Gate A:** managed backend vẫn hoạt động với client mới, legacy không truy cập được, test privacy và NAT 20+ người pass. Hoàn thành P0 trước B/C.

## 4. Phase B — Host recovery & transfer (P1)

### B1. Model và credential

- Thêm `roomInstanceId` ngẫu nhiên, `hostEpoch` mặc định 0, recovery verifier/version và optional pending transfer verifier + expiry. Backfill an toàn phòng cũ khi host hợp lệ thực hiện action có CAS; không tạo instance ID khác nhau mỗi GET. Ràng buộc credential với instance để tránh nhầm khi mã phòng tái sử dụng.
- Recovery secret đề xuất 12 ký tự Base32 CSPRNG (~60 bit), nhóm 4-4-4, không có ký tự dễ nhầm; kiểm strict format, normalize dấu gạch/case. Dùng HMAC-SHA256 với secret server ổn định chuyên biệt, domain separation theo instance/purpose, timing-safe comparison. Không dùng fallback random mỗi process cho verifier; cấu hình key/version, fail closed nếu thiếu key, có tài liệu xoay key. Không lưu plaintext recovery/transfer. Host token mới CSPRNG >=128 bit, khác recovery secret; giữ contract x-token. Không tái sử dụng player token làm host.
- Thiết lập recovery cho phòng mới khi create; phòng cũ chỉ host hợp lệ mới được enable/generate, không backfill bằng mã phòng/tên người chơi. Nếu cả host token và recovery secret mất, thông báo không thể khôi phục; tuyệt đối không cấp quyền cho người vào phòng đầu tiên.
- Tất cả rotate/claim dùng CAS trên snapshot; kiểm credential, instance, epoch và expiry lại ở mỗi lần retry. Không thay `gameNo`, gameRevision, draftRevision, publicRevision, roles, deck, story, finished, receipts hoặc seatCount vì rotate credential; thêm auth epoch riêng. Từ thời điểm commit, mọi thao tác bằng host token cũ bị từ chối, kể cả request đã load trước commit rồi CAS conflict. Giữ đúng hành vi TTL.

### B2. UX luồng khôi phục

1. Tạo phòng → hiển thị mã khôi phục một lần cho host, có Copy, cảnh báo lưu riêng; cho phép bỏ qua sau khi giải thích rủi ro. Không đưa mã vào QR mời chơi. Host có thể tạo lại (rotate) mã từ Room Settings, không hiển thị lại plaintext cũ.
2. Thiết bị khác → “Khôi phục quyền quản trò” ở trang `/play` hoặc màn host unauthorized → nhập mã phòng và mã khôi phục, xác nhận chuyển quyền. Không yêu cầu login.
3. Server validate + rotate host credential và recovery verifier trong cùng commit. UI mới lưu token trước khi điều hướng, load state từ server, mở đúng phase/draft đang dở. Hiển thị recovery code mới để lưu. Thiết bị cũ mất quyền, private UI phải ẩn khi nhận 403/role mismatch hoặc khi đến lần sync tiếp theo; không hứa xóa ký ức/screenshot đã thấy.
4. Nếu mất response sau commit, không để host bị lockout. Thiết kế proposal: client tạo trước nextHostToken và nextRecoverySecret bằng CSPRNG, lưu pending claim riêng theo room+opId trước POST, server chỉ lưu verifier secret và host token mới theo contract, không echo credential ra lỗi; retry/probe bằng nextHostToken để xác nhận commit. Không lưu plaintext recovery lâu dài ngoài pending ngắn hạn hoặc do host chủ động lưu. Dọn pending khi xác định xong; nếu storage bị chặn, cảnh báo và yêu cầu lưu mã mới trước khi claim hoặc cung cấp phương án an toàn tương đương. Không lưu pending secret vào URL/log. Kiểm thử cả create/rotate bị mất response; server không tạo phòng trùng bởi retry create cùng request nếu đã có idempotency key, hoặc UX phải báo kết quả chưa xác định rõ ràng.

### B3. Chuyển quyền chủ động

- Host chọn “Chuyển quyền quản trò” → tạo mã dùng một lần CSPRNG (12 Base32 đề xuất), TTL 5 phút, chỉ một mã đang hoạt động; tạo mã mới vô hiệu hóa mã cũ; có Hủy. Transfer chỉ thành công khi thiết bị nhận nhập mã, xác nhận, server CAS. Tách purpose recovery/transfer, mã không dùng chéo.
- Không chuyển tự động khi host offline; không cho player tự nhận bằng ghế hoặc tên. Đề xuất chỉ nhận trên thiết bị không có ghế đang chơi trong phòng: server kiểm cả danh tính thiết bị nếu đã auth; nếu thiết bị có vai, yêu cầu dùng thiết bị/browser profile khác. Đây là guardrail UX, không thể chứng minh hai thiết bị thuộc hai người; không hứa ngăn gian lận vật lý. Không tự kick hoặc reveal vai của người nhận.
- Rotate cả recovery secret khi chuyển để host cũ không thể lấy lại bằng mã cũ. Pending transfer/recovery đồng thời: chỉ một winner; mã bị tiêu thụ atomic. Token cũ không còn truy cập draft/recap host-only. Không broadcast nội dung transfer/recovery qua public WS; polling host hoặc kênh riêng chỉ cho invalidation.

### B4. API contract đề xuất (được điều chỉnh theo HEAD, ghi lại lý do)

| Action | Điều kiện | Kết quả |
|---|---|---|
| `rotateRecovery` | host + epoch/opId | verifier mới; không thay gameplay |
| `createHostTransfer` | host + epoch/opId | tạo transfer verifier/expiry |
| `cancelHostTransfer` | host + epoch/opId | revoke transfer |
| `recoverHost` | recovery credential + next credential + opId | rotate host/recovery, invalidate transfer |
| `claimHostTransfer` | transfer credential + next credential + opId | như recoverHost |

Các action claim trước nhánh host-only nhưng bắt buộc credential riêng + limiter; 401/403 generic cho sai mã, 409 cho stale/đã dùng, 429 cooldown. Receipt không chứa plaintext secret. Host GET chỉ trả `recoveryConfigured`, `hostEpoch`, transfer status/expiry cần thiết. Không tự động ghi đè credential bằng retry cũ sau lần rotate tiếp theo.

**Gate B:** khôi phục giữa night draft, day review, hunter pending, finish review và lobby; state gameplay trước/sau deepEqual (ngoại trừ metadata auth/TTL). Hai claim đồng thời: đúng một thành công. Old token bị thu hồi; replay/expired/room mismatch không chuyển được. Test response lost trước và sau commit.

## 5. Phase C — Reconnect và consistency

### C1. Connection/saving UX

- Trạng thái rõ ràng VI/EN: Đã đồng bộ / Đang lưu / Mất kết nối / Đang kết nối lại / Chưa xác định đã lưu / Cần đồng bộ lại / Mất quyền quản trò. Tách connection status khỏi save status. Không dùng màu đơn độc; icon + text, aria-live phù hợp, giữ layout console/HUD, không toast liên tục.
- Mất WS nhưng HTTP hoạt động: fallback polling, gameplay vẫn chạy khi server xác nhận. Mất HTTP: host xem snapshot đã đồng bộ (đánh dấu cũ), khóa publish/deal/rematch và mutation chưa xác nhận. Không thực hiện offline rồi âm thầm replay các hành động nhạy cảm. Player giữ lá bài đã tải trong cùng session khi offline, che private UI nếu server xác nhận mất quyền/ghế; không persist thêm role plaintext vào localStorage.
- `usePoll`: gom `ready/changed/visibility/online` và polling vào một scheduler single-flight + trailing refresh; abort request cũ khi đổi code/token/unmount; generation guard không apply response cũ. Reconnect exponential backoff + jitter, heartbeat timeout (ví dụ ping 30s, 2 lần không pong thì reconnect; tune qua test), immediate resync khi online/focus. Không dựa duy nhất vào navigator.onLine. Tuân thủ Retry-After; không tạo reconnect storm.
- Khi publish đã gửi nhưng timeout, giữ opId và payload chính xác; GET snapshot/receipt để xác minh; chỉ retry cùng opId nếu contract cho phép. Không tạo opId mới cho retry tự động. Server xác nhận mới hiện “Đã lưu”. Draft sửa tiếp phải dựa revision mới; không merge silent.
- Host fatal unauthorized/404: hủy pending request, ngừng poll không cần thiết, clear private state/backup phù hợp, có luồng recovery. Không tự chuyển user vào phòng mới trùng code.

### C2. CAS, receipts và nhiều tab

- Giữ CAS ở Memory/Redis/DO, không thay bằng read-then-write. Audit `gameNo`, `gameRevision`, draft/deck/roster/public revision từng action; yêu cầu precondition cho mutation nhạy cảm, kể cả client cũ nếu cần migration. `saveGame` legacy chỉ chạy đúng mode cũ; không ghi tùy ý vào Manual V2. Không đưa `hostEpoch` vào game revision.
- Audit opId receipt đang có (`manualReceipts`, `dayReceipts`, `lastOp`, deal/rematch). Cùng opId + same canonical digest → không thực thi lần hai; khác payload → 409. Scope theo room instance + gameNo + actor/action. Receipt bounded, không lưu secret, không tăng snapshot vô hạn; khi receipt hết hạn, stale revisions vẫn ngăn replay. Không trả stale private snapshot cho token đã revoke. Không thay đổi action đã publish, không rollback thông tin đã công bố.
- Hai tab có cùng host token: server vẫn phân xử qua revisions/CAS, không last-write-wins. Có thể cảnh báo tab phụ bằng BroadcastChannel (UX, không phải security boundary). Khi 409, load mới, hiển thị xung đột và cho host xác nhận thao tác lại. Không vô hiệu hóa tab chỉ bằng client flag rồi coi là an toàn.
- Khi người chơi refresh cùng device token, giữ ghế/vai. Nếu mất token hoàn toàn giữa ván, không cho nhập tên/ghế để chiếm lại. Hướng dẫn gặp quản trò và tiếp tục ngoài đời; player credential recovery riêng nếu cần sẽ là SPEC sau, không mở API đổi ghế mid-game trong SPEC-11. Người rời bàn xử lý bằng công cụ luật/override sẵn có, không tự đổi faction.

**Gate C:** test mất mạng 30–60s, WS-only outage, server 500/503, 429, response out-of-order, sleep/wake, hai tab, retry publish, refresh player. Khi backend hoạt động trở lại không cần restart phòng và không có duplicate game event.

## 6. Unknown–Unknown và test matrix

Mỗi test có fixture/steps, expected, actual, backend, PASS/FAIL/BLOCKED, bằng chứng không chứa credential thật.

| ID | Kịch bản | Kết quả bắt buộc |
|---|---|---|
| SEC-01 | Guest/seat A gọi API host, yêu cầu vai B, xem finish trước publish | Không secret, không mutate |
| SEC-02 | Legacy state/WS, managed bearer sai, ticket sai room/hết hạn, Origin sai | Reject, không tạo state legacy |
| SEC-03 | Inspect mọi GET/POST projection và WS frames, log/URL | Không recovery/transfer verifier, token người khác, private draft leak |
| SEC-04 | Spam create/lookup/seat/recover; fake forwarded header | Quota đúng, 429/Retry-After, không bypass dễ dàng |
| SEC-05 | 20 player + host cùng IP, mất WS, reconnect burst | Các client hợp lệ vẫn đồng bộ, không shared-IP lockout |
| REC-01 | Host mất localStorage, claim từ browser mới | Giữ phase, role, draft, story; old token invalid |
| REC-02 | Sai/expired/replay recovery/transfer, room code reuse | Không cấp quyền |
| REC-03 | Hai claim hoặc cancel/claim race; old host mutation đang in-flight | Một winner, không lost update |
| REC-04 | Commit xong nhưng response bị drop; retry cùng request | Xác định đúng trạng thái, không lockout |
| REC-05 | Transfer khi hunter pending, finish review, rematch/lobby; Double Face | Không đổi vai, luật, recap hoặc gameNo ngoài action gameplay |
| REC-06 | Storage bị chặn / tab mới / host cũ không còn mạng | Hướng dẫn an toàn, không báo thành công giả; thu hồi khi reconnect |
| NET-01 | WS ngắt nhưng GET/POST còn; WS ready giả/stale | Polling tiếp tục; client không coi tín hiệu là state |
| NET-02 | HTTP offline, 500, 503, 429; tab sleep/wake | Backoff, status đúng, reconnect không mất dữ liệu commit |
| NET-03 | GET cũ đến sau GET mới hoặc token rotate | Không stale overwrite/private UI reappearance |
| CON-01 | Hai tab publish cùng revision, retry same opId, same opId different digest | Tối đa một commit, conflict rõ ràng |
| CON-02 | Seat race/deal race/rematch race, retry sau receipt eviction | Không double seat, double deal hoặc duplicate game |
| TTL-01 | Snapshot hết TTL, Redis fallback window, room code reuse | Không phục hồi nhầm phòng, không resurrect state cũ |
| UI-01 | 360x640, 390x844, desktop, VI/EN; keyboard/touch | Recovery dễ hiểu, không che thao tác chính, không lộ mã ở player view |

Chạy regression Classic/Expanded/Double Face, 3/7–9/20 người theo bộ bài hợp lệ; không tuyên bố đã test toàn bộ 53 luật nếu chỉ chạy smoke. Kiểm API trên Memory, Redis test instance và managed DO local/staging; test độc lập từng backend. Không dùng room thật hay secret production trong CI. Nếu Redis/DO chưa có môi trường, ghi BLOCKED thay vì PASS.

## 7. Phase D — nghiệm thu, rollout và vận hành

- Thêm `tests/security-recovery.test.ts` (pure helper), `tests/recovery-api.mjs`, `tests/reliability-browser.mjs` hoặc module tương đương; mở rộng `tests/cloudflare-v2.mjs`; đưa test mới vào CI đúng job. Test bằng browser context tách biệt host/player, fault injection có kiểm soát; không gửi tải spam lên production.
- Thêm structured telemetry tối thiểu: action/error code, latency, CAS conflict count, rate-limit count, WS reconnect count, recovery success/failure count; không lưu role/name/token/recovery code/raw snapshot/request URL chứa ticket. Log an toàn, giới hạn retention theo hạ tầng, không thêm tracking marketing.
- Mục tiêu nghiệm thu lab: 20 người + host, sau phục hồi backend HTTP và tab foreground thì 95% client đồng bộ trong <=5s ở fallback 2.5s (đo thực tế, không SLA); p95 mutation <=1s trên môi trường test được mô tả hoặc ghi số đo và lý do không đạt. Không duplicate publication và zero unauthorized private field trong test matrix. Không coi đạt latency khi chưa đo.
- Rollout staging: chặn legacy/kiểm migration; bổ sung server contract tương thích client cũ trong thời gian chuyển tiếp; deploy client/ticket theo kế hoạch; disable fallback insecure sau khi verified. Không reset phòng đang chơi. Giữ schema đọc phòng cũ, kiểm rollback schema/credential đã rotate; rollback không được khôi phục endpoint insecure hoặc token cũ. Nếu không rollback an toàn, dừng rollout và fix forward.
- Tạo `Spec/spec-11-verification.md` với baseline, HEAD, files changed, contract, test results, screenshot mobile/desktop redacted, known limits, deployment checklist, config env và rollback. Cập nhật README VI/EN cho host recovery, TTL, mất mạng; không commit secret, không commit hàng loạt screenshot; dùng CI artifacts.

## 8. Definition of Done

- [ ] P0 legacy routes và socket cũ bị vô hiệu hóa theo rollout xác minh.
- [ ] Auth projection, ticket/limiter, privacy test pass; không làm chậm đáng kể luồng 20 người cùng Wi-Fi.
- [ ] Recovery/transfer không cần account, credential rotate atomic, mất response xử lý an toàn.
- [ ] Reconnect + multi-tab conflict + idempotency hoạt động đúng, không false saved.
- [ ] Regression unit/build/browser/API và backend-specific test pass hoặc blocker được ghi (blocker quan trọng => OPEN).
- [ ] UI VI/EN, mobile-first, không thêm bước bắt buộc vào từng lượt gọi vai.
- [ ] Có evidence và tài liệu deploy; không thay luật hoặc tính năng ngoài scope.

## 9. Chỉ dẫn thực thi cho AI Agent / nhân sự

1. Đọc AGENTS.md và baseline, dựng audit checklist, chạy test hiện hữu. Xác nhận route/contract thực tế, không giả định file nào đã sửa.
2. Thực hiện Phase A trước, commit nhỏ theo mục A1/A2/A3. Test trước khi sang B.
3. Thiết kế recovery contract và threat model (mất response, token rotation, code reuse, NAT); implement B, viết test cùng lúc.
4. Implement C, chạy fault injection, verify gameplay regression, sau đó hoàn thiện D. Không sửa UI landing/deck artwork ngoài phạm vi.
5. Sau mỗi phase, báo: đã làm gì, file thay đổi, test command/result, lỗi còn mở, quyết định khác spec và lý do. Nếu cần dependency/hạ tầng mới, mô tả tradeoff trước khi chọn. Không deploy production hoặc xoay secret thật khi chưa có quyền riêng.
6. Không tự đánh dấu COMPLETE nếu gate còn FAIL/BLOCKED hoặc chưa nghiệm thu. Không dùng screenshot mockup làm bằng chứng tính năng đã hoạt động.
