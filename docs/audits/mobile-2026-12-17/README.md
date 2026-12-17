# Kiểm tra WereWolf trên điện thoại · 17/12/2026

Đối chiếu với `4638b5d` trên nhánh main. Dùng Chromium mô phỏng cảm ứng, dữ liệu local và hai ngôn ngữ VI/EN. Các ảnh ở hai lần chạy có thể khác mã phòng, tên mẫu và bài chia.

## Phạm vi

- Kiểm kê route trong `app` và danh sách trang đã build. Kiểm tra CSS, component và luồng tương tác dùng chung. TypeScript kiểm tra các file TS/TSX trong cấu hình dự án. Không có thay đổi Room API, Worker, dữ liệu hay luật chơi.
- Trên bản production local, `tests/mobile-pages.mjs` cuộn từng trang từ đầu đến cuối theo bước 80% màn hình, kiểm tra chiều ngang, vùng chạm, cỡ chữ nhập liệu, lỗi JavaScript và mã HTTP. Đã qua 670 lượt gồm 64 trang và 3 URL lỗi ở 320×568, 360×640, 390×844, 430×932, 844×390 cho hai ngôn ngữ. Gồm trang chủ, giới thiệu, thư viện vai, hướng dẫn, ủng hộ, vào phòng, kho ván, danh sách bộ bài, 3 bộ bài và 53 vai.
- Từ thư viện, mở rồi chuyển lần lượt qua đủ 53 lá. Kiểm tra nội dung cuộn bên trong dialog ở 320×568 và 844×390, VI/EN. Cả 212 lượt đều qua.
- Trên máy chủ dev, chạy thêm phép đo DOM tạm thời trong 29 trạng thái từ script chụp ảnh, mỗi trạng thái ở 5 kích thước và 2 ngôn ngữ. 290 lượt không ghi nhận tràn trang, nút dưới 44 px hay ô nhập chữ dưới 16 px trong bộ chọn đã đo. Kiểm tra riêng 80 lượt gồm tạo phòng, khôi phục, URL phòng thiếu quyền hoặc không tồn tại, FAQ, ủng hộ, kho và menu. Các lượt này có phần trùng nhau.
- Kiểm tra ảnh đại diện thủ công. Bộ [ảnh VI](../../../screenshots/mobile/vi/) và [ảnh EN](../../../screenshots/mobile/en/) dùng màn hình 390×844. Không phải mọi tổ hợp đều được duyệt bằng mắt.

## Các lỗi đã sửa

| Hiện tượng | Trước, 320×568 | Sau, 320×568 |
| --- | --- | --- |
| Khẩu hiệu rớt một từ xuống dòng, nút không đều | ![Trang chủ cũ](01-landing-before.png) | ![Trang chủ mới](01-landing-after.png) |
| Thanh lưu và chia bài chiếm hai hàng nút | ![Sảnh cũ](04-host-lobby-before.png) | ![Sảnh mới](04-host-lobby-after.png) |
| HUD và các tab quản trò chiếm quá nhiều chiều cao | ![Quản trò cũ](07-host-night-phase-before.png) | ![Quản trò mới](07-host-night-phase-after.png) |
| Tiêu đề thẻ bị khuất khi thẻ có focus | ![Thẻ cũ](06b-player-role-revealed-before.png) | ![Thẻ mới](06b-player-role-revealed-after.png) |

- [Liên kết chân trang](bottom-en-_how-to-play.png) từng chỉ rộng 41 px ở tiếng Anh. Đã tăng chiều rộng tối thiểu lên 44 px. [Menu ngang](landscape-vi.png) cuộn bên trong khi không đủ chiều cao.
- Chuyển từ /play#host sang /play#recover trong cùng tài liệu trước đây không mở [biểu mẫu](recovery.png). Nay theo dõi thay đổi hash và gỡ listener khi rời trang. Đã kiểm tra nút Quay lại.
- Ô lọc vai và lựa chọn chương, tốc độ Replay dùng chữ tối thiểu 1rem. Tên ghế được xuống dòng ở màn hình hẹp. Bảng và phần mô tả sự kiện vẫn cuộn riêng.
- Ở màn hình thấp đến 480 px, thanh lưu cấu hình cuộn theo trang. Màn hình dọc có khoảng trống khi cuộn tới trường đang focus.

## Bàn quản trò

Chạy `node tests/console-reach.mjs ../mob-console --narrow --all-sizes` với tình huống Tiên tri chọn ghế khả dụng cuối và xác nhận, 360×640. Mỗi trường hợp có hai lần nhấn và hai yêu cầu ghi. HUD cao khoảng 88 px, thanh thao tác khoảng 95 px.

| Số ghế | Cột | Ghế nhỏ nhất (px) | Tổng thay đổi vị trí cuộn (px) |
| --- | --- | --- | --- |
| 3 | 3 | 108 × 73 | 0 |
| 7 | 4 | 79 × 73 | 0 |
| 9 | 4 | 79 × 73 | 206 |
| 15 | 4 | 79 × 73 | 285 |
| [20](20-seats-360.png) | 4 | 79 × 73 | 848 |

Số cuộn là tổng độ dịch chuyển giữa ba lần đo trước chọn, sau phản hồi và sau xác nhận trong Playwright. Vẫn phải cuộn khi bàn đông. Không dùng số này để kết luận về thao tác vuốt thực tế.

## Chạy lại

Sau khi build, chạy máy chủ production **local** trên cổng thử nghiệm trống, đặt `WEREWOLF_TEST_URL` trỏ tới máy chủ đó và chạy `node tests/mobile-pages.mjs`. Cổng xem dev của dự án vẫn là 3100. Không chạy đồng thời hai máy chủ trên cùng cổng.

## Kết quả và giới hạn

- PASS cho 14 suite unit, TypeScript và production build với webpack. Đã chạy lại sau khi sửa hash và cỡ chữ Replay ngang.
- 19/19 suite của npm run test:e2e báo PASS trên dev local. Trong lúc pipeline chạy có hai sửa đổi cuối nêu trên. Đã chạy lại riêng tests/site.mjs cho hash, suite Replay chạy sau khi chỉnh CSS. Đã chạy lại bộ quét trang trên bản production local cuối cùng.
- Suite recovery bỏ qua kiểm tra hết hạn mã chuyển quyền do server không cấu hình TTL thử nghiệm. Chưa kiểm tra trên máy thật, bàn phím ảo, tai thỏ, trình đọc màn hình hay TV thật. Không kết luận mọi lỗi trong source đã được loại trừ. Chưa kiểm toán thủ công từng dòng backend.
