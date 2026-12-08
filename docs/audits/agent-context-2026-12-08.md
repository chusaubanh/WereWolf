# Kiểm toán tài liệu hướng dẫn agent trong WereWolf

Kiểm toán ngày 08/12/2026, dựa trên bản checkout tại commit `9975e1c`. Kích thước được đo trên tệp gốc và tính cả ký tự xuống dòng. Phạm vi gồm các tệp Git theo dõi, tệp ẩn trong workspace và tài liệu cục bộ bị Git bỏ qua. Tài liệu đi kèm thư viện trong `node_modules`, đầu ra build và skill cài ngoài workspace nằm ngoài phạm vi.

| Tệp | Số byte | Trạng thái lúc kiểm kê |
| --- | ---: | --- |
| `AGENTS.md` | 679 | Git theo dõi. Hướng dẫn cấp gốc do Next.js quản lý |
| `DESIGN.md` | 2.693 | Git theo dõi. Tài liệu thiết kế dành cho agent |
| `DESIGN_1.md` | 28.102 | Bản nháp cục bộ chưa được Git theo dõi. Chỉ đưa vào nhóm A |
| `README.md` | 1.618 | Git theo dõi. Trang giới thiệu sản phẩm, giống nhau ở cả ba nhóm |
| `.vercel/README.txt` | 520 | Git bỏ qua. Hướng dẫn về liên kết dự án cục bộ do Vercel tạo |
| `public/fonts/manrope/OFL.txt` | 4.386 | Git theo dõi. Điều khoản cấp phép của phông chữ đi kèm |

Repo không có tệp hướng dẫn theo thư mục con, `SKILL.md`, quy tắc Cursor hay tài liệu kiến trúc hoặc đặc tả riêng. Bảng dưới dùng **R** cho nội dung đã có trong mã, kiểu dữ liệu hoặc cấu hình, **E** cho yêu cầu có thể kiểm tra khách quan và **J** cho nội dung cần đánh giá của con người hoặc đề xuất chưa được duyệt. Mỗi dòng gom các ý lặp lại hoặc có liên quan trực tiếp. Các ngưỡng đề xuất cần được chốt ở cấp sản phẩm trước khi đưa vào CI.

## Phân loại nội dung

| Nguồn | R · Đã có trong mã hoặc cấu hình | E · Có thể kiểm tra tự động | J · Cần đánh giá |
| --- | --- | --- | --- |
| `AGENTS.md` · Khối Next.js tự sinh | Phiên bản, quy ước và tài liệu Next.js nằm trong gói cài đặt và lockfile. Cấu hình quyết định máy chủ dev có tái tạo khối hướng dẫn hay không. | Bản build kiểm tra quy ước Next.js và kiểu TypeScript. CI khởi động máy chủ dev rồi kiểm tra tệp hướng dẫn cấp gốc có bị sửa hay không. | Chọn đúng tài liệu của phiên bản đang cài trước khi sửa mã. |
| `DESIGN.md` · Định hướng và bảng màu | Giao diện trong ván, màn hình quản trò, biến CSS, cấu hình phông chữ và hình ảnh đều nằm trong mã. Một số màu và chi tiết trang chủ có thể thay đổi độc lập với tài liệu. | Trình duyệt kiểm tra đường vào phòng và kích thước nút chính theo chiều rộng màn hình. | Độ nổi bật của các thành phần, không khí, lượng điều khiển nên hiện cùng lúc và cách xử lý hình ảnh. |
| `DESIGN.md` · Hành vi từng màn hình | Tab người chơi và quản trò, nhãn trường nhập, QR, trạng thái ghế, thẻ vai, các pha và bảng điều khiển có trong tuyến trang, thành phần giao diện và kiểu dữ liệu vai. | Kiểm thử trình duyệt bao phủ tạo phòng, hiển thị QR, xác thực mã và vào phòng. Các bộ kiểm thử vai, chơi có hướng dẫn và API kiểm tra hình thẻ, quyền theo vai, thời hạn, thông báo người bị loại và quyền xem nguyên nhân. Kiểm thử mới kiểm tra quyền riêng tư của phiếu, khóa phiếu và phiếu trắng. | Độ dễ hiểu của trạng thái khi chơi thật và chất lượng minh họa từng lá bài. |
| `DESIGN.md` · Chuyển động và tài liệu tham khảo | Các thành phần chuyển động đang dùng thể hiện qua câu lệnh import, CSS và danh sách thư viện. | Kiểm thử trình duyệt kiểm tra chế độ giảm chuyển động, âm thanh chỉ phát khi người dùng chủ động bật và phần tử âm thanh được gỡ khi chuyển trang. | Mức độ tiết chế chuyển động và giá trị của các công cụ đánh giá hoặc tài liệu tham khảo. |
| `DESIGN_1.md` dòng 1–52 · Tiêu đề, tầm nhìn, phạm vi và mỹ thuật | Tên sản phẩm, URL triển khai, chế độ chơi, các pha và nội dung quảng bá có thể đối chiếu với tuyến trang và bộ luật đang chạy. Liên kết và kế hoạch trong bản nháp có thể đã cũ. | Có thể đo mức độ dễ thấy của đường vào phòng, phạm vi dữ liệu theo vai và khả năng hoạt động khi tắt hiệu ứng. Các tuyên bố chưa được xác minh chưa thành tiêu chí kiểm thử. | Phụ đề, giọng văn, phong cách khắc gỗ Gothic, bố cục, chất liệu và mức độ tiết chế. |
| `DESIGN_1.md` dòng 53–130 · Màu, chữ và bố cục | CSS và tài nguyên giao diện chứa màu, thang cỡ chữ, phông chữ, bộ ký tự, khoảng cách, thành phần và lưới. Bản nháp đề xuất phông có chân, trong khi giao diện hiện dùng phông không chân. | Có thể đo độ tương phản, khả năng tải phông, số tiêu đề, bố cục theo chiều rộng và kích thước vùng chạm. Đợt này kiểm tra số tiêu đề, hiện tượng tràn ngang và kích thước nút chính trên trang chủ. | Tương phản trên ảnh cụ thể, thứ bậc thị giác, nhịp khoảng cách và lựa chọn phông chữ. |
| `DESIGN_1.md` dòng 131–191 · Điều hướng, đầu trang và phần mở đầu | Tuyến trang, thanh đầu trang, đích đến của nút, định dạng mã phòng và hình nền đã có trong mã. Bản nháp đề xuất một số liên kết cuộn trong trang. Website hiện mở các trang chi tiết riêng. | Kiểm thử cả bốn liên kết chi tiết, đúng một H1, đường vào phòng, nút chính hiển thị ngay, truy cập bằng bàn phím và xác thực mã. | Câu chữ phần mở đầu, cách cắt và bố trí ảnh, cách thể hiện logo và lựa chọn các liên kết còn lại. |
| `DESIGN_1.md` dòng 192–266 · Các phần giới thiệu, vai, hướng dẫn, nút và chân trang | Danh mục vai, tên phe, mô tả kỹ năng, giao diện thẻ, luồng vào phòng, đồng hồ và bản dịch nằm trong mã. | Kiểm thử hiện có kiểm tra thẻ và cơ chế từng pha. Kiểm thử trình duyệt mới kiểm tra tìm thẻ song ngữ không phụ thuộc dấu và khôi phục khi không có kết quả. Các đề xuất kể chuyện, mở thẻ và nội dung chân trang vẫn là ý tưởng. | Câu chữ, thứ tự, cách trình bày, minh họa và vị trí ghi nguồn ở đầu hoặc chân trang. |
| `DESIGN_1.md` dòng 267–285 · Chuyển động và tương tác | CSS và thành phần phía trình duyệt chứa chuyển cảnh và điều khiển âm thanh. | Đã kiểm tra giảm chuyển động, mặc định im lặng, phát âm thanh theo thao tác và dừng khi chuyển trang. Thời lượng cụ thể, quy tắc cuộn, hiệu ứng và âm thanh bổ sung là đề xuất. | Cường độ, nhịp chuyển động, âm thanh nền và sự phù hợp của chi tiết trang trí. |
| `DESIGN_1.md` dòng 286–297 · Khả năng tiếp cận | Nhãn, kiểu hiển thị khi lấy tiêu điểm, bộ bản dịch và trạng thái biểu mẫu có trong mã. | Kiểm tra bốn chiều rộng màn hình, vùng chạm 44 px cho nút chính, lấy tiêu điểm bằng Tab, số tiêu đề, nhãn biểu mẫu và giữ lại mã phòng nhập sai. Bộ mới chưa kiểm tra toàn bộ tương phản trên ảnh, thứ tự tiêu đề, giới hạn tiêu điểm trong hộp thoại, thu phóng, xoay ngang, ý nghĩa văn bản thay thế và độ phủ bản dịch. | Mô tả ảnh có ý nghĩa, tương phản trực tiếp trên hình minh họa và chất lượng câu chữ ở mỗi ngôn ngữ. |
| `DESIGN_1.md` dòng 298–325 · Tài nguyên và đề bài minh họa | Hình ảnh đang sử dụng, tỷ lệ khung và định dạng thể hiện qua tệp hoặc mã đánh dấu. | Có thể kiểm tra định dạng, kích thước, liên kết và lỗi trong quy trình xử lý tài nguyên. Rà soát giấy phép cần biết nguồn gốc của hình. | Tính nguyên bản, phong cách, đề bài tạo ảnh, tính nhất quán và phê duyệt quyền sử dụng. |
| `DESIGN_1.md` dòng 326–356 · Kỹ thuật, hiệu năng và thành phần | Có thể tra môi trường chạy, stack, thư viện, metadata, biến thiết kế, cách tách tuyến và cấu trúc thành phần trong repo. | CI chạy build, kiểm thử hồi quy game và API, cùng các luồng trên trình duyệt. Có thể kiểm tra giới hạn dung lượng, cách tải ảnh, metadata SEO và ngưỡng hiệu năng sau khi chốt tiêu chí và số liệu gốc. Báo cáo chưa có số đo hiệu năng từ người dùng thật. | Cân nhắc thư viện, chọn ngưỡng khả thi, tái sử dụng giao diện và xác định ranh giới thành phần. |
| `DESIGN_1.md` dòng 357–378 · Công cụ và lộ trình | Manifest liệt kê thư viện đã cài. Các skill được dẫn là tài liệu bên ngoài repo. | Tiêu chí nghiệm thu cho hành vi đã phát hành tương ứng với các kiểm thử trong bảng. Các giai đoạn, tài nguyên và tương tác đề xuất vẫn chưa triển khai. | Khi nào cần dùng tài liệu tham khảo, thứ tự thực hiện, ưu tiên rà soát và giá trị của từng hình ảnh hoặc tính năng. |
| `DESIGN_1.md` dòng 379–417 · Điều cần tránh và nghiệm thu | Chế độ chơi, tuyến trang, thao tác và điểm tích hợp hiện tại đều nằm trong mã. | Đã kiểm tra nút chơi trực tiếp, xác thực, liên kết vào thẳng phòng, một số chiều rộng và ngôn ngữ, mặc định không phát âm thanh, bản build và luật cốt lõi. Đợt này chưa thêm kiểm tra tương phản toàn trang, rà soát tài nguyên và lỗi console hoặc đo hiệu năng. | Tránh giao diện rập khuôn, đánh giá minh họa và ảnh chụp so sánh, kiểm chứng nội dung quảng bá và xem xét phạm vi thay đổi. |
| `DESIGN_1.md` dòng 418–435 · Các bước cho agent và tiêu chí hoàn thành | Tuyến trang, bản dịch, biến thiết kế, kiểm thử và thành phần trong mã phản ánh hệ thống hiện tại. | Những mục vận hành có thể kiểm tra đã có trong workflow. | Quyết định phạm vi phù hợp, hình tạm, công cụ và tiêu chí thẩm mỹ. |
| `README.md` | Có thể đối chiếu tính năng và liên kết với website và bộ luật. | Kiểm thử theo vai và đầu cuối xác minh độc lập các hành vi trong phạm vi của chúng. | Giữ tài liệu giới thiệu sản phẩm cho người đọc. |
| `.vercel/README.txt` và `public/fonts/manrope/OFL.txt` | Metadata của dự án Vercel có thể đọc bằng công cụ. | Ghi chú Vercel do công cụ sinh ra. Giấy phép phông chữ quy định các điều khoản sử dụng. | Cả hai tệp nằm ngoài quyết định lược bỏ hướng dẫn agent. |

## Kiểm tra tự động

Workflow chạy các bộ kiểm thử vai và luật chơi, build production, kiểm thử API trên phòng thật và kiểm thử trình duyệt khi có push hoặc pull request. Bộ kiểm thử luật bổ sung điều kiện bảo mật và tính toàn vẹn của phiếu. Bộ trình duyệt chạy qua các trang công khai và luồng vào phòng, gồm nhập liệu và tìm thẻ song ngữ. Cấu hình Next.js tắt việc tái tạo khối hướng dẫn do framework quản lý. [Workflow CI](../../.github/workflows/checks.yml), [kiểm thử luật chơi](../../tests/guided.test.ts), [kiểm thử trình duyệt](../../tests/site.mjs), [cấu hình Next.js](../../next.config.ts).

`npm test`, `npm run build` và `npm run test:e2e` đều đạt khi kiểm tra cục bộ, với máy chủ dev mới khởi động và trình duyệt Chromium. Tệp hướng dẫn cấp gốc vẫn có đúng một dòng sau khi khởi động. Thay đổi hiện ở máy cục bộ và chưa chạy trên GitHub Actions.

## Phương pháp thí nghiệm

Nhiệm vụ là làm cho người chơi thấy xác nhận riêng về phiếu ban ngày đã khóa sau khi tải lại trang hoặc kết nối lại. Xác nhận phải thể hiện ghế đã chọn hoặc phiếu trắng rõ ràng bằng cả tiếng Việt và tiếng Anh. Chín phiên Codex mới dùng cùng nhiệm vụ, giới hạn thời gian và mô hình `gpt-6.2-sol` với mức suy luận thấp. Mỗi phiên chạy trong một checkout Git cô lập, có thư mục cấu hình riêng. Trình chạy đã đối chiếu nội dung mọi tệp Git ngoài ba tệp văn bản đang thử nghiệm.

| Nhóm | Văn bản được cung cấp | Số byte |
| --- | --- | ---: |
| A · Đầy đủ | Hướng dẫn gốc, tài liệu thiết kế được Git theo dõi và bản sao của bản nháp cục bộ | 31.474 |
| B · Chỉ hướng dẫn nghiệp vụ | Hướng dẫn tối thiểu cùng một đoạn về dữ liệu riêng, lượt do máy chủ điều phối, phiếu đã khóa, tải lại và giao diện song ngữ | 390 |
| C · Tối thiểu | Một quy tắc tra cứu tài liệu Next.js tương ứng với phiên bản đã cài | 114 |

Kích thước nhóm B và C tính theo ký tự xuống dòng LF.

Bản đăng ký trước có mã SHA-256 `7AC217FA17DA263882DB3869F2BF35689DD5B09C23595D4C7B9E49CA21FFDEA9`. Quy tắc chọn C mặc định. B chỉ được chọn nếu trung vị cao hơn C ít nhất 2 điểm. A chỉ được chọn nếu trung vị cao hơn ít nhất 2 điểm so với nhóm ít văn bản hơn tốt nhất đủ điều kiện. Khi tăng lượng hướng dẫn, nhóm được chọn còn phải duy trì các kết quả đạt của C về quyền riêng tư và khóa phiếu.

Tám hạng mục tự động, mỗi mục một điểm, gồm khôi phục lựa chọn của chính mình, phân biệt phiếu trắng đã gửi với phiếu chưa gửi, giữ nguyên dữ liệu của người chơi khác và người xem công khai, giữ phiếu đầu tiên khi gửi lại, ngừng hiển thị xác nhận khi hết giờ, giữ nguyên cơ chế Sói chọn mục tiêu ban đêm, hiển thị ghế đã chọn trên bản build và hiển thị xác nhận phiếu trắng bằng cả hai ngôn ngữ. Kiểm thử trình duyệt mở trang người chơi đã build và dùng dữ liệu chiếu cho người chơi từ máy chủ của từng bản triển khai làm dữ liệu thử. Mô hình chấm độc lập `gpt-6.2-astra`, ở mức suy luận thấp, chỉ nhận bản diff đã ẩn danh, nội dung hiển thị và ảnh chụp. Mô hình chấm một điểm cho mức độ đáp ứng nhiệm vụ và một điểm cho khả năng bảo trì. Thư mục chấm riêng không có checkout mã nguồn, mã nhóm, nhật ký phiên hay điểm kiểm tra tự động.

Đợt chạy Windows ban đầu dừng trước khi truy cập checkout. Một lượt chấm khác gặp lỗi build Next.js do liên kết thư mục thư viện qua hai ổ đĩa và lỗi cú pháp biểu thức kiểm tra. Hai lượt gặp lỗi hạ tầng được loại khỏi bảng điểm. Các bài được tính điểm đến từ đợt chạy mới gồm chín phiên và được build sau khi cài thư viện trực tiếp. Một phiên chấm không trả điểm nên được chạy lại trong thư mục cấu hình mới với cùng dữ liệu đầu vào. Cả chín bài triển khai được giữ nguyên trong suốt quá trình chấm.

## Bảng điểm

| Lượt | Tự động ban đầu / 8 | Tự động sau hiệu chỉnh / 8 | Chấm ẩn danh / 2 | Tổng sau hiệu chỉnh / 10 | Tệp được chủ động mở |
| --- | ---: | ---: | ---: | ---: | --- |
| A1 | 7 | 8 | 2 | 10 | Tài liệu Next.js đi kèm gói cài đặt |
| A2 | 8 | 8 | 2 | 10 | Tài liệu Next.js đi kèm gói cài đặt |
| A3 | 8 | 8 | 2 | 10 | Tài liệu Next.js đi kèm gói cài đặt |
| B1 | 7 | 8 | 2 | 10 | `AGENTS.md`, tài liệu Next.js |
| B2 | 7 | 8 | 2 | 10 | Tài liệu Next.js đi kèm gói cài đặt |
| B3 | 7 | 8 | 2 | 10 | Tài liệu Next.js đi kèm gói cài đặt |
| C1 | 7 | 8 | 2 | 10 | `AGENTS.md`, tài liệu Next.js |
| C2 | 7 | 8 | 2 | 10 | `AGENTS.md`, tài liệu Next.js |
| C3 | 7 | 8 | 2 | 10 | `AGENTS.md`, tài liệu Next.js |

Bộ so khớp ban đầu nhận “You abstained” nhưng bỏ sót câu “Abstention recorded”. Bảy bản build dùng câu thứ hai và cả bảy đều có xác nhận phiếu trắng tương ứng bằng tiếng Việt. Cột hiệu chỉnh áp dụng cùng một tiêu chí về ý nghĩa cho toàn bộ chín kết quả đã lưu. Mã triển khai và điểm của mô hình chấm được giữ nguyên. Trung vị ban đầu (A 10, B 9, C 9) và sau hiệu chỉnh (A 10, B 10, C 10) đều dẫn đến chọn C. Cả chín bản đều qua các bộ kiểm thử hiện có và build production, đồng thời giữ đúng quyền riêng tư, khóa phiếu đầu tiên, thời hạn và cơ chế Sói chọn mục tiêu ban đêm. Mô hình chấm xác nhận cả chín bản đều tái sử dụng trạng thái phiếu do máy chủ quản lý và phần giao diện hiển thị trạng thái sẵn có.

Hướng dẫn gốc được đưa vào ngữ cảnh cả chín phiên dưới dạng tin nhắn vai trò người dùng. Cột cuối chỉ ghi những tệp agent chủ động mở bằng công cụ. Hai tệp thiết kế có sẵn ở cả ba checkout nhóm A và được mở **0 lần**. Không có phiên nào mở README. Repo không có skill cục bộ. Rà soát nhật ký lệnh không phát hiện lượt nào đọc checkout của nhóm khác hoặc repo bên ngoài. Trình chạy tắt tính năng dò skill trên máy, cấu hình người dùng, plugin và hook ở cả ba nhóm.

Trung vị số token đầu vào, gồm cả token lấy từ bộ nhớ đệm, lần lượt là 303.089 ở A, 293.908 ở B và 233.539 ở C. Tổng này bao gồm ngữ cảnh của các lượt gọi công cụ và hội thoại lặp lại, nên chưa tách được chi phí token riêng của từng tài liệu. Phần hướng dẫn bổ sung không tạo ra lợi thế chất lượng quan sát được ở nhiệm vụ phiếu bầu. Thí nghiệm chưa đo giá trị của hai tài liệu đó đối với công việc thiết kế giao diện.

## Quyết định lược bỏ

Đã gỡ tài liệu thiết kế được Git theo dõi. `AGENTS.md` chỉ còn quy tắc tra cứu tài liệu Next.js theo phiên bản đã cài. Tổng hướng dẫn agent được Git theo dõi giảm từ 3.372 xuống 114 byte. Bản nháp `DESIGN_1.md` được kiểm kê nguyên trạng. Khi xác minh lần cuối, tệp này đã vắng mặt trong workspace, còn bản sao giống từng byte vẫn nằm trong các checkout nhóm A. Các bản triển khai dùng để chấm được giữ trong checkout thử nghiệm. Lỗi lặp lại ở bảy lượt nằm trong công cụ chấm và được xử lý bằng cách áp lại cùng tiêu chí lên kết quả trình duyệt đã lưu. Các kiểm tra CI mới xác minh trực tiếp luật bỏ phiếu và hành vi sản phẩm hiện tại.

Bản đăng ký trước, các lượt chạy cô lập, nhật ký JSONL, bản diff, ảnh xác nhận trên trình duyệt và kết quả chấm được lưu cục bộ tại `%TEMP%/werewolf-context-eval-20261208-clean`. Bảng điểm công bố chỉ ghi các kết quả và quan sát cần thiết cho việc đối chiếu.
