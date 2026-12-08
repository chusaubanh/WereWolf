# WereWolf — Table & Phone

> *Đêm xuống. Đừng tin ai.*

**WereWolf** đưa trải nghiệm Ma Sói truyền thống trở lại quanh bàn — **không cần mang theo bộ bài giấy**. Mọi người ngồi cùng nhau, nhìn mặt nhau khi tranh luận và bỏ phiếu, còn phần chia vai bí mật, giữ nhịp ban đêm, đếm giờ thảo luận và nhật ký quản trò được xử lý gọn gàng ngay trên trình duyệt điện thoại.

**[Chơi ngay](https://were-wolf-oo.vercel.app/play)** · [Giới thiệu](https://were-wolf-oo.vercel.app/about) · [Thư viện 30 thẻ vai](https://were-wolf-oo.vercel.app/features) · [Hướng dẫn chơi](https://were-wolf-oo.vercel.app/how-to-play) · [Ủng hộ tác giả](https://were-wolf-oo.vercel.app/support)

![Trang chủ WereWolf — Table & Phone](screenshots/01-landing-desktop.png)

## Điểm nổi bật

- **Không cần cài app, không cần tài khoản:** Quản trò tạo phòng trong 1 chạm và chia sẻ mã phòng 4 ký tự hoặc mã QR. Bạn bè quét QR, nhập tên hiển thị và chọn ghế quanh bàn.
- **Thẻ vai bí mật chống nhìn trộm:** Mỗi người giữ lá bài riêng trên điện thoại — chỉ hiện khi **bấm giữ** (*Thả tay để úp thẻ*), tự ẩn khi chuyển tab hoặc mất tiêu điểm.
- **30 vai trò & 5 bộ bài mẫu:** Hỗ trợ từ bộ *Cổ điển*, *Nhập môn*, *Mở rộng*, *Bầy Sói mạnh*, *Có phe thứ ba* đến tự phối bài chi tiết cho **3–20 người chơi + 1 quản trò**.
- **Trợ lý Quản trò toàn diện:** Điều phối từng bước ban đêm theo thứ tự chuẩn, lưu nhật ký ván đấu riêng cho quản trò, đồng hồ thảo luận & bỏ phiếu, hoặc chế độ **Tự động dẫn trò (Guided)** khi chơi nhóm nhỏ.
- **Song ngữ Tiếng Việt & English:** Chuyển đổi ngôn ngữ tức thì ngay trên thanh tiêu đề.

## Giao diện thực tế

| Sảnh chờ Quản trò (Desktop) | Thư viện 30 thẻ vai |
| :---: | :---: |
| ![Sảnh chờ Quản trò](screenshots/04-host-lobby-desktop.png) | ![Thư viện 30 thẻ vai](screenshots/08-features-roles-desktop.png) |

| Chọn ghế quanh bàn (Mobile) | Lật xem thẻ vai bí mật (Mobile) | Bảng điều khiển Quản trò |
| :---: | :---: | :---: |
| ![Chọn ghế trên điện thoại](screenshots/05-player-seat-mobile.png) | ![Xem thẻ vai trên điện thoại](screenshots/06b-player-role-revealed-mobile.png) | ![Quản trò ban đêm](screenshots/07-host-night-phase-desktop.png) |

## Công nghệ sử dụng

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript
- **Lưu trữ trạng thái phòng:** Upstash Redis (tự động fallback bộ nhớ cục bộ khi chạy dev)
- **UI & Tiện ích:** Radix UI, Lucide Icons, Motion, `qrcode`
- **Kiểm thử:** Node `--experimental-strip-types` unit tests & Playwright E2E

## Chạy cục bộ (Local Development)

```bash
npm install
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) trên trình duyệt.

### Chạy kiểm thử

```bash
# Unit tests (luật chia vai & chế độ tự động dẫn trò)
npm test

# End-to-end tests (API phòng & giao diện Playwright, cần server đang chạy)
npm run test:e2e
```

## Ủng hộ & Ghi nhận

Nếu WereWolf đã góp phần vào một buổi chơi vui cùng bạn bè, bạn có thể ghé trang [Ủng hộ tác giả](https://were-wolf-oo.vercel.app/support) để mời tác giả một ly cà phê hoặc gửi góp ý.

Tiếng sói tru được biên tập từ bản ghi thuộc phạm vi công cộng của U.S. Fish and Wildlife Service ([Bản ghi gốc](https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg)).
