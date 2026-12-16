# SPEC-13 · Kế hoạch kiểm chứng thực địa từ SPEC-12

**PLANNED · NOT RUN.** Chưa có thiết bị và người tham gia thực tế trong lượt nghiệm thu SPEC-12 này. Đây là danh sách ca chuyển tiếp, không thay thế SPEC-13 chính thức.

| Ca | Cách thử | Bằng chứng cần lưu |
|---|---|---|
| Quản trò mới và quen | Mỗi người điều hành bàn giả lập 7 và 20 ghế trên điện thoại; chọn Tiên tri, Phù thủy, nhiều mục tiêu, sửa kết quả, biểu quyết và Hunter. | Số chạm, quãng cuộn, thời gian nhìn màn, lỗi thao tác, vị trí họ đi tìm thông tin và lời nhận xét. |
| Điện thoại nhỏ và safe area | 360×640 CSS px trên iOS và Android thật, có thanh địa chỉ thay đổi và bàn phím ảo. Cuộn từ vai tới ghế cuối và dock; xoay ngang giữa lúc chọn. | Ảnh/video có kích thước viewport, vùng bị che, vùng chạm đo được, kết quả trước/sau xoay. |
| Chữ lớn và tên dài | 200% text trên thiết bị, hai người trùng tên và tên dài hợp lệ, VI/EN. | Ảnh ở vai, bảng ghế, dock, review; kiểm thứ tự ghế và nội dung đọc đủ. |
| Công nghệ hỗ trợ | VoiceOver và TalkBack: duyệt từ role card qua bảng ghế tới dock, chọn ghế bằng bàn phím/switch, nghe feedback mới và kết quả cũ. | Thứ tự focus, tên accessible, live announcement, cách mở/đóng disclosure, lỗi hoặc bước không tới được. |
| Mất mạng và chuyển quyền giữa lượt | Có lựa chọn cục bộ chưa ghi; tắt/bật mạng, mở hai tab, chuyển quyền sang điện thoại khác rồi quay lại tab cũ. | Không thấy phản hồi bí mật trên máy mất quyền; không ghi trùng; lựa chọn cũ không được gửi nhầm. |

Không dùng tên, ảnh màn hình hoặc token của người thật trong repository. Trước buổi thử, chuẩn bị phòng synthetic và mẫu ghi chép không chứa thông tin nhạy cảm. Chỉ cập nhật trạng thái PASS khi có bằng chứng thực tế và chủ dự án duyệt kết quả.

## Ca bổ sung từ SPEC-14B

| Ca | Cách thử | Bằng chứng cần lưu |
|---|---|---|
| Trình chiếu TV và máy chiếu | Chiếu bàn 20 ghế ở chế độ sáu ghế/trang. Thử cả Double Face, ẩn/hiện tên, lật từng lá và lật hết. Đọc từ vị trí người chơi thực tế. | Thiết bị, khoảng cách đọc, độ phân giải, tỷ lệ chữ, ghế/vai/kết quả có đọc được và điều khiển khi fullscreen bị từ chối. |
| Điện thoại và máy tính bảng thật | Kiểm tra iOS/Android dọc và ngang thấp. Lật liên tục rồi đổi trang ngay, thử cả Reduced Motion và tên dài. | Video thao tác, kích thước vùng chạm, clipping, giật hoặc chậm khi đổi trạng thái. |
| Screen reader thật | VoiceOver, TalkBack và NVDA duyệt kết quả, mở trình chiếu, thao tác lật bằng bàn phím hoặc gesture, nghe trạng thái rồi thoát về vị trí cũ. | Thứ tự focus, accessible name của ghế, số lần live announcement, focus sau khi đóng dialog và kết quả ở cả VI/EN. |

Ba ca này vẫn **NOT RUN** trên thiết bị và công nghệ hỗ trợ thật.

## Ca bổ sung từ SPEC-14C

| Ca | Cách thử | Bằng chứng cần lưu |
|---|---|---|
| Replay trên TV | Chiếu bàn 7 ghế rồi 20 ghế, ẩn tên, tua theo chương và mở chi tiết quan sát. Thử thoát fullscreen, dừng để bàn luận và đổi viewport. | Độ đọc từ vị trí ngồi, kích thước ghế, focus bằng bàn phím và khả năng đọc các nhãn “đã ghi nhận”. |
| Replay trên iOS/Android | Tua nhanh, mở ghế khi đang tự phát, chuyển app rồi quay lại, xoay ngang và bật chữ lớn. | Video thao tác, clipping, vị trí điều khiển, replay có tự chạy lại sau khi quay lại hay không. |
| Screen reader thật | Duyệt dạng danh sách bằng VoiceOver, TalkBack và NVDA. Thử điều khiển sự kiện và mở link từ Story khi tên bị ẩn. | Thứ tự focus, số thông báo giữa hai bước, tên ghế đọc được và focus trả về sau khi đóng Replay. |

Các ca SPEC-14C này vẫn **NOT RUN** trên thiết bị và công nghệ hỗ trợ thật.

## SPEC-14D — Local Archive

- NOT RUN trên thiết bị thật: Safari/iOS, Android Chrome, hồ sơ riêng tư, thiết bị dùng chung và trình đọc màn hình VoiceOver/TalkBack/NVDA.
- Kiểm luồng lưu/xem lại sau rematch và reload, thao tác file JSON giữa hai hồ sơ, hạn mức thật, xử lý upgrade khi tab cũ vẫn mở, xóa dữ liệu site và khởi động lạnh khi mất mạng.
