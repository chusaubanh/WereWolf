# WereWolf · Bàn giao 16/12/2026

Nhánh `spec-14e-poster`, code `2ab3104`, nền `26f0fa4`. Đề xuất [Chronicles Feature Freeze](Spec/chronicles-release-checklist.md) sau đợt polish. Chưa deploy. [Báo cáo 14E](Spec/spec-14e-verification.md) là nơi đối chiếu trạng thái nghiệm thu và số liệu. Giải nén evidence cùng source để xem các liên kết ảnh.

## Dùng thử

Chạy `npm ci` và `npm run dev` trên cổng dự án 3100. Mở kết quả đã công bố hoặc vào /archive, mở Hồi kết của một bản lưu và chọn **Tạo ảnh kỷ niệm**. Chọn Kết quả, Đội hình hoặc Dấu ấn, rồi Feed hoặc Story. Dấu ấn cần highlight có bằng chứng. Dùng nút kính lúp để xem bản lớn, cuộn kiểm tra ảnh rồi tải từng trang PNG. Thanh tải bám đáy trên mobile. Chia sẻ file chỉ xuất hiện khi trình duyệt hỗ trợ.

## Ranh giới dữ liệu

- [Chronicle V1](Spec/spec-14a-data-contract.md) là nguồn dữ kiện. Không đưa snapshot vào renderer. Không dùng text tự do, title hay ID trên poster. Chỉ hiện tên khi người dùng bật trong Đội hình và bản ghi có tên.
- [Epilogue](Spec/spec-14b-verification.md) xử lý live và pinned. Preview, legacy và Shared không mở Studio. [Replay](Spec/spec-14c-verification.md) tạm dừng khi mở Studio.
- [Archive](Spec/spec-14d-handoff.md) xác thực bản lưu trước khi mở. Nhãn nhập chưa xác minh nằm trong chính ảnh. Không upload, tự lưu, tạo link hay QR. Worker nhận bitmap cục bộ.

## Kiểm thử và giới hạn

14 suite unit, TypeScript, webpack production, quota thấp và mã chuyển quyền hết hạn đã qua. Suite Epilogue đã qua cả phần sau dòng 122 và nằm trong pipeline 19/19 suite đã qua trên production build local. Ba ghế đầu của Shared Double Face 844×390 còn dư 24,89 px dưới hàng đầu. Xem số liệu, trạng thái pipeline và ảnh trước/sau trong [báo cáo](Spec/spec-14e-verification.md). Cần nghiệm thu native share, thiết bị yếu, screen reader, offline lạnh và xác nhận quyền artwork. QR chờ chủ dự án duyệt canonical. Giữ gate Redis 14A, migration 14D và [kế hoạch SPEC-13](Spec/spec-13-playtest-plan.md).
