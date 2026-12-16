# WereWolf Chronicles · Checklist trước phát hành

**Ứng viên Feature Freeze · 16/12/2026 · 2ab3104** trên nhánh `spec-14e-poster`. Phạm vi đóng băng đề xuất gồm Chronicle V1, Epilogue, Replay, Local Archive và Poster Studio. Kết quả local ở [báo cáo 14E](spec-14e-verification.md). Việc phát hành cần quyết định riêng của chủ dự án. Chưa triển khai production.

## Xác nhận trên mã nguồn

- [x] [14A](spec-14a-verification.md) · Giữ [contract V1](spec-14a-data-contract.md), gameId riêng cho từng ván, publication boundary và kiểm tra snapshot. Không dựng lại sự kiện thiếu bằng chứng.
- [x] [14B](spec-14b-verification.md) · Kiểm tra lại Epilogue, sáu ghế/trang, 12 ảnh Double Face, fullscreen fallback, privacy, keyboard và pinned snapshot. Ba ghế đầu vừa dialog 844×390.
- [x] [14C](spec-14c-verification.md) · Giữ projection theo sequence, Replay Engine và phân biệt lựa chọn, kết quả, trạng thái. Đối chiếu stress 10.000 sự kiện trong suite Replay.
- [x] [14D](spec-14d-verification.md) · Giữ hai store IndexedDB, transaction, deduplication, provenance và [handoff riêng tư](spec-14d-handoff.md). Không phục hồi tên từ nguồn ngoài bản lưu.
- [x] [14E](spec-14e-verification.md) · Kiểm tra ba mẫu, hai khổ, ảnh nhập có nhãn, quyền hiển thị tên, hủy render, URL và Worker, so SHA-256 của preview với file tải. Tái hiện bằng npm test, TypeScript, webpack production và npm run test:e2e trên local.
- [x] Pipeline giữ nguyên 18 suite gốc, thêm Epilogue thành 19. Test quota thấp và transfer expiry dùng tiến trình dev riêng. Giữ nguyên khóa và hạn mức production.

## Còn phải xác nhận

| Trạng thái | Phụ trách đề xuất | Kiểm tra và bằng chứng cần lưu |
|---|---|---|
| PARTIAL · 14A | Backend / vận hành | Trên Redis staging cô lập, chạy writer cũ và mới cùng phòng theo cả hai thứ tự. Gây CAS conflict, retry mất phản hồi, reload writer cũ sau commit mới và rematch. So gameId, event sequence và hash snapshot đã publish, kiểm tra không downgrade hoặc lộ preview. Chưa có kết quả từ hai revision dùng chung Redis thật. |
| PARTIAL · 14A | Backend / vận hành | Diễn tập rollback với dữ liệu tổng hợp. Kiểm tra Worker miss, cửa sổ đọc legacy, TTL, tái cấp cùng room code và quay về bản mới. Dừng rollout nếu writer cũ làm mất fact hoặc trả nhầm snapshot. Ghi phiên bản, lệnh và kết quả đối chiếu, bỏ khóa và thông tin phòng. |
| PARTIAL · 14B–E | QA thiết bị | Theo [SPEC-13](spec-13-playtest-plan.md), thử Safari iOS và Chrome Android trên máy thật. Kiểm tra xoay ngang, safe area, bàn phím, phóng to chữ, chuyển nền, quay lại và thao tác một tay. Ghi thiết bị, OS, trình duyệt và ảnh dùng fixture mẫu. |
| PARTIAL · 14B/C | QA trình chiếu | Trên TV 16:9 và screen mirroring, đo khả năng đọc từ xa, lật bài, bàn đông, hai lá, tua nhanh, thoát fullscreen và rematch. Tên ẩn mặc định, không có quyền quản trò, không mở Studio trực tiếp từ Shared. |
| PARTIAL · 14B–E | QA accessibility | VoiceOver, TalkBack và NVDA thật. Kiểm thứ tự focus, tên nút, đọc vai và trạng thái, trạng thái render, preview phóng to, chuyển trang, Escape và trả focus. |
| PARTIAL · 14E | QA thiết bị | Native Share trên iOS/Android. So ảnh được nhận với preview, thử hủy, từ chối, lưu vào Photos/Files, thiếu bộ nhớ, trình duyệt chặn download. Không tự gửi hoặc đính URL phòng. Mock không xác minh share sheet thật. |
| PARTIAL · 14D | Storage / QA | Xác minh migration với dữ liệu cũ và writer nhiều phiên bản khi có adapter mới. Chặn nâng cấp ở tab khác, quota, private mode, cold offline, eviction thực và khôi phục backup. Không xóa bản hỏng hoặc ghi đè conflict. |
| PARTIAL · 14E | Chủ dự án / art | Lưu bằng chứng quyền sử dụng và phân phối lại ảnh làng, artwork vai, logo và font trong PNG công khai. Kiểm tra độ nét ở kích thước thật. Chưa xác nhận quyền phát hành công khai. |
| DEFERRED · 14E | Chủ dự án | QR tắt. Chỉ mở lại khi có phê duyệt URL HTTPS trang chủ canonical, không query hoặc tracking. Khi triển khai cần quét PNG độc lập, bảo đảm không chứa room code hay gameId. |
| PARTIAL · 14C–E | QA hiệu năng | Trên máy yếu, đo cold/warm p95, peak memory, GC, tab nền, hủy và đóng lặp lại. Dùng 20 ghế, 10.000 sự kiện, thư viện 200 ván. Mốc Studio cold ≤2 giây và warm ≤1 giây. Ghi riêng fallback khi Worker không dùng được. |

## Bàn giao

Ghi commit, cấu hình và kết quả thực vào báo cáo tương ứng trước khi đổi trạng thái. Gói source và evidence tách riêng. Dữ liệu nghiệm thu chỉ dùng fixture tổng hợp. Không đưa lịch sử thật, credential hoặc database trình duyệt vào ZIP. Sau khi thống nhất đóng băng, chỉ nhận bản sửa regression, bảo mật hoặc lỗi dữ liệu trong phạm vi đã duyệt. Không có thay đổi cloud, tài khoản, subscription, quảng cáo hay thao tác deploy trong đợt này.
