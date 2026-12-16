# WereWolf · Bàn giao 16/12/2026

Nhánh `spec-14e-poster`, code `a4d59ce`, nền `ab09c3a` sau 14D Polish `1b0b114`. Chưa deploy. [Báo cáo 14E](Spec/spec-14e-verification.md) là nơi đối chiếu trạng thái nghiệm thu và số liệu. Giải nén evidence cùng source để xem các liên kết ảnh.

## Dùng thử

Chạy `npm ci` và `npm run dev` trên cổng dự án 3100. Mở kết quả đã công bố hoặc vào /archive, mở Hồi kết của một bản lưu và chọn **Tạo ảnh kỷ niệm**. Chọn Kết quả, Đội hình hoặc Dấu ấn, rồi Feed hoặc Story. Dấu ấn cần highlight có bằng chứng. Tải từng trang PNG. Chia sẻ file chỉ xuất hiện khi trình duyệt hỗ trợ.

## Ranh giới dữ liệu

- [Chronicle V1](Spec/spec-14a-data-contract.md) là nguồn dữ kiện. Không đưa snapshot vào renderer. Không dùng text tự do, title hay ID trên poster. Chỉ hiện tên khi người dùng bật trong Đội hình và bản ghi có tên.
- [Epilogue](Spec/spec-14b-verification.md) xử lý live và pinned. Preview, legacy và Shared không mở Studio. [Replay](Spec/spec-14c-verification.md) tạm dừng khi mở Studio.
- [Archive](Spec/spec-14d-handoff.md) xác thực bản lưu trước khi mở. Nhãn nhập chưa xác minh nằm trong chính ảnh. Không upload, tự lưu, tạo link hay QR. Worker nhận bitmap cục bộ.

## Còn mở

14 suite unit, TypeScript, webpack production, 18 suite E2E và kiểm thử riêng quota thấp, transfer expiry đã qua. Suite Epilogue độc lập còn lỗi hiển thị Shared Double Face 844×390 có từ nền 14D. Xem ảnh so sánh trong evidence. Cần nghiệm thu native share, thiết bị yếu, screen reader, offline lạnh và xác nhận quyền artwork. QR chờ chủ dự án duyệt canonical. Giữ gate Redis 14A, migration 14D và [kế hoạch SPEC-13](Spec/spec-13-playtest-plan.md).
