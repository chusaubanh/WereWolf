# Handoff cho SPEC-14A

Ngày chuẩn bị: 2026-12-11. Baseline phát triển đã cập nhật sang ZIP source SPEC-12 ngày 14/12/2026. Xem [SPEC-14A](WereWolf-SPEC-14A-Chronicle-Foundation.md) và [audit cùng kết quả Phase 1](spec-14a-verification.md).

## Điểm xuất phát

- SPEC-12 tổ chức lại console quản trò và phần trình bày của NightConsole/ManualDay. Role Engine, Manual V2, API contract, schema sự kiện và logic kết thúc ván không đổi.
- Trạng thái nghiệm thu và các giới hạn còn lại nằm ở [spec-12-verification.md](spec-12-verification.md). Các ca người dùng/thiết bị thật thuộc kế hoạch SPEC-13.
- SPEC-11 có contract projection, recovery, transfer, CAS, vé WebSocket và fail closed; xem [spec-11-verification.md](spec-11-verification.md) trước khi thiết kế lịch sử ván.
- SPEC-06 đã xác lập recap/rematch; xem [WereWolf-SPEC-06-End-Game-Rematch.md](WereWolf-SPEC-06-End-Game-Rematch.md).

## Điểm nối kỹ thuật hiện tại

| Trách nhiệm | File |
|---|---|
| `FinishedGameSnapshot`, `StoryFact`, tạo recap và winner | `lib/recap.ts` |
| Lưu snapshot khi công bố, projection host/player, reset khi rematch | `app/api/room/route.ts` |
| Hiển thị recap hiện tại | `components/FinishedGame.tsx` |
| Luồng đêm/ngày và dữ liệu dùng để review | `lib/manual.ts`, `lib/manual-console.ts` |
| Quyền xem và vé realtime | `lib/realtime-ticket.ts`, `lib/store.ts`, `cloudflare/werewolf-ws/worker.js` |

## Ranh giới cần xác nhận trước khi thiết kế SPEC-14A

1. Chốt mục tiêu SPEC-14A và thời hạn lưu: hiện snapshot chỉ thuộc ván đang kết thúc; rematch không tạo kho lịch sử lâu dài.
2. Định nghĩa rõ ai có quyền xem lịch sử sau rematch, khi mất quyền quản trò, và khi phòng hết TTL. Không suy ra quyền xem từ việc từng có link hoặc từng ngồi ghế.
3. Nếu cần schema/migration mới, lập kế hoạch version, đọc bản cũ, atomic write, rollback, giới hạn kích thước và privacy trước khi sửa. SPEC-12 không cấp phép thay `FinishedGameSnapshot` hoặc event schema.
4. Dùng event đã **công bố** làm nguồn dữ liệu công khai. Draft, private feedback, correction history, vai kín trong ván đang chơi và credential không được đi vào payload công khai/WebSocket.
5. Giữ nguyên luật vai, winner và thứ tự kết thúc ván; mọi đề xuất thay đổi gameplay phải được tách thành SPEC riêng.

## Bộ kiểm thử khởi đầu

`npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run test:e2e`, `node tests/cloudflare-v2.mjs` trên Worker local có quản lý; đặc biệt các ca `tests/e2e.mjs`, `tests/security-api.mjs`, `tests/recovery-api.mjs`, `tests/reliability-api.mjs`, `tests/double-face-browser.mjs` và `tests/spec12-acceptance-browser.mjs`. Khi SPEC-14A được viết, thêm kiểm thử migration, phân quyền sau rematch, replay/CAS và dữ liệu bí mật trước khi triển khai.

## Handoff sau tích hợp

- Dùng [data contract](spec-14a-data-contract.md) và [11 fixture tổng hợp](fixtures/chronicle-v1-handoff.json) làm đầu vào cho SPEC-14B–14E. Dùng event đã xác nhận để dựng lịch sử và giữ các chiều coverage riêng.
- [Verification SPEC-14A](spec-14a-verification.md) ghi baseline `c7c927e`, các ca TTL, role history, Vampire/Martyr và kiểm tra dữ liệu khi đọc publication. Các giới hạn mixed writers và rollback được ghi cùng các kết quả local.
