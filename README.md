# Ma Sói — Sổ tay quản trò

Web app (mở bằng điện thoại) để chơi Ma Sói ngoài đời:
- Quản trò tạo phòng → người chơi quét QR / nhập mã 4 ký tự → chọn ghế theo số quanh bàn (đánh số theo chiều kim đồng hồ).
- App đếm số người đã ngồi, đề xuất bộ vai đúng luật, chia ngẫu nhiên; mỗi người **bấm giữ** thẻ trên máy mình để xem vai.
- Máy quản trò: kịch bản gọi từng đêm, chọn mục tiêu, tự tính người chết (bảo vệ, bình cứu/độc, già làng, cặp đôi, thợ săn), bỏ phiếu ban ngày, nhật ký, luật.

**Link chơi:** https://ma-soi-gules.vercel.app — luôn tạo phòng từ link này (link dạng `ma-xxxx-...vercel.app` bị Vercel bắt đăng nhập, người chơi không vào được).

## Chơi trên điện thoại quanh bàn

Trang chủ giới thiệu cách chơi. Chọn **Vào phòng** để nhập mã hoặc **Tạo phòng** để mở màn hình quản trò.

Dùng nút **VI / EN** trên thanh tiêu đề để đổi ngôn ngữ trên máy bạn. Mỗi người có thể chọn ngôn ngữ riêng trong cùng một phòng.

Đặt tên trước khi nhập mã phòng. Khi quét QR lần đầu, app hỏi tên trước khi mở sảnh. Chọn ghế theo chiều kim đồng hồ, rồi bấm giữ để xem vai.

Quản trò chia các vai Cổ điển và bật **Người chơi thao tác trên điện thoại**. Sau khi mọi người xem vai, bấm bắt đầu để đồng hồ nhắm mắt chạy **30 giây**. Quản trò đọc lời gọi, mở lượt và bấm **Tiếp** sau khi vai vừa chơi gửi lựa chọn. Sói thấy lựa chọn của bầy trên máy và có thể đổi mục tiêu đến khi chốt lượt. Khi sáng, cả phòng có **15 giây** xem tin trước khi thảo luận tại bàn trong **3 hoặc 5 phút**. Mỗi người còn sống có **30 giây** để bỏ phiếu. Hòa phiếu hoặc không có phiếu hợp lệ thì không ai bị treo.

App chỉ công bố người chết. Nguyên nhân, lượt dùng năng lực và nhật ký được giữ trên màn hình quản trò. Các bộ có vai ngoài Cổ điển vẫn dùng chế độ quản trò nhập kết quả.

## Chạy thử trên máy
```bash
npm install
npm run dev        # http://localhost:3000 — không cần Redis, dữ liệu để trong RAM
npm test           # kiểm tra bảng chia vai + logic đêm
```

## Đưa lên Vercel
1. `npm i -g vercel` rồi `vercel login`.
2. Trong thư mục này chạy `vercel` (lần đầu tạo project) → `vercel --prod`.
3. Vào Vercel Dashboard → project → **Storage** → **Upstash for Redis** (Marketplace) → tạo database free → **Connect** vào project. Vercel tự thêm `KV_REST_API_URL` và `KV_REST_API_TOKEN`.
4. Chạy lại `vercel --prod` để nhận env. Mở link trên điện thoại.

Thiếu Redis trên production thì API báo lỗi rõ ràng (không dùng RAM vì serverless không chia sẻ bộ nhớ).

## Bộ bài & vai
5 bộ có sẵn, tự co giãn theo số người (5–20): **Cổ điển**, **Nhập môn**, **Mở rộng**, **Bầy Sói mạnh**, **Có phe thứ ba**. Quản trò chọn bộ rồi +/− thêm bớt bất kỳ vai nào trong thư viện 29 vai.

- App tự xử lý luật: Dân, Tiên tri, Bảo vệ, Phù thủy, Thợ săn, Thần tình yêu, Già làng, Kẻ khờ, Hoàng tử, Kẻ bị nguyền, Người mang gen Sói, Hội kín, Thầy đồng, Cáo, Người dắt gấu, Ma Sói, Sói nguyền, Sói con, Sói tiên tri, Tay sai, Pháp sư, Sói trắng, Kẻ chán đời, Sát nhân, Người thổi sáo.
- Quản trò tự xử lý (app nhắc luật + ghi chép): Cô bé, Tiên tri tập sự, Kẻ thế mạng, Trưởng làng.
- Không có dạng "Một đêm" (One Night) vì đó là trò khác: chỉ 1 đêm, có đổi bài, không có vòng ngày–đêm.

## Kiểm tra sau khi deploy
`node tests/e2e.mjs https://<ten-app>.vercel.app` — chạy thật với Redis: tranh ghế cùng lúc, chia vai 2 lần, mỗi máy chỉ thấy vai mình.

## Sửa luật
Mọi vai, mô tả, bảng chia theo số người, thứ tự gọi đêm và luật chung nằm ở `lib/roles.ts`. Logic tính chết/thắng ở `lib/game.ts`.

## Ghi chú
- Phòng tự xoá sau 24 giờ kể từ lần thay đổi dữ liệu gần nhất.
- Quyền quản trò lưu trong trình duyệt của máy tạo phòng (đừng xoá dữ liệu trình duyệt giữa ván). Nhật ký được lưu cả lên máy chủ lẫn trong máy.
- Người chơi chỉ nhận được vai hiện tại của mình từ máy chủ. Người hoá Sói xem lại thẻ sau khi quản trò báo.

Tiếng sói tru ở trang vào phòng được cắt và làm dịu từ [bản ghi của U.S. Fish and Wildlife Service](https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg), thuộc phạm vi công cộng.
