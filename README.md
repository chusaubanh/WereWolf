# WereWolf — Table & Phone

WereWolf là web app hỗ trợ chơi Ma Sói trực tiếp cho **3–20 người chơi và một quản trò**. Điện thoại dùng để nhận lá bài bí mật, gửi lựa chọn và theo dõi đồng hồ. Cả bàn tranh luận và thuyết phục nhau ngoài đời.

**[Chơi WereWolf trên Vercel](https://were-wolf-oo.vercel.app/)**

## Mở bàn và vào phòng

1. **Quản trò** chọn **Tạo phòng**, đặt số ghế rồi gửi mã 4 ký tự hoặc QR cho cả bàn. Ai cũng có thể tạo phòng bằng trình duyệt, không cần tài khoản.
2. **Người chơi** nhập tên và mã phòng hoặc quét QR, rồi chọn ghế tương ứng với chỗ ngồi. Nút **VI / EN** đổi ngôn ngữ riêng trên từng máy.
3. **Quản trò** chọn một bộ mẫu hoặc mở **Tự chỉnh vai** để tăng giảm số Sói, thêm vai phe thứ ba và cân đối số lá. Khi bộ vai hợp lệ, chọn **Chia vai ngẫu nhiên**.
4. **Người chơi** bấm giữ lá bài trên điện thoại để xem vai của mình.

Mỗi phòng có mã và quyền quản trò riêng. Trình duyệt đã tạo phòng có thể chọn **Mở lại phòng** ở màn hình quản trò.

## Chơi một ván

### Người chơi thao tác trên điện thoại

Chế độ này dùng được khi bộ bài chỉ gồm các vai được hỗ trợ trong luồng Cổ điển.

| Giai đoạn | Cách chơi |
| --- | --- |
| Nhắm mắt | Khi quản trò bắt đầu đêm, cả bàn có 30 giây để nhắm mắt. |
| Lượt ban đêm | Quản trò đọc lời gọi, mở lượt cho người giữ vai và bấm **Tiếp** khi xong. Sói thấy lựa chọn của bầy và có thể đổi mục tiêu đến khi quản trò chốt lượt. |
| Tin buổi sáng | Cả bàn có 15 giây xem thông báo. Người chơi thấy ai đã chết, còn nguyên nhân và nhật ký chi tiết chỉ hiển thị cho quản trò. |
| Thảo luận | Cả bàn nói chuyện trực tiếp trong 3 hoặc 5 phút, theo thiết lập của quản trò. |
| Bỏ phiếu | Người còn sống có 30 giây để bỏ phiếu trên điện thoại. Hòa phiếu hoặc không có phiếu hợp lệ thì không ai bị treo. |

### Quản trò nhập kết quả

Bộ bài có vai mở rộng hoặc phe thứ ba dùng chế độ này. Người chơi vẫn nhận lá bài riêng trên điện thoại. Quản trò dẫn ván, nhập lựa chọn và xem kết quả trong app. Những vai có luật riêng cần quản trò xử lý được đánh dấu trong sổ luật.

Thư viện có **29 vai** và năm bộ mẫu **Cổ điển**, **Nhập môn**, **Mở rộng**, **Bầy Sói mạnh** và **Có phe thứ ba**. Bộ mẫu tự co giãn theo số người đã ngồi. Với bộ tự chỉnh, app điều chỉnh số Dân làng khi số người đổi và giữ các vai đặc biệt đã chọn. Luật chuẩn phù hợp với bàn từ 5 người.

## Phát triển trên máy

Dùng Node.js 24 và npm.

```bash
npm ci
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000). Chế độ phát triển có thể lưu phòng trong RAM khi chưa cấu hình Redis. Dữ liệu RAM mất khi dừng máy chủ.

| Lệnh | Mục đích |
| --- | --- |
| `npm test` | Kiểm tra bộ vai, luật đêm, quyền thao tác và các mốc giờ của ván. |
| `npm run build` | Biên dịch bản production và kiểm tra TypeScript. |
| `node tests/e2e.mjs http://localhost:3000` | Tạo phòng thử và kiểm tra tranh ghế, chia lại vai, quyền xem bài và cập nhật ván đồng thời. |

`tests/e2e.mjs` nhận URL máy chủ làm đối số và tạo phòng thử trên máy chủ đó.

## Triển khai lên Vercel

1. Import repo vào Vercel với preset **Next.js** và chọn nhánh `main` làm **Production Branch**.
2. Tạo hoặc kết nối **Upstash Redis** trong Vercel Marketplace. Kiểm tra cặp biến REST được cấp cho môi trường **Production**.
3. Deploy lại sau khi thêm biến môi trường. Sau đó, các lần push lên `main` sẽ kích hoạt production deployment khi repo đã kết nối với Vercel.
4. Mở URL production, tạo phòng thử và vào bằng một trình duyệt khác.

| Giá trị | Tên biến mặc định | Tên biến Upstash cũng được hỗ trợ |
| --- | --- | --- |
| URL Redis REST | `KV_REST_API_URL` | `UPSTASH_REDIS_REST_URL` |
| Token Redis REST | `KV_REST_API_TOKEN` | `UPSTASH_REDIS_REST_TOKEN` |

Production cần Redis để các phiên bản chạy trên Vercel đọc cùng trạng thái phòng. App giảm tần suất đọc trong lúc nhắm mắt, xem tin sáng và thảo luận. Trình duyệt chạy đồng hồ dựa trên thời điểm kết thúc do máy chủ gửi và xin trạng thái mới khi hết giờ. Theo dõi số lệnh Redis và lượt gọi hàm nếu tổ chức nhiều bàn cùng lúc.

### Tên miền

Vào **Project Settings → Domains** trên Vercel để sửa URL `.vercel.app` hoặc thêm tên miền bạn sở hữu. Với tên miền riêng, cấu hình DNS theo các bản ghi Vercel hiển thị. Quyền quản trò được lưu theo tên miền trong trình duyệt. Nếu đang có ván, dùng domain đã tạo phòng để quản trò tiếp tục điều khiển ván đó. [Hướng dẫn gắn tên miền của Vercel](https://vercel.com/docs/domains/working-with-domains/add-a-domain)

## Cấu trúc dự án

| Đường dẫn | Vai trò |
| --- | --- |
| [app/page.tsx](app/page.tsx) · [app/play](app/play) | Trang chủ, hướng dẫn nhanh và màn tạo hoặc vào phòng. |
| [app/host](app/host) · [app/p](app/p) | Giao diện riêng cho quản trò và người chơi. |
| [app/api/room](app/api/room) · [lib/store.ts](lib/store.ts) | API phòng, kiểm tra quyền và lưu trạng thái vào Redis. |
| [lib/roles.ts](lib/roles.ts) · [lib/game.ts](lib/game.ts) · [lib/guided.ts](lib/guided.ts) | Thư viện vai, luật xử lý và các giai đoạn của ván. |
| [lib/english.ts](lib/english.ts) | Bản dịch tiếng Anh của giao diện và luật. |

Phòng hết hạn sau 24 giờ kể từ lần ghi trạng thái thành công gần nhất. Mỗi thiết bị người chơi chỉ nhận vai của chính mình.

## Ủng hộ dự án

[Ủng hộ tác giả](https://were-wolf-oo.vercel.app/support) bằng cách thả sao trên GitHub hoặc gửi góp ý.

## Âm thanh

Tiếng sói tru ở màn vào phòng được biên tập từ bản ghi thuộc phạm vi công cộng của U.S. Fish and Wildlife Service. [Bản ghi gốc](https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg)
