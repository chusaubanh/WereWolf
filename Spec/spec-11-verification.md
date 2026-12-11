# SPEC-11 verification log

## Trạng thái: OPEN

SPEC-11 chưa đóng. Mọi test chạy được ở máy local đều PASS (bộ nhớ và Worker local), nhưng:

- P0 (chặn route legacy, khóa `/ws`): ĐÃ deploy và xác minh trên production 11/12/2026 (mục 0).
- Redis: không có instance test, BLOCKED.
- Production: đã deploy và chạy smoke test (mục 0); chưa thử mất mạng 20 s và tải 20 người trên production. Số đo bên dưới là của `wrangler dev` local trên ổ D: chậm (Next đã cảnh báo "Slow filesystem detected"), không phải số đo production.
- Chưa đạt mục tiêu p95 mutation <= 1 s và 95% client đồng bộ <= 5 s trên Worker local (xem phần Đo đạc).
- CI: GitHub Actions đã chạy xanh cả ba job (run 48748392205).

## 0. Triển khai production (11/12/2026, chủ đã cho phép)

- Worker `werewolf-ws` đã deploy (version `8324b52c-3c9c-4747-9391-f049093968e6`). Smoke test trên production:
  - `GET /api/health` trả `{"ok":true,"service":"werewolf-ws","managedRooms":true}`.
  - `GET /api/rooms/ABCD/state` (legacy) trả 410; WS legacy trả 410.
  - `?managed=1` không bearer trả 401; WS managed không ticket trả 401.
  - Next cũ (`main` 63e9bc3) vẫn đọc Worker mới: `GET /api/room?code=ZZZZ` trả 404 đúng thông điệp, không 500.
- `WEREWOLF_RECOVERY_KEY` do chủ tự đặt trên Vercel (Production, Secret); không ai khác thấy giá trị.
- Nhánh `spec-11` đã push; GitHub Actions run 48748392205 xanh cả `verify`, `limits`, `managed` (log có đủ dòng PASS của cloudflare-v2, security-api, recovery-api, reliability-api, rate-limit-api).
- `main` fast-forward lên `d1f16c9`; Vercel production Ready.
- Smoke test site thật (một phòng thử, tự hết hạn 24 h): tạo phòng có mã khôi phục 12 ký tự, token host 43 ký tự; host nhận ticket WS; `recovery.configured: true`; `recoverHost` 200; token cũ mất quyền, token mới có quyền; dùng lại mã cũ 403.
- Log Vercel: dòng `room_api` chỉ có `evt, method, action, status, ms, cas`; tạo phòng 476 ms, đọc phòng 251 ms.
- Chưa làm trên production: thử tắt mạng 20 s với host + người chơi, tải 20 người.

## 1. Baseline

- Commit baseline trước SPEC-11: `63e9bc3` (`chore: add graphify ignore rules`).
- Baseline: `npx tsc --noEmit` OK; `npm test` 5 suite PASS; `npm run test:e2e` 8/8 PASS trên backend bộ nhớ, sau khi khởi động lại dev server (server đang chạy bị crash trước đó; đây là lỗi môi trường, không phải lỗi test).
- HEAD Phase C: `5a8005a`. Phase D thêm một commit `spec-11(D)` lên trên.
- Nhánh: `spec-11`. Không push, không deploy, không đụng `main`.

## 2. Audit: điều spec nêu so với thực tế tại 63e9bc3, và các phát hiện thêm

| # | Phát hiện | Đúng ở baseline? | Xử lý |
|---|---|---|---|
| 1 | Worker legacy: GET `/api/rooms/<code>/state` không có `managed=1` tự tạo phòng (`ensureRoom`) và trả `stateFor` kèm hostId; WS `join` đầu tiên thành host, tin `playerId` do client gửi. Production truy cập công khai được. | Đúng | A1: Worker chỉ còn managed, route legacy trả 410 |
| 2 | `/ws` managed không xác thực: ai cũng nghe được tín hiệu đổi của mọi mã phòng | Đúng | A1: ticket HMAC trong `Sec-WebSocket-Protocol`, kiểm Origin, tối đa 40 socket/phòng |
| 3 | Host GET dùng spread `...room`: field mới của Room tự lọt ra client | Đúng | A2: allowlist `hostRoomView` |
| 4 | So sánh `token === hostToken` không chặn token rỗng, không timing-safe | Đúng | A2: `isHost` (non-empty, `timingSafeEqual`) |
| 5 | `reviewSecret` sinh ngẫu nhiên theo process: tham chiếu duyệt deck/override hỏng giữa các instance serverless nếu chưa cấu hình | Đúng | A2: production bắt buộc `WEREWOLF_V2_SECRET` (fail closed), dev dùng hằng số |
| 6 | POST tới phòng không tồn tại trả 404, host action của người không phải host trả 403: liệt kê được mã phòng đang sống | Đúng | A3: hai trường hợp dùng chung bucket `lookupMiss` |
| 7 | Chưa có giới hạn tốc độ nào; không gian mã phòng 31^4 ~ 923k | Đúng | A3: limiter qua Durable Object |
| 8 | POST không giới hạn kích thước, không kiểm Content-Type | Đúng | A2: 415, 413 (256 KiB; 32 KiB trừ `saveGame`) |
| 9 | `tests/manual-console-browser.mjs` có race (test gửi bước kế khi server chưa xác nhận lệnh console) | Đúng, lỗi của test, có từ trước SPEC-11 | A3 (`2141693`): chờ server xác nhận từng lệnh |
| 10 | Replay `deal`/`rematch` với cùng `opId` nhưng payload khác trả 200 | Phát hiện ở Phase C | Sửa ở `db29709`: biên nhận gắn với payload, 409 |
| 11 | `api()` ở client không có timeout: request treo làm kẹt trạng thái "đang lưu" | Phát hiện ở Phase C | Sửa: timeout 20 s (`5a8005a`) |
| 12 | Mặc định limiter ngoài production là x100 vượt trần `limit <= 10000` của Worker: trên backend managed local các bucket guestRead/authRead/hostMutation/seatRoom nhận 400 (fail open, tức không giới hạn gì) và các bucket recovery nhận 400 (fail closed, tức 503) | Phát hiện ở Phase C | D1: `MAX_LIMIT = 10_000`, mọi limit tính ra (kể cả override) bị chặn trên; có test đơn vị |
| 13 | Limiter latency trên Worker local: một DO mới mất 0,6 đến 2,5 s, một hit lặp lại 0,2 đến 0,5 s. Timeout cứng 2 s làm bucket recovery (fail closed) trả 503 và các bucket khác fail open với cảnh báo. | Phát hiện ở D1 | Chỉ ở local (ổ chậm + workerd trên Windows). Thêm `WEREWOLF_LIMITER_TIMEOUT_MS` (500 đến 30000, mặc định 2000), chỉ để chạy test local; production giữ 2 s |
| 14 | GET của người lạ có token gọi hai lần limiter (`authRead` rồi `guestRead`) | Phát hiện ở D1 | Sửa: đọc phòng trước, rồi đúng một lần gọi: `authRead` cho host/người đã ngồi ghế, `guestRead` cho người còn lại. Đổi lại GET của host/người chơi nối tiếp (đọc rồi limiter) thay vì song song, thêm một RTT KV, và token ngẫu nhiên không còn mở được bucket `authRead` riêng để né `guestRead` |
| 15 | Mỗi request gọi limiter qua mạng tới DO (chi phí) | Ghi nhận | GET 1 lần; seat 2; claim khôi phục 3; host mutation 1 (xem Quyết định) |

| 16 | Dòng "Bước chưa ghi nhận" ở màn xem trước kết quả đêm in mã vai thô (`guard, wolf, seer`) thay vì tên vai, kể cả khi giao diện tiếng Việt (`components/ManualHost.tsx:193`) | Có từ trước SPEC-11 (giống hệt trên `main`) | Ngoài phạm vi SPEC-11, chưa sửa; ghi lại để xử lý riêng |
| 17 | Thứ tự deploy: Next cũ (`main`) chạy với Worker mới | Kiểm ở bước duyệt cuối | `main` chỉ gọi Worker qua `?managed=1` với bearer, và `lib/store.ts` không đổi giữa `main` và `spec-11`, nên đọc/ghi phòng vẫn chạy. WebSocket của client cũ không có ticket nên nhận 401; client cũ đóng socket, gọi một GET rồi thử lại theo backoff 1, 2, 4, 8, 16, 30 s, vẫn poll bình thường. Không có cơn dồn kết nối. Chưa chạy thử thật bản `main` với Worker mới; kết luận này dựa trên đọc code |

Chưa phát hiện thêm vấn đề nào ngoài bảng này.

## 3. File đã đổi

`git diff --stat 63e9bc3..5a8005a`: 38 file, 4764 dòng thêm, 499 dòng xóa. Nhóm chính:

- Server: `app/api/room/route.ts`, `cloudflare/werewolf-ws/worker.js` (viết lại, managed-only), `lib/rate-limit.ts`, `lib/realtime-ticket.ts`, `lib/recovery.ts`, `lib/recovery-code.ts`, `lib/secret.ts`.
- Client: `lib/client.ts` (usePoll single-flight, backoff, heartbeat, Retry-After), `lib/backoff.ts`, `lib/claim.ts`, `app/host/[code]/page.tsx`, `app/p/[code]/page.tsx`, `app/play/page.tsx`, `components/{HostAccess,RecoverHost,RecoveryPanel,GameHud}.tsx`, `lib/english.ts`, CSS.
- Test mới: `security-api`, `recovery-api`, `reliability-api`, `rate-limit-api`, `recovery-browser`, `reliability-browser`, `reliability-load` (đo), `security-recovery.test.ts`, `rate-limit.test.ts`, `backoff.test.ts`; mở rộng `cloudflare-v2.mjs`.
- Phase D: `lib/rate-limit.ts` (clamp, timeout env), `lib/telemetry.ts` + `tests/telemetry.test.ts`, `app/api/room/route.ts` (log + một lần gọi limiter cho GET), `.github/workflows/checks.yml`, `README.md`, `README.vi.md`, spec này và `Spec/WereWolf-SPEC-11-Reliability-Security.md`.

### Contract API

Header `x-token`: 0 đến 128 ký tự `[A-Za-z0-9_-]`, sai là 400. POST: `Content-Type: application/json` (415), thân <= 256 KiB (413), <= 32 KiB trừ `saveGame` (413). Mọi response có `Cache-Control: no-store`.

| Action (POST) | Ai | Ghi chú |
|---|---|---|
| `create` | bất kỳ | Trả `{ code, hostToken, recoveryConfigured, recoveryCode? }`. `hostToken` = 32 byte base64url (43 ký tự). `recoveryCode` chỉ trả đúng một lần. |
| `rotateRecovery` | host | `{ opId, nextRecoveryCode }`; replay cùng mã trả `idempotent: true` |
| `createHostTransfer` | host | `{ opId }` -> `{ transferCode, expiresAt }`, sống 5 phút, mã mới thay mã cũ |
| `cancelHostTransfer` | host | `{ opId }`, hủy hai lần vẫn OK |
| `recoverHost` | mã khôi phục | `{ code, recoveryCode, nextHostToken, nextRecoveryCode, opId }` -> `{ hostEpoch }`; sai mã/hết hạn 403 chung |
| `claimHostTransfer` | mã chuyển quyền | `{ code, transferCode, nextHostToken, nextRecoveryCode, opId }`; thiết bị đang giữ ghế trong ván đang chơi: 409 |

Mã khôi phục: 12 ký tự trên bảng 31 ký tự (không 0/O/1/I/L), khoảng 59,5 bit, lưu dưới dạng HMAC-SHA256 gắn `roomInstanceId`, không lưu bản rõ. Host GET trả thêm `recovery: { configured }`, `hostEpoch`, `transfer: { expiresAt } | null`. Player/guest không thấy gì về recovery/transfer.

Ticket WebSocket: `base64url(JSON{c: mãPhòng, e: hếtHạnMs, n: nonce16byte}) + "." + base64url(HMAC_SHA256(WEREWOLF_V2_SECRET, "werewolf-ws-ticket-v1|" + payload))`. TTL 5 phút ở Next; Worker từ chối nếu `e - now` > 10 phút. Đi trong `Sec-WebSocket-Protocol: werewolf-v1, <ticket>`, không nằm trong URL. Chỉ host và người đã ngồi ghế nhận `realtime: { url, ticket, expiresAt }` trong GET; khách tiếp tục polling. Frame WS chỉ có `ready` và `changed`.

Worker: `GET /`, `/api/health`; `/api/rooms/<[A-Z0-9]{4}>/(state|ws)?managed=1`; `POST /api/limits?managed=1` (bearer, body `{ key: 64 hex, limit: 1..10000, windowSec: 1..3600 }` -> `{ ok, remaining, retryAfter }`). Mọi thứ khác 404; thiếu `managed=1` là 410.

Bucket limiter (giới hạn / cửa sổ giây; ngoài production nhân 100, tối đa 10000; override bằng `WEREWOLF_RATE_LIMITS`):

| Bucket | Production | Khóa | Khi limiter lỗi |
|---|---|---|---|
| create | 10 / 600 | IP | fail closed (503) |
| lookupMiss | 30 / 60 | IP | fail open |
| guestRead | 900 / 60 | IP + phòng | fail open |
| seat | 12 / 60 | thiết bị | fail open |
| seatRoom | 120 / 60 | phòng | fail open |
| authRead | 240 / 60 | token + phòng | fail open |
| hostMutation | 120 / 60 | host token + phòng | fail open |
| recovery | 5 / 900 | phòng + IP | fail closed (503) |
| recoveryRoom | 20 / 900 | phòng | fail closed |
| recoveryIp | 30 / 900 | IP | fail closed |

Mã trạng thái: 400 sai đầu vào, 403 sai mã/không phải host, 404 không có phòng, 409 xung đột/biên nhận khác payload, 413, 415, 429 (`Retry-After` + `retryAfter`), 503 (limiter hoặc khôi phục chưa cấu hình, fail closed). IP lấy từ `x-real-ip` khi `VERCEL=1`, hoặc header trong `WEREWOLF_TRUSTED_IP_HEADER`; `X-Forwarded-For` do client gửi không bao giờ được tin.

Telemetry (server, `console.info`, mỗi request một dòng): `{"evt":"room_api","method","action","status","ms","cas","limited"?}` và với `recoverHost`/`claimHostTransfer` thêm `{"evt":"recovery","kind":"recover|transfer","outcome":"ok|idempotent|denied|limited|unavailable"}`. Tên action và bucket chỉ lấy từ danh sách cho phép; không bao giờ có mã phòng, tên, vai, token, mã khôi phục, IP, URL, snapshot. `tests/telemetry.test.ts` nạp vào dữ liệu chứa bí mật và kiểm chúng không xuất hiện; khi chạy toàn bộ e2e, 1773 dòng `room_api` trong log dev đều khớp một regex chặt (0 dòng sai khuôn). Số lần reconnect WebSocket nằm ở client và chỉ xem được trong devtools hoặc test; không thêm analytics (spec cấm tracking).

## 4. Ma trận test (spec §6)

Backend: **Mem** = dev server bộ nhớ; **WL** = Next + `wrangler dev` local (Durable Object local, không phải Cloudflare thật); **Redis** = BLOCKED (không có instance test); **Prod/Staging** = BLOCKED (không có quyền deploy). Không dòng nào dưới đây được tính PASS cho Redis hoặc Prod.

| ID | Test | Mem | WL | Bằng chứng |
|---|---|---|---|---|
| SEC-01 | `security-api.mjs`, `e2e.mjs` | PASS | PASS | "PASS: API projection, host auth, token and body hygiene" |
| SEC-02 | `cloudflare-v2.mjs` (legacy 410, bearer sai 401, ticket sai phòng/hết hạn 401, Origin sai 403, không tạo state legacy) | không áp dụng | PASS | "PASS: V2 private drafts and review, minimal WebSocket invalidation, verified recap access and rematch" |
| SEC-03 | `security-api.mjs` (tập key chính xác), `recovery-api.mjs` (không lộ credential ở response nào), `security-recovery.test.ts`, `telemetry.test.ts`, WS frame trong `cloudflare-v2.mjs` | PASS | PASS | như trên + "PASS telemetry tests: allowlisted fields, no request content, recovery outcomes" |
| SEC-04 | `rate-limit-api.mjs` (server giới hạn thấp), `rate-limit.test.ts` | PASS | NOT RUN | "PASS: create, seat, lookup and POST enumeration limits, Retry-After, no-store, EN message, spoofed headers, 20-device lobby". Chưa chạy `test:limits` trên WL |
| SEC-05 | `rate-limit-api.mjs` (20 thiết bị cùng IP), `reliability-load.mjs` (20 người + host, không bị 429) | PASS | PASS (load) | số đo ở mục 5 |
| REC-01 | `recovery-api.mjs` mọi giai đoạn, `recovery-browser.mjs` | PASS | PASS | "PASS: recovery API", "PASS: create code panel, recovery on a second device, lost-authority screen, transfer, VI/EN, 360 and 1280 wide, keyboard path" |
| REC-02 | `recovery-api.mjs` (sai, replay, hết hạn, đổi phòng); hết hạn transfer cần `WEREWOLF_TRANSFER_TTL_MS=1500` | PASS (kể cả hết hạn) | PASS (không gồm hết hạn) | "PASS: recovery API incl. transfer expiry" (Mem, TTL 1500) |
| REC-03 | `recovery-api.mjs` mục races | PASS | PASS | như trên |
| REC-04 | `recovery-api.mjs` mục lost responses, `recovery-browser.mjs` | PASS | PASS | như trên |
| REC-05 | `recovery-api.mjs` (hunter, finish review, rematch/lobby, Double Face cả hai ruleset) | PASS | PASS | như trên |
| REC-06 | `recovery-browser.mjs` (storage chặn), `reliability-browser.mjs` (thu hồi khi reconnect) | PASS | PASS | "PASS: reliability fault injection" |
| NET-01 | `reliability-browser.mjs` | PASS | PASS | `{"pollingSyncMs":834}` (Mem), `{"pollingSyncMs":3902}` (WL) |
| NET-02 | `reliability-browser.mjs` (offline 35 s, 503, 429, sleep/wake) | PASS | PASS | như trên |
| NET-03 | `reliability-browser.mjs` (GET cũ đến sau) | PASS | PASS | như trên |
| CON-01 | `reliability-browser.mjs` (hai tab), `reliability-api.mjs` (cùng opId khác payload là 409) | PASS | PASS | "PASS: replay, eviction, payload mismatch, token loss and refresh" |
| CON-02 | `e2e.mjs` (seat/deal race, hai deal song song), `reliability-api.mjs` (replay sau khi biên nhận bị loại) | PASS | PASS | như trên |
| TTL-01 | Chỉ kiểm bằng đọc code (DO `expiresAt` 24 h, Redis TTL 24 h, transfer 5 phút ở REC-02). Chưa có test chờ/giả lập 24 h, chưa test cửa sổ fallback Redis | NOT RUN | NOT RUN | không có bằng chứng chạy, không tính PASS |
| UI-01 | `recovery-browser.mjs`, `reliability-browser.mjs` (360, 390, desktop; VI/EN) và xem ảnh | PASS | PASS | mục 6 |

Không tuyên bố đã test toàn bộ 53 luật: chỉ chạy các test e2e hiện có (Classic, Expanded, Double Face, 3 đến 20 chỗ trong e2e, manual-console-browser và load 20 người).

## 5. Đo đạc (không phải SLA; Worker local không phải production)

Lệnh: `node tests/reliability-load.mjs` (20 trang người chơi 390 px + host).

| Backend | Trial | Kết quả |
|---|---|---|
| Bộ nhớ | A: mạng trở lại (sự kiện online) | 20/20 đồng bộ, p50 1344 ms, p95 1623 ms, max 1654 ms, 100% trong 5 s |
| Bộ nhớ | B: server 503 trong 15 s, không có sự kiện trình duyệt | 20/20, p50 1594 ms, p95 3016 ms, max 3529 ms, 100% trong 5 s |
| Bộ nhớ | 70 mutation của host | p50 15 ms, **p95 23 ms**, max 34 ms |
| WL local | A | 20/20, p50 3224 ms, p95 3294 ms, max 3296 ms, 100% trong 5 s |
| WL local | B | 20/20, p50 3086 ms, p95 6244 ms, max 7555 ms, **90% trong 5 s (không đạt 95%)** |
| WL local | 70 mutation | p50 356 ms, **p95 2356 ms (không đạt <= 1 s)**, max 6840 ms |

Giải thích: workerd local trên Windows tạo DO chậm (0,6 đến 2,5 s mỗi khóa limiter mới), ổ D: chậm, và test chạy 20 trình duyệt cùng lúc. Chưa có số đo staging/production, nên chưa thể nói đạt hay không đạt mục tiêu ở production. `reliability-browser` còn tự đo thời gian đồng bộ bằng polling: 834 ms (Mem) và 3902 ms (WL).

## 6. Kết quả chạy lại cuối Phase D (D6)

Thứ tự và kết quả thật:

1. `npx tsc --noEmit`: exit 0.
2. `npm test`: exit 0, in PASS cho các suite deck, manual, console, hud, rate limit, recovery, backoff, telemetry (và roles).
3. `npm run build`: exit 0 (đã dừng dev server trước, khởi động lại sau).

Lượt duyệt cuối (Opus tự chạy lại, không dựa vào báo cáo của agent): `tsc` exit 0; `npm test` exit 0 với 8 dòng PASS; `npm run build` exit 0; `npm run test:e2e` trên server bộ nhớ exit 0, 13/13 PASS; `npm run test:limits` với server giới hạn thấp như bước 5: PASS.

4. `npm run test:e2e` trên dev server mặc định (bộ nhớ): exit 0, 13/13 dòng PASS (e2e, security-api, recovery-api, reliability-api, site, deck-browser, manual-day-browser, double-face-browser, manual-console-browser, recovery-browser, reliability-browser, home-browser, pages-browser).
5. `npm run test:limits` với server `WEREWOLF_RATE_LIMITS='{"create":[3,60],"lookupMiss":[5,60],"seat":[4,60],"recovery":[3,60]}'`: exit 0, "PASS: create, seat, lookup and POST enumeration limits, ...".
6. `node tests/recovery-api.mjs` với `WEREWOLF_TRANSFER_TTL_MS=1500`: "PASS: recovery API incl. transfer expiry".
7. Backend managed (WL), một lần chạy sạch:
   - Worker: `cd cloudflare/werewolf-ws && npx wrangler dev --port 8788 --var WEREWOLF_V2_SECRET:<test> --var ALLOWED_ORIGINS:http://127.0.0.1:3000`.
   - Next: `WEREWOLF_V2_SECRET=<test> NEXT_PUBLIC_WS_URL=ws://127.0.0.1:8788 WEREWOLF_LIMITER_TIMEOUT_MS=15000 next dev --hostname 127.0.0.1 --port 3000`.
   - `node tests/cloudflare-v2.mjs`: exit 0, "PASS: V2 private drafts and review, minimal WebSocket invalidation, verified recap access and rematch".
   - `npm run test:e2e`: exit 0, 13/13 PASS; không dòng "rate limiter unavailable" nào trong log Next.
   - Trước khi sửa D1, `recovery-api.mjs` trên WL thất bại: lần đầu 500 do timeout đọc store, sau khi clamp vẫn 503 do limiter timeout 2 s ("replay of a used code: 503 !== 403"); với timeout 15 s thì PASS.
8. GitHub Actions: chưa chạy được ở máy local (không có runner). Chuỗi lệnh của ba job (`verify`, `limits`, `managed`) tương ứng với các bước 1 đến 7 ở trên đã chạy tay. YAML được rà bằng mắt (không có parser YAML trong repo và không thêm dependency); `wrangler dev --local` và bí mật ngẫu nhiên `openssl rand -hex 32` của job `managed` chưa được kiểm trên runner Linux. Job `managed` có thể chậm hơn timeout nếu runner yếu: nếu CI đỏ ở đó, kiểm `worker.log` và tăng `WEREWOLF_LIMITER_TIMEOUT_MS`.

## 7. Ảnh chụp

Bộ ảnh chọn lọc được commit ở `Spec/spec-11-screenshots/` (9 ảnh: mất kết nối, chưa xác định đã lưu, xung đột, nhiều tab ở 360 px; host mất kết nối ở desktop; panel mã khôi phục, form khôi phục, màn mất quyền, chuyển quyền trên mobile). Bộ đầy đủ ở `screenshots/spec11/` (gitignored, không commit; chạy lại bằng `node tests/recovery-browser.mjs` và `WEREWOLF_RELIABILITY_SCREENSHOTS=screenshots/spec11 node tests/reliability-browser.mjs`). Đã tạo lại bộ cuối ở Phase D: 68 ảnh, gồm create-panel, recovery-form(-filled), recovery-claimed, host-settings, host-transfer, lost-authority (VI/EN, desktop, mobile, w390), storage-blocked, và {360, 390, desktop} x {VI, EN} x {connection-lost, reconnecting, not-confirmed, conflict, multi-tab}. Đã xem tận mắt: `360-vi-not-confirmed.png`, `create-panel-vi-w390.png`, `lost-authority-en-mobile.png`: không vỡ bố cục, không tràn ngang, mã khôi phục chỉ hiện ở panel của host (mã trong ảnh là mã test). Ở lượt duyệt cuối đã xem thêm `360-vi-connection-lost.png`, `360-en-conflict.png`, `offline-check-host.png`: không vỡ bố cục. Ở 360 px, khi nhãn "Mất kết nối" dài, biểu tượng "Đã lưu" (chỉ icon, nhãn nằm trong `title` và cho trình đọc màn hình) xuống một dòng riêng; chấp nhận. Các ảnh còn lại chưa xem từng ảnh.

## 8. Quyết định khác spec

- `lookupMiss` 30/phút/IP chỉ đếm request kết thúc bằng "không tìm thấy" thay vì 120/phút cho mọi lookup: nhiều người cùng IP (NAT, quán cà phê) poll phòng hợp lệ không bị khóa; kẻ đoán mã mới bị chặn.
- Mã khôi phục 12 ký tự bảng 31 ký tự, khoảng 59,5 bit, kèm limiter 3 tầng (phòng+IP, phòng, IP).
- Ticket gắn với mã phòng, không gắn `roomInstanceId`: Worker không đọc state phòng; mã phòng bị tái sử dụng sau 24 h không ảnh hưởng vì ticket sống tối đa 5 phút.
- Limiter fail open trừ `create` và các bucket recovery: một sự cố limiter không được làm sập cả ván đang chơi; tạo phòng và đoán mã khôi phục thì ngược lại, phải đóng.
- `createHostTransfer`/`rotateRecovery` đã đi qua `hostMutation` (fail open); chỉ host làm được, có opId.
- HostAccess là thẻ `details`; form khôi phục là phần mở rộng dưới tab quản trò, không thêm bước nào vào lượt gọi vai.
- Host replay cùng opId sau khi tải lại trang thay vì dùng điều kiện (conditional) phía server.
- Lỗi 429 hiện là "Mất kết nối" ở client (kèm tôn trọng Retry-After), vì với người dùng đó là tình trạng không đồng bộ được.
- Backoff khi poll lỗi: equal jitter, trần 4 s; người chơi poll 2,5 s khi socket đứt; request timeout 20 s.
- Ngoài production, mặc định limiter x100 để test không bị chặn, nay bị chặn ở 10000.
- GET của khách không có token giờ đọc phòng (một lần đọc KV/DO) trước khi `guestRead` có thể chặn. Một trận spam GET từ người lạ vì vậy vẫn tốn một lần đọc store mỗi request cho tới khi bị 429. Chấp nhận vì `guestRead` gắn theo `[ip, code]` và mã không tồn tại đã bị `lookupMiss` chặn sớm.
- Chi phí: mỗi request qua limiter là một lần gọi HTTP tới một Durable Object (GET 1, seat 2, claim 3, host mutation 1). Trên production DO nằm gần Worker nên là vài ms; ở local đo được 0,2 đến 2,5 s.

## 9. Rủi ro còn lại

- P0 chưa đóng ở production tới khi deploy Worker (xem checklist). Trong thời gian chưa deploy, route legacy vẫn mở.
- Limiter fail open cho đọc/ghi thường: nếu DO limiter ngừng, chỉ còn các bucket fail closed bảo vệ create/recovery.
- Chưa test Redis, staging, production, TTL 24 h, và `test:limits` trên Worker local.
- Chưa đạt mục tiêu latency/đồng bộ trên Worker local (có giải thích, chưa có số production).
- Mã khôi phục lộ nếu host chụp màn hình hoặc lưu ở nơi không an toàn; đây là đánh đổi của thiết kế không tài khoản.
- Socket cũ (legacy) vẫn kết nối sau khi deploy bị đóng ở tin nhắn kế tiếp, không ngay lập tức.
- Chạy trên máy phát triển Windows ổ chậm làm mọi đo đạc local nhiễu.
- CI chưa được chạy trên GitHub; job `managed` có thể cần chỉnh theo runner thật.

## 10. Checklist triển khai, cấu hình và hoàn tác

Env (Vercel):

- `WEREWOLF_RECOVERY_KEY`: bắt buộc, từ 32 ký tự, sinh bằng CSPRNG (ví dụ `openssl rand -base64 48`). Thiếu thì tạo phòng không có mã khôi phục, `recoverHost` trả 503. Tùy chọn `WEREWOLF_RECOVERY_KEY_VERSION` (số nguyên >= 1) và `WEREWOLF_RECOVERY_KEY_PREVIOUS`.
- Giữ nguyên `WEREWOLF_V2_SECRET` và `NEXT_PUBLIC_WS_URL`. Production thiếu secret thì các đường cần `reviewSecret` lỗi 500 (fail closed, không dùng khóa ngẫu nhiên).
- Không đặt `WEREWOLF_RATE_LIMITS`, `WEREWOLF_TRANSFER_TTL_MS`, `WEREWOLF_LIMITER_TIMEOUT_MS` ở production (các biến này chỉ cho dev/test).
- Cloudflare: `ALLOWED_ORIGINS=https://were-wolf-oo.vercel.app` (không có `*`).

Thứ tự:

1. Deploy **Worker trước**: từ `cloudflare/werewolf-ws` chạy `wrangler deploy`. Cùng migration DO, không mất dữ liệu phòng. Socket legacy đang mở sẽ bị đóng ở tin nhắn kế tiếp (drain dần, không ngắt đồng loạt). Client cũ gọi WS không có ticket sẽ nhận 401 và tự rơi về polling; API state không đổi nên Next cũ vẫn chạy được với Worker mới.
2. Thêm env Vercel ở trên rồi deploy Next. Next mới cần `/api/limits` của Worker mới (tạo phòng fail closed nếu thiếu), vì vậy không deploy Next trước Worker.
3. Smoke test production sau khi deploy (không gửi tải spam): 
   - `GET <worker>/api/health` trả `ok: true`, `managedRooms: true`.
   - `GET <worker>/api/rooms/ABCD/state` (không có `managed=1`) trả 410, và không tạo phòng.
   - `GET <worker>/api/rooms/ABCD/state?managed=1` không bearer trả 401.
   - WS upgrade không ticket tới `/api/rooms/ABCD/ws?managed=1` trả 401.
   - Tạo một phòng thử trên site: thấy mã khôi phục một lần; vào bằng một thiết bị khác, khôi phục thử một lần, rồi bỏ phòng thử đó.
   - Bật một phòng với host và 1 người chơi, tắt mạng 20 giây rồi bật lại: trạng thái kết nối chuyển "Mất kết nối" rồi "Đã đồng bộ".
   - Kiểm log Vercel có dòng `room_api` và `recovery`, không chứa mã phòng, token hay IP.

Hoàn tác:

- Next có thể hoàn tác độc lập (client cũ rơi về polling).
- **Không bao giờ hoàn tác Worker về bản legacy** (mở lại route không an toàn). Nếu Worker mới lỗi: sửa tiến (fix forward). Dữ liệu và credential đã xoay không bị đổi bởi hoàn tác Next.

Xoay khóa khôi phục (từ `lib/recovery.ts`): đặt `WEREWOLF_RECOVERY_KEY_PREVIOUS` bằng khóa cũ, `WEREWOLF_RECOVERY_KEY` bằng khóa mới, và tăng `WEREWOLF_RECOVERY_KEY_VERSION` thêm 1 (bản trước = version - 1). Mã đã tạo vẫn xác minh được bằng khóa cũ cho đến khi chủ phòng xoay mã (khi đó verifier được ghi lại bằng khóa mới). Chỉ xoay lần kế khi mọi phòng quan trọng đã xoay hoặc đã hết hạn 24 h.

TTL: phòng hết hạn 24 giờ sau lần ghi cuối (DO `expiresAt`, Redis TTL). GET/poll/ping không kéo dài TTL. Mã chuyển quyền sống 5 phút. Phòng hết hạn không khôi phục được; mã phòng cũ có thể được người khác dùng lại và không gắn với quyền host cũ (host token mới do tạo phòng mới sinh ra).

## 11. Definition of Done (spec §8)

- [x] P0 legacy routes và socket cũ bị vô hiệu hóa theo rollout xác minh. Đã deploy 11/12/2026 và smoke test production: legacy 410, managed không bearer/ticket 401 (mục 0).
- [ ] (một phần) Auth projection, ticket/limiter, privacy test pass; không làm chậm đáng kể luồng 20 người cùng Wi-Fi. PASS trên Mem và WL cho privacy/limiter. Về độ chậm: Mem p95 23 ms; WL p95 2356 ms là hạn chế của Worker local, chưa có số production, vì vậy mục "không làm chậm" chỉ được chứng minh trên Mem.
- [x] Recovery/transfer không cần account, credential rotate atomic, mất response xử lý an toàn (REC-01 đến REC-05 PASS trên Mem và WL).
- [x] Reconnect + multi-tab conflict + idempotency hoạt động đúng, không false saved (NET, CON PASS trên Mem và WL).
- [ ] Regression unit/build/browser/API và backend-specific test pass hoặc blocker được ghi. Mem và WL PASS; Redis, staging, production BLOCKED và TTL-01 chưa chạy: blocker quan trọng, nên OPEN.
- [x] UI VI/EN, mobile-first, không thêm bước bắt buộc vào từng lượt gọi vai (UI-01 PASS, đã xem ảnh 360/390).
- [x] Có evidence và tài liệu deploy; không thay luật hoặc tính năng ngoài scope. File này, README VI/EN.

Kết luận: SPEC-11 giữ trạng thái **OPEN**: đã deploy và smoke test production, nhưng Redis, TTL-01, thử mất mạng và tải 20 người trên production chưa chạy.
