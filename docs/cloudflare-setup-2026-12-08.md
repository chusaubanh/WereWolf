# Nhật ký thiết lập Cloudflare cho WereWolf

Ngày 08/12/2026, múi giờ Việt Nam. Ứng dụng Next.js đang chạy trên Vercel ở tên miền `were-wolf-oo.vercel.app`. Project Vercel là `ma-soi`, kết nối repo `chusaubanh/WereWolf` và tự triển khai production từ nhánh `main`.

## Đã thiết lập và xác minh

| Hạng mục | Kết quả |
| --- | --- |
| Worker `werewolf-api` | Kiểm tra endpoint sức khỏe trả `ok: true`, `db: true`. [Health check REST + D1](https://werewolf-api.kumakaitoptg.workers.dev/api/health) |
| Worker `werewolf-ws` | Kiểm tra endpoint sức khỏe trả `ok: true`, `transport: websocket`. [Health check WebSocket](https://werewolf-ws.kumakaitoptg.workers.dev/api/health) |
| Vercel CLI | Cài bản `68.7.0`, xác minh đăng nhập và project liên kết. Tên miền production trỏ đúng project `ma-soi`. |
| Biến URL REST | Thêm `NEXT_PUBLIC_API_URL` với giá trị `https://werewolf-api.kumakaitoptg.workers.dev`. |
| Biến URL WebSocket | Thêm `NEXT_PUBLIC_WS_URL` với giá trị `wss://werewolf-ws.kumakaitoptg.workers.dev`. |
| Phạm vi hai biến | Xác minh cả hai có mặt ở **Production, Preview và Development** trên Vercel. |
| Mã nguồn WebSocket | Clone vào thư mục cục bộ `werewolf-ws/`, nhánh `main`, commit `be226f8`. Repo con có `worker.js`, `client.ts` và `wrangler.jsonc`. URL Git lưu sau khi clone không chứa token. |

## Trạng thái ứng dụng

Tại thời điểm ghi log, ứng dụng đang dùng **Upstash Redis** để lưu phòng và **polling** để cập nhật trạng thái. Đã thử tạo và đọc lại phòng trên production trước khi thêm các biến Cloudflare. Hai biến mới đã có trong cấu hình Vercel. Chưa có bản Next.js nào sử dụng chúng và chưa triển khai lại Worker nào trong đợt này.

- [Lớp lưu trữ của WereWolf](../lib/store.ts) dùng thao tác ghi có điều kiện để hai yêu cầu đồng thời không ghi đè cùng một trạng thái phòng. Hợp đồng REST + D1 được cung cấp chỉ có ghi thông thường và ghi lô. Ghi lô có tính nguyên tử nhưng thiếu điều kiện kiểm tra phiên bản phòng hiện tại.
- Mã Worker WebSocket bản đầu trong bản clone cục bộ đọc trường `role` cùng danh sách người chơi. Worker dùng cùng dữ liệu đó cho phản hồi HTTP và thông báo WebSocket gửi cả phòng. Mã đã clone cũng chưa kiểm tra quyền quản trò ở các lệnh bắt đầu ván và đổi pha. Kết quả này đến từ việc đọc mã nguồn. Chưa chạy thử luồng WebSocket hai người trên production.

## Việc còn lại để chuyển sang Cloudflare

1. Chốt cách lưu phòng trên D1 có xác thực và kiểm tra phiên bản khi ghi.
2. Xác thực kết nối WebSocket và phân quyền quản trò. Tách dữ liệu công khai của phòng khỏi vai, lựa chọn và thông tin riêng của từng người.
3. Sau khi hợp đồng backend đáp ứng các yêu cầu đó, nối hai Worker vào Next.js và chạy kiểm thử tạo phòng, tranh ghế, vào lại sau khi tải trang, đồng bộ hai máy và giữ bí mật vai.
4. Xác minh trên bản production mới rồi mới dọn cấu hình lưu trữ cũ.

## Cập nhật sau khi nhận bản WebSocket V2

- Đã clone repo V2 riêng tại `werewolf-ws-v2/`, nhánh `main`, commit `5b8181c`. URL Git lưu trong repo không chứa token.
- V2 dùng SQLite trong Durable Object để lưu trạng thái phòng, lọc dữ liệu vai theo kết nối và kiểm tra quyền host trước khi bắt đầu ván hoặc đổi pha. Nguồn được kiểm tra từ bản clone cục bộ.
- Đã đọc lại endpoint sức khỏe của Worker đang chạy. Worker báo hỗ trợ lọc vai và quyền host. Lần kiểm tra này chỉ xác nhận các cờ của dịch vụ.
- Việc xác thực danh tính người chơi khi vào lại phòng và tương thích với quy trình chia vai, chọn ghế và ghi trạng thái của Next.js vẫn cần kiểm thử trước khi chuyển backend.

## Tích hợp V2 cho ứng dụng Next.js

Mã tích hợp được lưu cùng repo ứng dụng. [Worker và cấu hình Wrangler](../cloudflare/werewolf-ws). Worker giữ mỗi phòng của ứng dụng trong SQLite của một Durable Object riêng. Lớp lưu trữ kiểm tra snapshot ngay trong transaction trước khi ghi và giữ thời hạn phòng 24 giờ. Next.js tiếp tục kiểm quyền quản trò và trả thông tin riêng theo người chơi.

- `NEXT_PUBLIC_WS_URL` là URL của Worker V2. `WEREWOLF_V2_SECRET` là bí mật chung giữa Worker và Vercel. Bật V2 cho ứng dụng bằng cách cấu hình bí mật ở cả hai dịch vụ.
- Kết nối WebSocket của Next.js gửi tín hiệu khi trạng thái công khai đổi. Trình duyệt tải dữ liệu qua API của WereWolf nên vai và phiếu vẫn được phân quyền như trước. Polling tiếp tục khi mất WebSocket và khi quản trò cần theo dõi số lượt gửi riêng.
- `WEREWOLF_V2_LEGACY_UNTIL` là thời điểm ISO tùy chọn cho giai đoạn chuyển tiếp. Phòng cũ vẫn có thể đọc từ Redis trong giai đoạn này. Phòng mới và mọi lượt ghi trên bản V2 đi vào Cloudflare. Sau mốc này, bản V2 ngừng đọc Redis.
- Đã chạy bộ kiểm thử tạo phòng, tranh ghế, quyền xem vai và ghi đồng thời qua Next.js nối với Wrangler local. Bài kiểm thử riêng xác nhận truy cập trực tiếp vào snapshot cần xác thực, còn WebSocket chỉ gửi tín hiệu thay đổi. [Kiểm thử Cloudflare V2](../tests/cloudflare-v2.mjs)

## Chuyển production sang V2

- Đã đăng nhập Cloudflare CLI và dùng Wrangler triển khai `werewolf-ws`, version `19163e0a-1748-4255-adb6-191b15ec8bf8`. Cấu hình triển khai giữ lịch sử migration `v2` của Durable Object hiện có.
- Đã cấu hình bí mật chung ở Cloudflare và Vercel Production. [Bản deploy Next.js `b3bc094`](https://vercel.com/kumakaitoptg-7770s-projects/ma-soi/BoTiAbVCVhMH2ZMMeoQ5hNU3edEd) tự lên qua GitHub.
- Đã tạo phòng trên production qua V2, kết nối WebSocket từ trình duyệt đang chạy trên tên miền WereWolf và thấy sảnh quản trò cập nhật khi một thiết bị vào ghế. Đọc trực tiếp snapshot qua Worker khi thiếu xác thực trả `401`.
- Một phòng thử được tạo trước khi đổi backend đã mở lại thành công sau khi chuyển sang V2. Thay đổi tiếp theo của phòng đó được lưu trên Cloudflare.
- Cửa sổ đọc phòng cũ từ Redis kết thúc lúc **13:46 ngày 09/12/2026 (giờ Việt Nam)**. Từ lúc bật V2, mọi thao tác ghi production đi vào Durable Object.
