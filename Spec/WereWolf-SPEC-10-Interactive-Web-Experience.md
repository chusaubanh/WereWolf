# WereWolf — SPEC-10: Interactive Web Experience
**Tài liệu giao việc cho nhân sự Design, Frontend và QA**  
**Trạng thái:** Đề xuất triển khai · UI tiếng Việt / tiếng Anh  
**Liên quan:** SPEC-08 (Deck Collection & Game Lobby), SPEC-09 (Game Master Console)  
**Phạm vi:** Website công khai, không phải hệ thống điều hành ván chơi.

> Số hóa bộ bài, không số hóa hành vi chơi. Người dùng đến để chơi Ma Sói cùng nhau ngoài đời, không phải để chơi Ma Sói online.

## 1. Đọc trước khi bắt đầu

### 1.1. Chúng ta đang làm gì?

Thiết kế lại toàn bộ khu vực giới thiệu WereWolf thành một website có cảm giác như website giới thiệu một tựa game indie, đồng bộ với bộ bài Gothic Medieval Woodcut. Người xem không chỉ đọc nội dung mà còn có thể khám phá bộ bài, lật thử lá bài, xem nhân vật và thử một thao tác quản trò.

**Kết quả mong muốn:** Người chưa biết WereWolf có thể hiểu sản phẩm trong vài giây, biết cách bắt đầu và tìm được luật của nhân vật mình quan tâm.

### 1.2. Chúng ta không làm gì?

- Không làm game Ma Sói online, không tạo chế độ không cần quản trò, không đưa Guided Mode trở lại.
- Không viết lại engine, API phòng, WebSocket, God View, Mortal View hoặc lobby trong SPEC này.
- Không tạo tài khoản, leaderboard, workshop, hệ thống quảng cáo hoặc thanh toán mới.
- Không thay đổi framework, thêm thư viện animation lớn, 3D, WebGL hoặc video nền chỉ để tạo hiệu ứng.
- Không biến mọi trang thành landing page cinematic dài và nặng. Trang tra cứu phải dễ đọc, tải nhanh.
- Không tự đặt luật, tự thêm vai hoặc quảng bá bộ bài chưa hỗ trợ như thể đã có thể chơi.

### 1.3. Chuẩn bị

1. Đọc AGENTS.md, SPEC-08, SPEC-09 và các hướng dẫn thiết kế có trong repo. Với Next.js, đọc tài liệu của phiên bản đang cài theo AGENTS.md.
2. Mở HEAD hiện tại, chạy bản dev, chụp ảnh trước khi sửa. Ghi commit/branch, route, registry, assets và các luồng create/join đang hoạt động.
3. Chạy bộ test hiện có, ghi kết quả baseline. Dùng CodeGraph/Graphify hoặc Ponytail nếu đã được cài; không bắt buộc thêm dependency.
4. Xác định tình trạng thật của SPEC-08, SPEC-09, Double Face và bộ artwork mới. Ghi rõ chức năng nào đã chơi được, chức năng nào đang phát triển.
5. Không xóa hoặc ghi đè công việc đang triển khai của nhân sự khác. Nếu source khác với tên file trong tài liệu này, dùng module tương đương ở HEAD.

**Căn cứ kỹ thuật:** ZIP 6170e1b có `app/page.tsx`, `app/landing.css`, `app/(info)/{about,features,how-to-play}/page.tsx`, `app/(info)/layout.tsx`, `components/SiteNav.tsx`, `components/InfoPages.tsx`, `app/support/page.tsx`, `app/play/page.tsx`. SPEC-08 yêu cầu registry bộ bài và trang `/decks`; bản triển khai từng được review có `lib/deck-collections.ts`. Phải xác minh lại tên và tình trạng ở HEAD hiện tại, không lấy ZIP cũ để thay thế source mới.

## 2. Tiêu chuẩn thiết kế chung

### 2.1. Art Direction

**Tên concept:** The Village After Dark — Premium Gothic Game UI.

- Medieval woodcut / copper engraving: nét khắc, hatch, bóng đổ sâu, texture tinh tế; không chuyển qua phong cách 3D bóng loáng, neon sci-fi hoặc dashboard SaaS.
- Ảnh minh họa là điểm nhấn chính. Ưu tiên key visual lớn, bố cục editorial, các nhóm nội dung có khoảng thở.
- Tiêu đề serif có cá tính; phần đọc luật, nút bấm và nhãn dùng font dễ đọc, hỗ trợ đủ dấu tiếng Việt.
- Giữ logo/wordmark của WereWolf nếu đã phù hợp. Không tự đổi tên thương hiệu.
- Mỗi bộ bài có màu nhấn, bìa và key visual riêng, nhưng vẫn cùng một thế giới hình ảnh.
- Không lạm dụng card viền bo tròn, badge, gradient, glow, icon trang trí. Chỉ dùng khi giúp hiểu thông tin.
- Giữ các trang tra cứu rõ ràng; không đặt đoạn văn dài trên vùng ảnh nhiều chi tiết.

Bảng màu định hướng (không bắt buộc đổi token hiện có nếu đã tương đương):

| Token | Giá trị đề xuất | Dùng cho |
|---|---|---|
| Obsidian | #100E0C | Nền chính |
| Charcoal | #211A16 | Bề mặt phụ |
| Antique Gold | #B98C53 | Điểm nhấn, viền, nút chính |
| Parchment | #E6D2AD | Tiêu đề, chữ sáng |
| Blood Red | #792D32 | Sắc thái Sói, không dùng làm chữ nhỏ trên nền tối |
| Mystic | #53405F | Sắc thái bộ mở rộng |

Kiểm tra tương phản thực tế trước khi chốt token. Không phân biệt phe, trạng thái hoặc lỗi chỉ bằng màu.

### 2.2. Layout và chuyển động

- Desktop: khung nội dung có chiều rộng hợp lý, hero có thể full-bleed; bố cục xen kẽ ảnh và nội dung, không chia mọi thứ thành các ô giống nhau.
- Mobile: ưu tiên thông tin và CTA, ảnh crop riêng khi cần; không nhồi lưới 5 cột. Không có cuộn ngang ngoài dải nội dung được thiết kế để cuộn.
- Motion: CSS transform/opacity, chuyển trạng thái rõ ràng, thời lượng khoảng 150–400ms cho thao tác thông thường. Chuyển ngày/đêm có thể dài hơn nếu không cản việc sử dụng.
- Tất cả tương tác dùng được bằng chạm, chuột và bàn phím. Có focus rõ ràng, vùng chạm mục tiêu khoảng 44px, trạng thái chọn có chữ hoặc icon.
- Hỗ trợ `prefers-reduced-motion`: bỏ hiệu ứng không cần thiết, không bỏ nội dung. Không cuộn cưỡng bức, không khóa người xem vào animation.
- Không tự phát âm thanh; nếu giữ WolfHowl thì người dùng phải chủ động bật/tắt.

### 2.3. Đầu ra thiết kế trước khi code

Nhân sự thiết kế chuẩn bị layout desktop (1440px) và mobile (390px) cho từng loại trang; không cần vẽ lại hàng chục trang nhân vật giống nhau. Bắt buộc có mẫu: homepage, about, deck listing, deck detail, character archive, character detail, tutorial, support. Chụp cả các trạng thái tương tác chính (chưa lật/đã lật, ngày/đêm, filter rỗng, deck chưa hỗ trợ).

Nếu không có công cụ thiết kế riêng, dựng prototype bằng HTML/CSS hoặc component hiện có. Duyệt hướng hình ảnh, nội dung và khả năng sử dụng trước khi polish toàn bộ. Không lấy ảnh tham khảo trên mạng làm asset chính thức.

## 3. Navigation và sơ đồ trang

| Nhãn VI / EN | Route | Yêu cầu |
|---|---|---|
| Trang chủ / Home | `/` | Logo đưa về trang chủ |
| Thế giới / The World | `/about` | Giới thiệu thế giới và trải nghiệm chơi |
| Bộ bài / Decks | `/decks` | Thư viện bộ bài |
| Chi tiết bộ bài / Deck details | `/decks/[id]` | Một template dùng chung |
| Nhân vật / Characters | `/features` | Giữ URL cũ, thay đổi nhãn hiển thị |
| Chi tiết nhân vật / Role details | `/roles/[id]` | Một template dùng chung |
| Hướng dẫn / How to play | `/how-to-play` | Tutorial và tra cứu luật |
| Ủng hộ / Support | `/support` | Giới thiệu dự án, GitHub, VietQR |
| Chơi ngay / Play now | `/play` | Luồng create/join hiện có |

Không bắt buộc thêm route `/characters` vì `/features` đã tồn tại. Nếu đổi URL thật sự cần thiết, giữ redirect và test liên kết cũ.

Navbar thống nhất giữa các trang public; logo, trạng thái trang đang xem, menu mobile, VI/EN và nút Chơi ngay. Giữ khả năng đóng menu bằng Escape và trả focus. Footer dùng lại cùng danh sách liên kết, có GitHub và hỗ trợ. Trang chi tiết phải có breadcrumb hoặc đường quay lại thư viện; nav active theo route cha.

Không vô tình đưa navbar public nặng hiệu ứng vào God View. Kiểm tra mọi nơi đang dùng SiteNav trước khi sửa.

## 4. Trang chủ — `/`

### 4.1. Bố cục theo thứ tự cuộn

| Thứ tự | Section | Mục tiêu | Nội dung / thao tác |
|---|---|---|---|
| 01 | Enter the Village | Hiểu sản phẩm ngay | Hero, ngày/đêm, tạo phòng, vào phòng |
| 02 | Draw Your Fate | Trải nghiệm lá bài | Lật thử, thông tin vai, rút lại |
| 03 | Choose Your Deck | Khám phá phiên bản | Bìa, tên, mô tả, chọn deck, xem chi tiết |
| 04 | Meet the Characters | Giới thiệu artwork | Chọn nhân vật, xem phe và kỹ năng |
| 05 | Become the Game Master | Hiểu giá trị God View | Demo Tiên tri chọn ghế |
| 06 | Play Together | Nhấn mạnh chơi trực tiếp | Ảnh nhóm chơi và 3 bước bắt đầu |
| 07 | The Night Awaits | Chuyển đổi | CTA, footer |

Đây là thứ tự ưu tiên. Có thể kết hợp các section gần nhau nếu tránh lặp nội dung mà vẫn đủ các tương tác yêu cầu. Không tạo bảy màn hình full-height bắt buộc.

### 4.2. Hero — Enter the Village

- Key visual: ngôi làng thời trung cổ, khung cảnh ban đêm, trăng và bóng Sói. Bố cục có vùng đặt text rõ ràng, không nhúng chữ vào ảnh.
- Hai trạng thái Ngày / Đêm dùng cùng địa hình và góc nhìn. Trạng thái mặc định là Đêm, người dùng chủ động chuyển bằng nút/toggle có nhãn.
- Ngày/đêm thay đổi artwork, ánh sáng và tagline; không đổi vị trí CTA, không thay đổi luật hoặc trạng thái phòng. Không tự động chuyển sau một khoảng thời gian.
- H1 và mô tả bằng HTML thật, không phụ thuộc ảnh tải xong.

Copy đề xuất:
- Đêm: **Đêm xuống. Đừng tin ai.**
- Ngày: **Một ngôi làng. Nhiều bí mật.**
- Mô tả chung: **Chơi Ma Sói cùng bạn bè ngoài đời, không cần bộ bài vật lý.**
- CTA chính: Tạo phòng. CTA phụ: Tham gia phòng.
- Dòng hỗ trợ: Miễn phí · Không cần tài khoản · Không cần cài đặt (chỉ hiển thị nếu đúng tại HEAD).

Dùng `/play#host` và `/play` nếu luồng hiện tại vẫn hỗ trợ hai đường dẫn này. CTA hoạt động ngay, không phải lật bài hoặc xem demo trước.

**Nghiệm thu:** chuyển ngày/đêm bằng chạm và bàn phím; text rõ ở cả hai ảnh; không nhảy layout; mạng yếu vẫn bấm được CTA.

### 4.3. Draw Your Fate — Lật thử lá bài

Giao diện: mặt sau lá bài ở giữa, câu dẫn “Định mệnh của bạn là gì?”, nút “Tiết lộ thân phận”.

Luồng:
1. Mặc định hiển thị mặt sau, chưa chọn nhân vật công khai.
2. Người xem bấm lá bài hoặc nút lật.
3. Chọn ngẫu nhiên một vai từ nhóm demo đã xác định trong Role Registry (ưu tiên vai có artwork và luật đã hỗ trợ).
4. Lật bằng CSS; hiện ảnh, tên, phe và mô tả ngắn đúng registry.
5. Có nút Rút lại (trở về mặt sau hoặc rút mới có phản hồi rõ). Có link xem chi tiết vai.
6. Nếu artwork lỗi, vẫn hiện tên và mô tả, không dùng mặt sau khiến người xem tưởng chưa lật.

Không tạo phòng, không gọi API chia bài, không dùng seed của game thật, không sửa kho dữ liệu vai hoặc token. Chỉ state cục bộ. Hiển thị nhãn “Rút bài thử”.

**Nghiệm thu:** có thể thao tác nhiều lần; hai lần bấm nhanh không tạo animation chồng; chế độ reduced motion vẫn thấy kết quả.

### 4.4. Choose Your Deck

- Hiển thị Classic / Expanded và Double Face nếu được registry hoặc metadata công khai xác nhận. Các bộ chưa chơi được phải ghi rõ “Đang phát triển”, không để CTA tạo phòng.
- Bìa bộ bài theo tỷ lệ 2:3, mỗi bộ có nét riêng; khi chọn, key visual, mô tả và màu nhấn thay đổi.
- Link xem bộ bài đưa đến `/decks/[id]`; link xem tất cả đến `/decks`.
- Không hard-code số lượng nhân vật, số người chơi hoặc trạng thái hỗ trợ. Không coi preset theo số người là một bộ bài độc lập.
- The Origins / The Awakening là tên concept, không bắt buộc đổi tên hiển thị hiện hành.

**Nghiệm thu:** chọn từng deck thấy nội dung tương ứng; thông tin cùng nguồn với `/decks` và Game Settings; deck chưa hỗ trợ không dẫn đến luồng chơi không hợp lệ.

### 4.5. Meet the Characters

Một artwork lớn cùng tên, phe, mô tả ngắn và kỹ năng đặc trưng. Bên dưới hoặc bên cạnh là dải 4–6 nhân vật đại diện, ví dụ Sói, Tiên tri, Phù thủy, Thợ săn, Ma cà rồng (chỉ khi được hỗ trợ).

- Bấm thumbnail để chuyển artwork và nội dung, không reload.
- Desktop ưu tiên một khung hero nhân vật; mobile dải cuộn/chọn hoặc nút chuyển có nhãn.
- Không tải toàn bộ artwork 53 vai trên trang chủ. Số lượng vai có thể tăng; chọn các vai nổi bật bằng danh sách ID nhỏ, kiểm tra ID tồn tại.
- Có link vào chi tiết và xem toàn bộ thư viện.
- Không đưa kỹ năng khác luật chỉ vì muốn copy hấp dẫn.

### 4.6. Become the Game Master — Demo tương tác

Mục đích là giúp khách hiểu quản trò điều hành như thế nào, không phải tạo một game mini đầy đủ.

- Hiện nhãn “Demo quản trò — dữ liệu giả lập”.
- Hiện lá Tiên tri, hướng dẫn “Chạm vào một người để xem kết quả soi”.
- Có 6 ghế giả định đánh số và tên; cấu hình vai cố định, ít nhất một Sói và một người không phải Sói.
- Chạm ghế, hiện kết quả đúng với dữ liệu demo, ví dụ “Ghế 06 — Là Ma Sói”.
- Có nút Thử lại / Reset. Không cần chọn kỹ năng Soi trước.
- Dùng component hiển thị chung nếu thuận tiện, không import toàn bộ game engine hoặc state thật chỉ để chạy demo.
- Không giả mạo screenshot production: nếu SPEC-09 chưa hoàn thành, ghi demo là minh họa hướng điều hành; không tuyên bố console mới đã phát hành.

**Nghiệm thu:** bấm đúng ghế, phản hồi nhất quán, không phát sinh API hoặc token; không ảnh hưởng tới phòng đang mở ở tab khác.

### 4.7. Play Together + CTA cuối trang

Ảnh minh họa người thật tụ tập quanh bàn, điện thoại đóng vai trò lá bài. Nội dung giải thích điểm khác biệt: quản trò gọi vai, người chơi nói chuyện, chỉ tay và bỏ phiếu trực tiếp.

Ba bước: Tạo phòng → Quét QR và nhận vai → Chơi cùng nhau.

CTA cuối: “Đêm nay, ai sẽ sống sót?” và nút bắt đầu. Không bắt người dùng cuộn hết trang mới vào được phòng.

## 5. Trang Thế giới — `/about`

Mục tiêu: làm rõ WereWolf là gì, không phải giới thiệu một thế giới giả tưởng có gameplay không tồn tại.

Bố cục:
- Hero ngôi làng: một đoạn giới thiệu ngắn, nói rõ đây là trò chơi suy luận xã hội chơi trực tiếp.
- Faction Explorer: chọn Phe Dân, Phe Sói hoặc nhóm phe độc lập. Mỗi lựa chọn đổi artwork, mô tả mục tiêu và điều kiện chiến thắng.
- Ví dụ nhân vật đại diện, link đến Character Archive đã lọc theo phe nếu phù hợp.
- Giới thiệu vai trò quản trò và người chơi, ưu tiên hình thực tế hoặc screenshot đã được kiểm tra.
- Triết lý sản phẩm và CTA tạo/tham gia phòng.

**Lưu ý:** “Phe độc lập” là nhóm để trình bày, không có nghĩa tất cả vai độc lập cùng thắng. Nếu luật của một vai thay đổi theo deck, chỉ trình bày tổng quan và dẫn tới luật chi tiết theo đúng phiên bản.

**Nghiệm thu:** chuyển phe được bằng bàn phím/chạm; không còn mô tả Guided Mode như lựa chọn chơi mới; thông tin về phe có căn cứ từ registry/ruleset.

## 6. Trang Bộ bài — `/decks`

Mục tiêu: tạo cảm giác đang lựa chọn một hộp board game trong thư viện.

- Hero ngắn “Mỗi bộ bài, một đêm khác biệt”.
- Deck Explorer: bìa lớn của bộ đang chọn + tên, mô tả, số lá mỗi người, số người phù hợp, độ khó (chỉ khi có dữ liệu được duyệt).
- Danh sách các collection dùng bìa 2:3 có trạng thái chọn rõ ràng. Có thể cuộn ngang trên mobile hoặc xếp thành danh sách; không phụ thuộc hover.
- Hỗ trợ deep-link vào chi tiết bộ. Nếu số lượng bộ tăng, dùng danh sách từ registry thay vì tạo section riêng cho từng deck.

### 6.1. Chi tiết bộ bài — `/decks/[id]`

Một template cho tất cả bộ:
1. Key visual + tên + trạng thái hỗ trợ.
2. Tóm tắt cơ chế, khác biệt với bộ cơ bản.
3. Điều kiện chơi (số người, số lá/người, yêu cầu bộ gốc nếu có).
4. Danh sách nhân vật tương thích, dạng artwork card; phân biệt vai cơ bản/mở rộng khi có dữ liệu.
5. Preset gợi ý được lấy từ logic hiện tại; không tự đoán cân bằng phe.
6. Tóm tắt luật và link hướng dẫn/chi tiết vai.
7. CTA tạo phòng với bộ đã chọn nếu đã có đường truyền cấu hình an toàn.

Nếu HEAD chưa hỗ trợ truyền `deckId` từ `/play` sang lobby, ưu tiên CTA vào `/play#host` kèm hướng dẫn chọn deck. Không tự mở rộng API, bỏ validation hay tạo phòng ngay chỉ để hoàn thành nút preselect. Có thể hỗ trợ preselect bằng tham số hợp lệ nếu cơ chế hiện có đáp ứng và được test. Nếu ID không hợp lệ, trả 404 có link quay về. Deck đang phát triển chỉ có nút xem thông tin, không có CTA “Chơi deck này”.

**Nghiệm thu:** mọi deck được giới thiệu đều có trạng thái rõ ràng; bấm vào đúng chi tiết; danh mục vai và khả năng chơi không mâu thuẫn với lobby.

## 7. Trang Nhân vật — `/features`

### 7.1. Character Archive

Đây là thư viện tra cứu, không phải danh sách feature marketing.

- Header với tổng số nhân vật lấy từ registry.
- Search theo tên VI/EN, có thể tìm không dấu; filter phe, deck, và reset.
- Nếu registry có metadata dạng kỹ năng/thời điểm kích hoạt đáng tin cậy, có thể thêm filter tương ứng. Không tự tạo phân loại sai hoặc bắt buộc nhiều filter.
- Card: ảnh 2:3, tên, phe; tùy chọn ký hiệu deck nếu hữu ích. Nhấp vào card dẫn tới `/roles/[id]`.
- Lưới gợi ý desktop 4–6 cột, tablet 3–4, mobile 2; tùy viewport và độ dài tên. Giữ tỷ lệ ảnh đồng nhất.
- Hiện số kết quả, trạng thái rỗng, nút xóa bộ lọc. Không reset filter chỉ vì đổi ngôn ngữ nếu state vẫn hợp lệ.
- Lazy load hình phía dưới màn hình. Không cần virtualization, server search hoặc pagination phức tạp cho quy mô hiện tại.

Nên hỗ trợ URL filter (ví dụ `?deck=classic&faction=...`) nếu tiện tích hợp với route hiện có. Kiểm tra giá trị trước khi áp dụng, không coi query là dữ liệu đáng tin.

### 7.2. Chi tiết nhân vật — `/roles/[id]`

Bố cục: artwork lớn bên trái (desktop), phần nội dung bên phải; mobile xếp dọc. Tên VI/EN, phe, deck tương thích, mô tả ngắn, kỹ năng, điều kiện thắng và luật chi tiết.

- Kỹ năng có thể trình bày thành từng mục/accordion nếu vai có nhiều kỹ năng. Nội dung phải đọc được khi mở bằng bàn phím.
- Tương tác với các nhân vật khác chỉ hiển thị nếu có căn cứ trong dữ liệu đã duyệt. Nếu vai chưa có dữ liệu tương tác đầy đủ, không bịa luật. Có thể ẩn mục.
- Với một vai có ruleset khác nhau: ghi rõ deck/phiên bản, cho chọn phiên bản nếu thật sự có dữ liệu khác nhau. Không dùng mô tả chung làm sai luật.
- Liên kết tới vai liên quan và bộ bài.
- ID không tồn tại: 404, link về danh sách. Artwork thiếu: fallback có tên vai; không dùng card back như artwork hoàn chỉnh.

Ví dụ layout Phù thủy: tách bình cứu và bình độc, nêu giới hạn theo luật của deck, không tự gán khả năng cứu bản thân hoặc hiệu lực lên mọi mục tiêu khi chưa xác minh.

**Nghiệm thu:** toàn bộ vai có thật trong registry truy cập được; không có link hỏng; tìm kiếm VI/EN và filter kết hợp đúng; luật của trang detail không lệch so với Role Registry/God View.

## 8. Trang Hướng dẫn — `/how-to-play`

Mục tiêu: người mới có thể học cách sử dụng WereWolf; quản trò có thể tra cứu nhanh khi cần.

Tạo tutorial có hai góc nhìn Người chơi / Quản trò, dùng chung 6 mốc:

| Mốc | Người chơi | Quản trò |
|---|---|---|
| 1. Tập hợp | Quét QR, nhập tên, chọn ghế | Tạo phòng, chia sẻ mã |
| 2. Nhận thân phận | Xem lá bài bí mật | Chọn deck, vai, kiểm tra, chia bài |
| 3. Ban đêm | Nhắm mắt, thức dậy khi được gọi | Gọi vai, ghi nhận hành động |
| 4. Trời sáng | Nghe công bố và suy luận | Xử lý và công bố kết quả |
| 5. Phán quyết | Thảo luận, bỏ phiếu trực tiếp | Ghi nhận phiếu, xử lý hành quyết |
| 6. Kết thúc | Xem vai và diễn biến | Công bố kết quả, tổng kết/rematch |

- Có nút Trước/Tiếp, chỉ số bước, điều khiển chọn bước có nhãn. Chuyển góc nhìn không làm mất mốc đang xem.
- Dùng screenshot thật từ phiên bản đã chạy, không ảnh cũ còn Guided. Khi chưa có ảnh đúng, dùng minh họa được gắn nhãn, không giả làm UI production.
- Bên dưới giữ phần hướng dẫn văn bản đầy đủ, chia đề mục rõ, có anchor để tra cứu. Không giấu toàn bộ nội dung khỏi người dùng không dùng JS và trình thu thập dữ liệu.
- Đưa link luật nhân vật hoặc deck ở đúng ngữ cảnh; không cần xây dựng một trò chơi hướng dẫn đầy đủ.
- Không yêu cầu tài khoản, không cần lưu tiến độ phía server.

**Nghiệm thu:** đi hết 6 mốc ở cả hai góc nhìn; quay lại mốc trước; chuyển tab không mất nội dung; không có chỉ dẫn dùng điện thoại để bỏ phiếu/kỹ năng theo Guided.

## 9. Trang Ủng hộ — `/support`

Giữ trang đơn giản, dễ tin tưởng:
- Giới thiệu dự án indie/open-source nếu giấy phép và trạng thái repo thực tế xác nhận.
- Nội dung “Giữ ngọn lửa của ngôi làng” hoặc copy tự nhiên tương đương.
- Giữ VietQR và thông tin nhận hỗ trợ hiện tại; không đổi số tài khoản, chủ tài khoản hay payload QR nếu chưa được chủ dự án duyệt.
- Link GitHub và nơi gửi phản hồi/báo lỗi đang hoạt động.
- CTA quay lại chơi. Không thêm donation modal phức tạp, pop-up ép ủng hộ, tracker hoặc dịch vụ thanh toán mới.

**Nghiệm thu:** các nút, link và QR hiện có hoạt động; không hiển thị thông tin tài khoản khác do tự sinh.

## 10. Assets — Nhân sự thiết kế cần bàn giao gì?

| Asset | Số lượng / tỷ lệ | Yêu cầu |
|---|---|---|
| Village day + night | 2 ảnh cùng góc nhìn, 16:9 hoặc rộng hơn | Cùng cảnh, chỉ đổi không khí/ánh sáng; có khoảng trống cho text |
| Mobile crop | 2 bản nếu crop desktop không phù hợp | Không cắt điểm nhận diện chính |
| Deck cover | 1 mỗi bộ, 2:3 | Nhận diện riêng, cùng art direction |
| Deck key visual | 1 mỗi bộ, 16:9 | Dùng ở hero deck và lobby nếu đã phù hợp |
| Faction artwork | 3 ảnh hoặc tái dùng artwork hợp lệ | Dân, Sói, nhóm độc lập |
| Role artwork | 1 ảnh mỗi role ID, 2:3 | Tái sử dụng bộ mới đang sản xuất; không tạo bản khác cho mỗi trang |
| Card back | 1 thiết kế thống nhất trong demo | Không nhúng dữ liệu bí mật, không nhầm với ảnh vai thật |
| Social play image | 1 ảnh, 16:9 | Nhóm chơi trực tiếp; có quyền sử dụng |
| Screenshot sản phẩm | Host + Player, desktop/mobile cần thiết | Từ đúng bản triển khai |
| OG image | 1 ảnh mặc định 1200×630 | Dùng cho chia sẻ link |

Hướng dẫn file:
- Không nhúng chữ, tên nhân vật hoặc luật vào artwork nếu giao diện sẽ render text. Giữ VI/EN dùng chung hình.
- WebP/AVIF cho bản web; giữ master riêng nếu cần. Ảnh có kích thước và crop đúng nơi sử dụng.
- Gợi ý ngân sách: hero khoảng 250–450KB/ảnh ở desktop, cover khoảng 60–120KB, thumbnail nhỏ hơn. Đây là mục tiêu tối ưu, không được phá chất lượng chỉ để đạt số; ghi ngoại lệ khi cần.
- Tên file theo ID registry; sử dụng `public/roles/` và cấu trúc asset hiện tại nếu hợp lý. Chỉ thêm thư mục `public/decks/` hoặc `public/site/` khi thật sự cần.
- Ghi nguồn và quyền sử dụng trong bảng asset manifest. Không sao chép hình hộp, logo, sách luật hoặc artwork thương mại khi chưa có quyền.
- Bản artwork mới toàn bộ nhân vật là công việc art riêng đang thực hiện. SPEC-10 tích hợp những file đã được duyệt; nếu còn thiếu, ghi cụ thể ID, dùng fallback rõ ràng và không tuyên bố art hoàn chỉnh. Không chặn việc làm layout chỉ vì còn thiếu art, nhưng không nghiệm thu visual cuối cùng khi thiếu asset bắt buộc.

## 11. Hướng dẫn triển khai kỹ thuật — Làm ít nhưng đủ (Ponytail)

### 11.1. Dữ liệu dùng chung

| Dữ liệu | Nguồn ưu tiên | Không làm |
|---|---|---|
| Tên, phe, mô tả, luật nhân vật | Role Registry (`lib/roles.ts` và dữ liệu VI/EN) | Tạo JSON copy riêng cho website |
| Deck, vai tương thích, preset | Deck Registry và validation từ SPEC-08 | Hard-code số lượng, giả định có Double Face |
| Trạng thái hỗ trợ | Metadata public đã được kiểm chứng với chức năng thật | Suy ra khả dụng chỉ vì có ảnh bìa |
| Artwork | Hàm/đường dẫn asset hiện tại | Hai kho artwork trùng nhau |
| Copy marketing | Hệ thống dịch hiện có | Viết nội dung Việt/Anh chồng chéo |

Nếu thiếu metadata hiển thị (cover, mô tả marketing, key visual), bổ sung tối thiểu vào metadata công khai dùng chung, không tạo engine mới. Không đưa module server-only, token, state phòng, bí mật game hoặc dependency Redis vào client public. Không import dữ liệu phòng thật để tạo demo.

### 11.2. Component và route

Tái sử dụng `SiteNav`, `SiteFooter`, `Language`, `HeroWordmark`, CSS/tokens và component phù hợp ở HEAD. Có thể tách section theo nhu cầu đọc và test; tránh tạo framework page-builder, hệ thống plugin, state manager toàn cục mới.

- Nội dung tĩnh, route detail và metadata ưu tiên server render hoặc static generation nếu phù hợp với kiến trúc hiện có.
- Chỉ phần tương tác cần client state: DayNightHero, DrawCardDemo, DeckExplorer, CharacterGallery, SeerDemo, TutorialStepper. Đây là tên gợi ý, không bắt buộc tạo đúng sáu file hoặc class.
- Mỗi demo giữ state cục bộ. Không đồng bộ demo giữa các trang, không tạo endpoint chỉ để random một lá.
- Dùng CSS trước; repo baseline đã có thư viện `motion`, chỉ tái dùng nếu thực sự giúp đơn giản hơn. Không thêm animation dependency vì một hiệu ứng.
- Giới hạn CSS website theo scope public, không làm thay đổi `.btn`, `.card`, theme toàn cục của màn game ngoài ý muốn.
- Điều hướng thật dùng link; nút thao tác dùng button. Không tạo nút giả hoặc hover-only.

### 11.3. Tương thích /play và game

Kiểm tra CTA vào `/play` và `/play#host`, luồng nhập mã phòng, tạo phòng, lưu token quản trò, chọn ghế, chia vai, reconnect. Không thay đổi contract API. Nếu cần liên kết deck preselect, validate ID và giữ đường dẫn fallback.

Public site chỉ chia sẻ dữ liệu công khai. Không đọc localStorage token vì mục đích trang giới thiệu, không gửi mã phòng vào URL analytics, không để demo gọi mutate API. Nếu đang có phòng thật trong tab khác, demo không được ảnh hưởng trạng thái.

### 11.4. Performance, SEO, accessibility

- Ảnh hero đầu tiên có kích thước ổn định, ưu tiên tải hợp lý. Ảnh ngày/đêm còn lại tải sau hoặc khi cần; khi chuyển mà chưa tải xong giữ ảnh cũ hoặc fallback, không flash trắng.
- Lazy load ảnh dưới fold; không eager-load mọi nhân vật và mọi deck. Không dùng GIF/video nền nặng.
- Mỗi route có title, description, H1, OG phù hợp; link chi tiết thực sự crawl được. Giữ canonical/redirect phù hợp. Thêm detail routes vào sitemap nếu repo đang có cơ chế sitemap.
- Mỗi ảnh mang thông tin có alt có nghĩa, hình trang trí alt rỗng. Nút icon có nhãn. Kiểm tra focus, keyboard, screen reader cơ bản.
- Đo Lighthouse với production build, cấu hình mobile thống nhất, 3 lần lấy median. Mục tiêu nội bộ: LCP ≤2,5s, CLS ≤0,1; performance ≥85 và accessibility ≥95 trong môi trường đo nếu khả thi. So sánh baseline và giải trình sai lệch, không dùng điểm Lighthouse như bảo đảm trải nghiệm mọi thiết bị. Nếu có dữ liệu thực tế, theo dõi INP ≤200ms ở p75.
- Kiểm tra không có lỗi hydration, console error, request lỗi không xử lý, ảnh 404, layout ngang ngoài ý muốn.
- Test ngôn ngữ Việt/Anh: không mất dấu, không cắt nhãn khi bản dịch dài, không hiện key dịch thay vì nội dung.

## 12. Trình tự làm việc cho nhân sự

Không mở tất cả đầu việc cùng lúc rồi ghép cuối. Hoàn thành từng nhóm, review trước khi chuyển nhóm tiếp theo.

| Nhóm | Người phụ trách đề xuất | Công việc | Đầu ra |
|---|---|---|---|
| A. Audit | Frontend + QA | Baseline, registry, routes, tình trạng hỗ trợ | Bảng kiểm và ảnh trước sửa |
| B. Design system | Designer + Frontend | Art direction, nav, typography, layout, motion | 8 mẫu trang desktop/mobile, trạng thái chính |
| C. Home | Frontend | Hero, lật thử, deck, gallery, seer demo, CTA | Homepage tương tác chạy được |
| D. Trang nội dung | Frontend | About, deck list/detail, archive/detail, tutorial, support | Tất cả route + link hoạt động |
| E. Assets + copy | Designer + Content | Bìa/key visual, artwork, screenshot, dịch VI/EN | Manifest asset, copy đã duyệt |
| F. QA + polish | QA + Frontend | Test responsive, game regression, performance, accessibility | Báo cáo và screenshot sau sửa |

Một người có thể phụ trách nhiều nhóm. Không tự bổ sung scope nếu chưa hoàn thành yêu cầu bắt buộc. Nếu một tính năng phụ thuộc SPEC-08/09 chưa xong, ghi blocker và áp dụng trạng thái giới thiệu trung thực; không giả lập thành tính năng production.

## 13. Checklist nghiệm thu (Definition of Done)

### A. Nội dung và chức năng
- [ ] A01. Hero giải thích rõ WereWolf là Ma Sói chơi trực tiếp; CTA tạo/tham gia phòng hoạt động.
- [ ] A02. Toggle ngày/đêm hoạt động, cùng cảnh, không đổi vị trí CTA.
- [ ] A03. Lật bài demo, rút lại, xem chi tiết vai hoạt động; không gọi API game.
- [ ] A04. Deck Explorer chọn bộ và mở đúng chi tiết; thông tin lấy từ registry.
- [ ] A05. Character Gallery chuyển ảnh và thông tin đúng nhân vật.
- [ ] A06. Demo Tiên tri có ít nhất một kết quả Sói và một không phải Sói, reset được.
- [ ] A07. About chuyển phe, không mô tả mọi vai độc lập là cùng phe thắng.
- [ ] A08. Navbar, footer, breadcrumb và link cũ hoạt động.
- [ ] A09. `/decks/[id]`, `/roles/[id]` dùng template chung; ID sai có 404.
- [ ] A10. Archive tìm VI/EN, lọc phe/deck, reset và trạng thái không có kết quả.
- [ ] A11. Tutorial đầy đủ hai góc nhìn và 6 bước; văn bản hướng dẫn vẫn đọc được.
- [ ] A12. Support giữ GitHub/VietQR hợp lệ, không đổi thông tin nhận tiền.
- [ ] A13. Không quảng bá Guided Mode; deck chưa hỗ trợ có nhãn rõ và không tạo ván sai.

### B. Chất lượng hình ảnh và UX
- [ ] B01. Đồng bộ Gothic Woodcut, typography, spacing và asset giữa tất cả trang.
- [ ] B02. Có cover/key visual phù hợp; ảnh vai không bị kéo méo; ảnh thiếu được ghi nhận.
- [ ] B03. Visual đạt bản thiết kế đã duyệt; không chỉ thay màu nền/form cũ.
- [ ] B04. Kiểm tra 320, 390, 768, 1024, 1440px; không lỗi overflow, chữ đè nút, CTA bị che.
- [ ] B05. Tương tác bằng bàn phím/chạm/chuột, focus rõ; menu mobile đóng được.
- [ ] B06. Reduced motion hoạt động; không autoplay âm thanh, không có motion cản thao tác.
- [ ] B07. VI/EN đầy đủ trên các route và trạng thái; tương phản chữ được kiểm tra.

### C. Kỹ thuật và hồi quy
- [ ] C01. Không duplicate Role/Deck Registry; không thêm engine/state manager không cần thiết.
- [ ] C02. Demo không có request mutate phòng, không đọc token thật, không làm lộ state bí mật.
- [ ] C03. Build production thành công, không lỗi hydration hoặc console nghiêm trọng.
- [ ] C04. Test hiện có pass, hoặc ghi rõ lỗi baseline có bằng chứng; không xóa test để đạt pass.
- [ ] C05. Browser test mới bao phủ các tương tác quan trọng, route detail, invalid ID, CTA và VI/EN.
- [ ] C06. Tạo phòng → join → chọn ghế → chia bài → điều hành → tổng kết → rematch vẫn hoạt động theo phiên bản engine hiện có.
- [ ] C07. Có số đo performance trước/sau trên cùng điều kiện, asset size và giải trình nếu không đạt mục tiêu.
- [ ] C08. Có metadata và link crawl được, không ảnh 404, không link chết.

### D. Bàn giao
- [ ] D01. Danh sách file thêm/sửa/xóa và lý do; dependency mới (nếu có) phải được giải thích.
- [ ] D02. Screenshot thật desktop/mobile từng loại trang; có ảnh trạng thái tương tác, không dùng screenshot cũ.
- [ ] D03. Báo cáo test với lệnh chạy, kết quả, môi trường, commit; lỗi chưa xử lý được phân loại.
- [ ] D04. Manifest artwork và quyền sử dụng; liệt kê asset còn thiếu, trạng thái tính năng chưa hoàn tất.
- [ ] D05. Source sạch, không đóng gói `node_modules`, `.next`, `.git`, secrets hay cache; giữ lockfile, source, assets, spec và báo cáo.

**Điều kiện duyệt:** Tất cả mục chức năng và bảo toàn gameplay bắt buộc phải đạt. Visual cuối cùng phải có asset đã duyệt hoặc ngoại lệ được chủ dự án chấp thuận. Không đánh dấu hoàn thành toàn bộ SPEC nếu còn mục bắt buộc chưa kiểm chứng. Mọi test chưa chạy ghi NOT RUN, không ghi PASS.

## 14. Hướng dẫn QA thực tế

Chạy các script có ở HEAD. Baseline ZIP có `npm test`, `npm run build`, `npm run test:e2e` (bao gồm site browser test); xem package.json và hướng dẫn môi trường trước khi chạy. Không tự giả định command hoặc service đã sẵn sàng. Nếu HEAD có Cloudflare/Redis integration test, chạy phần liên quan theo tài liệu, hoặc ghi blocker.

Các kịch bản browser ưu tiên:
1. Mở trang chủ bằng điện thoại, tạo phòng mà không dùng demo; mở phòng khác bằng link tham gia.
2. Đổi ngày/đêm liên tục, lật lá bài nhiều lần, chọn các nhân vật; reload không lỗi. Kiểm tra network không có mutate game.
3. Chọn deck, mở chi tiết, mở vai từ deck, quay lại; thử ID sai; thử deck đang phát triển.
4. Tìm “tien tri”, “Tiên tri”, tên EN tương ứng; kết hợp filter; reset.
5. Mở tutorial từ navbar, chuyển góc nhìn ở bước 4, quay lại và xem hết.
6. Chạy toàn bộ trải nghiệm bằng keyboard, mobile touch, reduced motion, mạng chậm; giả lập ảnh lỗi.
7. Mở phòng đang chạy ở tab riêng, sử dụng demo public; kiểm tra phòng không thay đổi.
8. Test tạo/join/chia bài và ván Manual theo logic đã có; kiểm tra God/Mortal View không bị CSS public ảnh hưởng.
9. So sánh screenshot và performance baseline; kiểm tra ảnh tải theo nhu cầu, không tải toàn bộ 53 vai ở trang chủ.

## 15. Mẫu báo cáo bàn giao (nhân sự điền)

```text
SPEC-10 — Interactive Web Experience
Commit / branch:
Môi trường chạy:
Route đã hoàn thành:
Tương tác đã hoàn thành:
File thêm / sửa / xóa:
Module tái sử dụng:
Dependency mới (nếu có, lý do):
Assets đã hoàn thành / thiếu:
Trạng thái SPEC-08/09 phụ thuộc:
Test chạy + kết quả:
Performance trước / sau:
Screenshot desktop/mobile:
Lỗi baseline / lỗi mới:
Blocker và mục chưa đạt:
Checklist A–D (PASS / FAIL / NOT RUN):
Kết luận: Đủ / Chưa đủ điều kiện nghiệm thu
```

## 16. Chỉ thị ngắn dành cho AI Agent

Đọc SPEC-10, AGENTS.md, SPEC-08/09 và kiểm tra HEAD thực tế. Thực hiện theo từng nhóm A–F. Áp dụng Ponytail Full nếu có: tái sử dụng code, xóa phần public dư thừa khi đã xác minh caller, không xây hệ thống mới cho nhu cầu giả định. Ưu tiên trải nghiệm trò chơi, artwork và nội dung đúng hơn animation phức tạp. Không sửa game engine, không đưa Guided Mode trở lại, không giả định Double Face hoặc SPEC-09 đã hoàn tất. Bàn giao đúng checklist, screenshot, kết quả test và các giới hạn còn lại.

---

**Nguyên tắc cuối cùng:** Trang chủ tạo cảm xúc. Trang bộ bài giúp lựa chọn. Trang nhân vật giúp hiểu luật. Trang hướng dẫn giúp chơi được. Mọi đường dẫn đều dẫn về cùng trải nghiệm chơi Ma Sói trực tiếp, không tạo thêm rào cản.
