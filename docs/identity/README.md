# WereWolf · Nghiên cứu nhận diện

Bản khảo sát trên `0ad89d6`. Người chơi chủ yếu nhìn màn hình điện thoại quanh bàn. Dấu hiệu cần dễ nhận ra trong thanh điều hướng, khi thu nhỏ vào tab và khi in lên ảnh tổng kết. Giữ chất khắc gỗ, đường cắt rõ, nền tối và tông giấy ấm.

![So sánh ba mẫu ở 64, 32 và 16 px](concepts.png)

| Mẫu | Hình học | Quan sát khi thu nhỏ |
| --- | --- | --- |
| [A · Ấn Trăng](a.svg) | Mặt sói đối xứng, trăng khuyết trên trán, hốc mắt khoét âm | Giữ được đôi mắt. Cần thử tăng độ dày trăng ở 16 px. |
| [B · Tiếng hú](b.svg) | Trăng tròn khuyết theo đường viền sói ngẩng đầu | Dáng nghiêng dễ nhận. Khe mõm và mắt thu nhỏ nhanh. |
| [C · Nanh kép](c.svg) | Chữ W có hai chân nhọn như nanh | Rõ ở 16 px, phụ thuộc vào tên WereWolf để gợi đúng trò chơi. |

Đã dựng và xem ba SVG trên nền sáng và đảo màu trên nền tối bằng Chromium. Kiểm tra cấu trúc bằng svg_audit.py ghi nhận một số góc gần góc chuẩn và mẫu B lệch tâm dọc. Cần tinh chỉnh hình học mẫu được chọn trước khi xuất. Chưa thử thiết bị thật.

## Điểm tích hợp

- Thanh điều hướng, HUD và Poster Studio dùng `public/brand/werewolf-sigil.svg`. Kiểm tra độ tương phản trên artwork và PNG tải xuống.
- Hero dùng `public/brand/werewolf-wordmark.svg#lettering`. Giữ ID này khi đổi chữ để trang chủ không mất tiêu đề.
- README và BrandLink dùng `app/icon.svg`. Giữ đường dẫn vì kiểm thử IndexedDB cũng dùng nó làm trang cùng origin.
- Next.js dùng `app/favicon.ico`, `app/icon.svg`, `app/apple-icon.png`. Manifest đang dùng chung PNG 512 cho cả icon thường và maskable. Thử cắt hình tròn và vuông bo góc trước khi quyết định tách bản maskable.
- 29 tệp giao diện nhập Lucide. Giữ ký hiệu điều khiển quen thuộc, đồng bộ nét và màu. Ưu tiên thay emoji hiển thị ở RoleDetail, ManualHost và trang host. Không đổi dữ liệu vai, khóa dịch, sự kiện hay nội dung bản lưu. Giữ tên truy cập cho nút chỉ có biểu tượng.
