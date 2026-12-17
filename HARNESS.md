# WereWolf · Thiết kế và kiểm thử giao diện

## Bắt đầu mỗi công việc

1. Kiểm tra thư mục và nhánh bằng `git rev-parse --show-toplevel` và `git status -sb`. Khi có nhiều worktree, xác nhận file đang mở, mã nguồn đang sửa và máy chủ local cùng thuộc bản cần kiểm tra.
2. Đọc phần liên quan trong [các đặc tả WereWolf](Spec/). Với trang giới thiệu, xem [SPEC-10](Spec/WereWolf-SPEC-10-Interactive-Web-Experience.md). Với bàn chơi, xem [SPEC-12](Spec/WereWolf-SPEC-12-Game-Master-UX-Refinement.md). Quyết định về vai, phe và kết quả phải theo dữ liệu của game.
3. Khi chỉnh giao diện, xem màn hình hiện tại trước khi sửa. Mặc định giữ thiết kế đã duyệt, chỉ căn chỉnh và bổ sung hiệu ứng nhẹ. Chỉ đổi bố cục hoặc luồng thao tác khi người dùng yêu cầu.
4. Chọn skill và bài kiểm tra theo phạm vi thay đổi. Khi bàn giao, nêu rõ bản đã sửa, kết quả kiểm tra và phần còn chưa xác minh.

## Nguyên tắc khi tinh chỉnh

- Giữ bộ nhận diện Ấn Trăng, chữ WereWolf, artwork khắc gỗ, màu nền tối và điểm nhấn vàng. Dùng lại token trong [globals.css](app/globals.css) và [home.css](app/home.css). Giữ bố cục, thứ tự đọc, câu chữ và chức năng hiện có khi yêu cầu chỉ là căn chỉnh.
- So mép đầu trang, nội dung và chân trang. Kiểm tra lề an toàn, chiều rộng đoạn đọc, nhịp giữa tiêu đề và nội dung, căn icon với chữ, chiều cao các nút cùng hàng và nhãn VI/EN xuống dòng. Ưu tiên vùng chạm ít nhất 44 × 44 CSS px.
- Trang hướng dẫn giữ hai góc nhìn và sáu mốc. Đổi góc nhìn phải giữ mốc đang xem. Thử chuyển nhanh, dùng bàn phím và kiểm tra nút điều hướng trên điện thoại thấp. Giữ phần hướng dẫn đầy đủ có thể đọc khi JavaScript chưa chạy.
- Dùng phản hồi ngắn cho thay đổi trạng thái. Ưu tiên CSS, opacity và transform. Chỉ dùng hiệu ứng rê chuột trên thiết bị có con trỏ phù hợp. Tôn trọng prefers-reduced-motion, giữ focus rõ và không chặn lần nhấn tiếp theo.
- Không để chuyển động làm lộ vai, chuyển lượt, công bố kết quả hoặc thay đổi thứ tự sự kiện. Giữ các màn hình quản trò và xem lá bài đã chốt thiết kế. Khi chụp minh họa, dùng ván mẫu local, không dùng token, mã khôi phục hay lịch sử thật.

## Chọn skill theo công việc

Đọc SKILL.md của skill được chọn. Trên máy hiện tại các skill thiết kế nằm dưới `C:/Users/ADMIN/.codex/skills/`. Dùng Ponytail full từ `C:/Users/ADMIN/.agents/skills/ponytail/SKILL.md` cho công việc lập trình. Không cần chạy hết mọi skill cho mỗi thay đổi.

| Skill | Cách áp dụng cho WereWolf |
|---|---|
| [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) · ui-ux-pro-max | Đo số chạm, cuộn, khả năng chọn ghế, vào phòng, xem vai và ghi nhận quyết định. |
| [Antialgorithm](https://github.com/mankidev/antialgorithm) · antialgorithm | Khi cần ý tưởng mới, xuất phát từ lá bài, bàn chơi thật và artwork ngày đêm. |
| [Taste](https://github.com/leonxlnx/taste-skill) · design-taste-frontend | Kiểm tra trục căn, khoảng trắng và tỷ lệ nội dung giữa mobile và desktop theo thiết kế đã duyệt. |
| [Emil](https://github.com/emilkowalski/skills) · emil-design-eng | Phản hồi nút, đổi mốc, lật bài và đóng mở hộp thoại. Thử nhấn liên tục và giảm chuyển động. |
| [Impeccable](https://github.com/pbakaus/impeccable) · impeccable | Đánh giá phân cấp, độ dễ đọc, thứ tự focus và khả năng thao tác một tay. |
| [Unslop Anything](https://github.com/erkamyaman/unslop-anything) · unslop-anything | Phát hiện trang trí thừa và chi tiết lạc phong cách. Ghi nhận trước khi đổi thiết kế. |
| [Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines) · web-design-guidelines | Kiểm tra bàn phím, nhãn, ảnh, thông báo trạng thái và focus khi đóng popup. |
| [Humanizer](https://github.com/blader/humanizer) · humanizer | Biên tập tiếng Anh khi cần. Giữ thuật ngữ luật chơi và tên vai đã duyệt. |
| [Logo Design](https://github.com/kaankiziltug/logo-design-skill) · logo-design | Đối chiếu logo, favicon, icon ứng dụng và dấu hiệu nhận diện trên poster. |

Có thể tham khảo [Spacing Skill](https://github.com/buidangminh23/spacing-skill) cho nhịp chữ và vùng chạm. Kiểm tra nơi cài trước khi gọi. Khi cần đối chiếu thêm, dùng [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md) cho cách ghi quy chuẩn, [Refero](https://styles.refero.design/) cho bố cục, [shadcn/ui](https://ui.shadcn.com/) cho hành vi dialog và [Motion Primitives](https://motion-primitives.com/docs) cho chuyển trạng thái. Ưu tiên component và thư viện hiện có.

## Kiểm tra local

Chạy tại thư mục chứa package.json của bản đang sửa. Dùng cổng 3100 mặc định của dự án. Kiểm tra tiến trình cũ trước khi khởi động lại.

```powershell
npm run dev
```

Trong terminal khác, chạy các bài kiểm tra phù hợp với phạm vi thay đổi.

```powershell
$env:WEREWOLF_TEST_URL = "http://127.0.0.1:3100"
node tests/home-browser.mjs
node tests/pages-browser.mjs
node tests/card-inspection-browser.mjs
```

- Khi chạm vào bàn chơi, kiểm tra phòng, màn hình người chơi và quản trò ở 3, 7, 15, 20 ghế theo giới hạn từng bộ. Kiểm tra HUD, Action Dock, dữ liệu bí mật và tình huống mất kết nối bằng các suite tương ứng trong [package.json](package.json).
- Trước bàn giao lớn, chạy `npm test`, `npx tsc --noEmit`, `npm run build` và `npm run test:e2e` với backend thử nghiệm. Tách môi trường local khỏi production. Đối chiếu [GitHub Checks](.github/workflows/checks.yml) cho kiểm thử giới hạn và Worker.
- Dùng [Playwright](https://github.com/microsoft/playwright) ở 360×640, 390×844, 844×390, tablet và desktop. Kiểm tra VI/EN, chữ dài, zoom, focus, chế độ giảm chuyển động và tràn ngang. Khi cần đo hiệu năng, chạy [Lighthouse](https://github.com/GoogleChrome/lighthouse) riêng sau Playwright trên bản build.
- Ghi lại trang, kích thước, ngôn ngữ, cách tái hiện, ảnh trước và sau cùng kết quả thực đo. Nêu rõ các trường hợp chưa chạy, đặc biệt thiết bị thật. Không tự phát hành production.
