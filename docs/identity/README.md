# WereWolf · Ấn Trăng

![Logo, biểu tượng ứng dụng và favicon](brand.png)

Mặt sói đối xứng có trăng khuyết trên trán. Giữ nguyên nét chữ WereWolf đã vẽ bằng đường vector. Kết hợp vàng trăng `#F3CB91` (243, 203, 145) với nền mực `#191411` (25, 20, 17) và chữ màu giấy `#E4D8CA` (228, 216, 202).

## Chọn phiên bản

- Dùng [biểu tượng vàng](../../public/brand/werewolf-sigil.svg) từ 32 px trên nền tối. Đặt cách nội dung khác ít nhất bằng bề rộng trăng khuyết. Tránh kéo lệch tỉ lệ, thêm viền hoặc đổ bóng.
- Dùng [bản mực](ink.svg) trên nền sáng hoặc [bản trắng](white.svg) trên nền tối. Chọn [bản ngang](horizontal.svg) cho đầu trang từ 160 px và [bản dọc](stacked.svg) cho bìa từ 150 px.
- [Favicon](../../app/icon.svg) lược bớt nét ở má và mở rộng mắt. File ICO chứa 16, 32, 48 px. Dùng PNG 180 cho iOS và 192/512 cho web. Android có bản maskable 512 riêng với khoảng trống rộng hơn.
- Chạy `node scripts/brand-assets.mjs` ở thư mục gốc để tạo lại ICO, PNG và các SVG phụ từ hai biểu tượng chính và chữ có sẵn. Script kiểm tra kích thước các lớp ICO và vòng an toàn của bản maskable. Dùng Sharp đã có cùng Next.js.

## Biểu tượng nhân vật

![53 vai trong bộ bài](roles.png)

[RoleIcon](../../components/RoleIcon.tsx) ánh xạ theo mã vai, dùng Lucide hiện có và hai hình tự vẽ cho Ma Sói và Cáo. Giữ tên vai cạnh biểu tượng. SVG trang trí không được đọc thêm lần thứ hai bởi trình đọc màn hình. Dữ liệu gốc và nhật ký cũ có thể vẫn chứa emoji.

## Kiểm tra trực quan

[Trang chủ](../../screenshots/mobile/vi/01-landing.png) · [Quản trò](../../screenshots/mobile/vi/07-host-night-phase.png) · [Poster](../../screenshots/mobile/vi/23-studio.png)

Chromium đã mở đủ 53 lá và xác nhận từng biểu tượng hiển thị. Đã đọc các liên kết favicon, Apple Touch và manifest từ HTML của bản build. Các ảnh README dùng ván mẫu ở 390 × 844. Chưa nghiệm thu trên launcher thiết bị thật hoặc kiểm tra đăng ký nhãn hiệu.

## Khảo sát trước khi tích hợp

Bản khảo sát trên `0ad89d6`. Người chơi chủ yếu nhìn màn hình điện thoại quanh bàn. Dấu hiệu cần dễ nhận ra trong thanh điều hướng, khi thu nhỏ vào tab và khi in lên ảnh tổng kết. Giữ chất khắc gỗ, đường cắt rõ, nền tối và tông giấy ấm.

![So sánh ba mẫu ở 64, 32 và 16 px](concepts.png)

| Mẫu | Hình học | Quan sát khi thu nhỏ |
| --- | --- | --- |
| [A · Ấn Trăng](a.svg) | Mặt sói đối xứng, trăng khuyết trên trán, hốc mắt khoét âm | Giữ được đôi mắt. Cần thử tăng độ dày trăng ở 16 px. |
| [B · Tiếng hú](b.svg) | Trăng tròn khuyết theo đường viền sói ngẩng đầu | Dáng nghiêng dễ nhận. Khe mõm và mắt thu nhỏ nhanh. |
| [C · Nanh kép](c.svg) | Chữ W có hai chân nhọn như nanh | Rõ ở 16 px, phụ thuộc vào tên WereWolf để gợi đúng trò chơi. |

Đã dựng và xem ba SVG trên nền sáng và đảo màu trên nền tối bằng Chromium. Kiểm tra cấu trúc bằng svg_audit.py ghi nhận một số góc gần góc chuẩn và mẫu B lệch tâm dọc. Cần tinh chỉnh hình học mẫu được chọn trước khi xuất. Chưa thử thiết bị thật.

### Các điểm tích hợp tại thời điểm khảo sát

- Thanh điều hướng, HUD và Poster Studio dùng `public/brand/werewolf-sigil.svg`. Kiểm tra độ tương phản trên artwork và PNG tải xuống.
- Hero dùng `public/brand/werewolf-wordmark.svg#lettering`. Giữ ID này khi đổi chữ để trang chủ không mất tiêu đề.
- README và BrandLink dùng `app/icon.svg`. Giữ đường dẫn vì kiểm thử IndexedDB cũng dùng nó làm trang cùng origin.
- Next.js dùng `app/favicon.ico`, `app/icon.svg`, `app/apple-icon.png`. Manifest đang dùng chung PNG 512 cho cả icon thường và maskable. Thử cắt hình tròn và vuông bo góc trước khi quyết định tách bản maskable.
- 29 tệp giao diện nhập Lucide. Giữ ký hiệu điều khiển quen thuộc, đồng bộ nét và màu. Ưu tiên thay emoji hiển thị ở RoleDetail, ManualHost và trang host. Không đổi dữ liệu vai, khóa dịch, sự kiện hay nội dung bản lưu. Giữ tên truy cập cho nút chỉ có biểu tượng.
