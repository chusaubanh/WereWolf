# SPEC-10B verification — Desktop Card Inspection Visual Polish

Cập nhật: 2026-12-11.

## Trạng thái

`OPEN` — visual polish và browser regression đã pass; chưa chạy performance regression riêng.

## Thay đổi đã kiểm tra

- Modal desktop dùng card nhân vật hoàn chỉnh ở cột trái: artwork 3:2, tên vai, tên phụ, biểu tượng, phe và viền theo phe.
- Cột phải có thứ tự `Năng lực` → `Luật chi tiết` → bộ bài tương ứng → nhân vật cùng phe.
- Cột thông tin cuộn độc lập; header và footer giữ vị trí ổn định khi nội dung dài.
- Desktop dùng tỷ lệ hai cột gần 43:57; mobile giữ luồng hiển thị cũ và không bật card identity desktop.
- Chuyển Previous/Next vẫn dùng opacity/slide nhẹ; `prefers-reduced-motion` tắt animation và transition.
- Sửa focus fallback trong `RoleInspectionDialog`: không còn dùng `focus() ?? fallback` vì `focus()` trả về `void`; fallback chỉ chạy khi không tìm thấy nút điều hướng.
- Không thay đổi dữ liệu vai, artwork, routing, filter, scroll restoration hoặc gameplay.

## Kiểm thử

- `npx tsc --noEmit` — PASS.
- `npm test` — PASS.
- `npm run build` — PASS, Next.js 16.4.5, 124 static pages generated.
- `WEREWOLF_TEST_URL=http://127.0.0.1:3100 node tests/card-inspection-browser.mjs` — PASS.
- Browser smoke trên production build local tại cổng `3100`: PASS ở các viewport `1024×768`, `1280×720`, `1366×768`, `1440×900`, `1920×1080`, `390×844`.

## Screenshots

- `Spec/spec-10b-screenshots/1024x768-seer.png`
- `Spec/spec-10b-screenshots/1280x720-seer.png`
- `Spec/spec-10b-screenshots/1366x768-seer.png`
- `Spec/spec-10b-screenshots/1440x900-seer-settled.png`
- `Spec/spec-10b-screenshots/1920x1080-seer.png`
- `Spec/spec-10b-screenshots/390x844-seer-settled.png`

## Còn thiếu trước khi đóng

- Chạy performance regression riêng trên modal desktop.
- Nếu cần đóng spec hoàn toàn: kiểm tra thêm một vai có nội dung dài và một vai phe Sói/phe thứ ba bằng screenshot thực tế.
