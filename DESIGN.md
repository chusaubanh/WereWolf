# Ma Sói

## Hướng thiết kế

Một bộ bài suy luận quanh bàn, chơi bằng điện thoại. Trang vào phòng dùng ảnh sói dưới trăng làm nền tràn màn hình, với tiêu đề WEREWOLF và vùng biểu mẫu tối dần về bên phải. Trong ván, chữ lớn, đồng hồ và lựa chọn chiếm phần chính của màn hình. Quản trò có khu điều khiển riêng với lời gọi, số người đã gửi và danh sách vai.

## Màu và chữ

| Vai trò | Màu |
| --- | --- |
| Nền đêm | `#191411` |
| Bề mặt đêm | `#251d18` |
| Chữ trên nền đêm | `#fff4e7` |
| Bề mặt giấy | `#f3e7d5` |
| Chữ trên giấy | `#2d2019` |
| Hành động trên giấy | `#90392d` |
| Đồng hồ và hành động trên nền đêm | `#efbd88` |

Dùng Lora cho tiêu đề, Be Vietnam Pro cho nội dung tiếng Việt và chữ số cùng độ rộng cho mã phòng, số ghế, đồng hồ. Vùng chạm tối thiểu 44 px. Một cụm điều khiển ưu tiên trên mỗi màn hình.

## Theo màn hình

- Trang vào phòng dùng hai tab Người chơi và Quản trò, với tên hiển thị và mã phòng được ghi nhãn. Nút loa phát một đoạn sói tru khi người dùng bấm, và âm thanh dừng khi rời trang.
- Sảnh cho xem mã phòng, ghế đã ngồi và bộ vai. Ghế trống, ghế đã có người và ghế của mình có cả chữ lẫn kiểu hiển thị riêng.
- Màn hình đang chơi chia rõ nhịp chuẩn bị, nhắm mắt, lượt đêm, bình minh, thảo luận, bỏ phiếu và kết quả. Thông tin vai chỉ xuất hiện trên máy có quyền.
- Thẻ vai dùng minh họa khắc gỗ riêng cho từng vai và mặt úp chung. Bấm giữ để xem tên, phe và kỹ năng.
- Phiếu chọn dùng ô ghế, có trạng thái đã chọn và xác nhận riêng. Danh sách công khai hiển thị tình trạng sống/chết. Nguyên nhân chết nằm trong phần riêng của quản trò.

## Chuyển động và tham chiếu

Chỉ chuyển cảnh nhẹ khi UI đổi bước. Bỏ chuyển động trang trí theo cài đặt giảm chuyển động của thiết bị. Một lượt ánh sáng trên nút ở trang vào phòng theo Magic UI. Chuyển bảng trạng thái theo Transition Panel của Motion Primitives. Tab và nhóm lựa chọn theo cấu trúc Radix của shadcn/ui.

Dùng UI/UX Pro Max để rà phân cấp, vùng chạm và thao tác bàn phím. Awesome DESIGN.md cung cấp cách mô tả hệ thống và tham chiếu sắc giấy ấm. Impeccable dùng cho lượt kiểm tra chất lượng giao diện.
