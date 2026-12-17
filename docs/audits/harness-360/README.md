# WereWolf · Kiểm tra giao diện theo HARNESS · 17/12/2026

Bản đối chiếu là `b9e885c` trên main. Ảnh dưới đây dùng phòng thử nghiệm riêng cho mỗi lần chụp nên mã phòng và bài có thể khác nhau.

| Tái hiện ở 360×640, tiếng Việt | Trước | Sau |
| --- | --- | --- |
| Mở /play ở đầu trang, chưa bật bàn phím | ![Trước khi căn biểu mẫu](03-play-entry-before.png) | ![Nút Vào phòng nằm trong màn hình](03-play-entry-after.png) |
| Mở /features, xem ô Tìm lá bài | ![Ô tìm kiếm cao 31 px](08-features-roles-before.png) | ![Ô tìm kiếm cao 46 px](08-features-roles-after.png) |
| Vào Phát lại sau khi công bố, chọn sự kiện 2 | ![Cuộn tới đầu Replay](22-replay-before.png) | ![Cuộn tới vùng bàn và điều khiển](22-replay-after.png) |

- Trang vào phòng có ba phần tử trong lưới nhưng chỉ khai báo hai hàng. Đã cấp riêng một hàng vừa nội dung cho liên kết thư viện. Mép dưới nút Vào phòng ở khoảng 626 px trong cả VI và EN.
- HUD đo lại khi nội dung đổi chiều cao cho cả người chơi và quản trò. Ảnh Replay sau cũng thay đổi điểm cuộn của script chụp ảnh. Kiểm thử đo trực tiếp vị trí bảng và thanh điều khiển sau khi căn vùng phát lại.
- Các hiệu ứng mới tôn trọng tùy chọn giảm chuyển động. Không đổi luật, dữ liệu, thao tác công bố hay nhận diện.

## Kiểm tra local

Chromium trên /, /play, /features, /how-to-play, /decks, /support và /archive không tràn ngang trong 70 tổ hợp gồm VI và EN ở 360×640, 390×844, 844×390, 768×1024 và 1440×900. Bộ ảnh README 390×844 đã chụp lại cho hai ngôn ngữ.

Đã chạy 14 bộ unit, TypeScript và production build bằng webpack. Kiểm thử trình duyệt dùng Next dev trên 127.0.0.1 cổng 3100. Chưa nghiệm thu trên điện thoại thật, TV hoặc trình đọc màn hình thật. Trường hợp hết hạn mã chuyển quyền cần cấu hình TTL riêng và đã được suite recovery bỏ qua.

Cả 19 suite trong `npm run test:e2e` báo PASS. Đã chạy lại riêng `tests/site.mjs` sau khi bổ sung phép đo nút Vào phòng và ô tìm kiếm. Suite Replay kiểm tra HUD và thanh điều khiển ở 360×640 và 390×844. Các kiểm tra SPEC-12 bao gồm bàn 3, 7, 9, 15 và 20 ghế cùng cỡ chữ 200%.
