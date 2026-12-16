# Handoff SPEC-14D → SPEC-14E

**Baseline mã đã nghiệm thu** `1b0b114` trên nhánh `spec-14d-archive`. **Trạng thái SPEC-14D** OPEN. Xem [đặc tả Local Archive](WereWolf-SPEC-14D-The-Forgotten-Tales.md) và [báo cáo nghiệm thu, ma trận D01–D24, ảnh trước/sau](spec-14d-verification.md).

## Những gì đã bàn giao

- `/archive` là thư viện IndexedDB của hồ sơ trình duyệt hiện tại. Host và người chơi có quyền xem có thể chủ động lưu kết quả Chronicle V1 sau công bố. Lưu mặc định bỏ tên hiển thị của các ghế. Epilogue và Replay mở lại từ kho local, kể cả sau rematch. Viewer của ván đã lưu chỉ có quyền xem.
- Thư viện có tìm kiếm, lọc, sắp xếp, yêu thích và lọc riêng ván yêu thích. Thẻ dùng bìa làng ngày/đêm sẵn có. Thao tác đổi tên, xuất JSON và xóa nằm trong menu của từng thẻ.
- Save giữ đúng bản công bố trong lúc host refresh hoặc phòng rematch. `watchArchive` cập nhật khi tab khác thay đổi kho. Xóa làm mất trạng thái đã lưu và cần một thao tác lưu mới nếu người dùng muốn khôi phục. Duplicate giữ UUID cục bộ, metadata, lựa chọn tên và provenance của bản hiện có.
- Backup JSON V1 nhập qua preview và xác nhận. Thư viện hỗn hợp hiển thị số bản hỏng và yêu cầu xác nhận riêng để xuất các bản hợp lệ. Bản bị hỏng được giữ để người dùng tự quyết định xử lý. Giai đoạn chuẩn bị file xác thực lại các UUID đã duyệt để phát hiện thay đổi sau preview.

## Điểm nối và contract

| Mục đích | Điểm nối |
|---|---|
| Đọc ván đang kết thúc | `finished` đã công bố từ luồng host/player được cấp quyền. Dùng [Chronicle V1 Data Contract](spec-14a-data-contract.md) và validator trong [chronicle.ts](../lib/chronicle.ts). |
| Đọc ván lưu cục bộ | `readArchive(id)` trả `{ entry, snapshot }` đã kiểm. Kết quả `null` nghĩa là mục không có trong kho hiện tại. Xử lý riêng lỗi đọc hoặc dữ liệu hỏng. [repository.ts](../lib/archive/repository.ts) |
| Liệt kê và cập nhật | `listArchive()` trả metadata và khóa lỗi. `watchArchive(callback)` chỉ báo kho đã thay đổi. Đọc lại mục nếu cần hiển thị hoặc dựng ảnh. |
| Trình chiếu/bộ phát lại | [FinishedGame.tsx](../components/FinishedGame.tsx), [Epilogue.tsx](../components/chronicle/Epilogue.tsx), [Replay.tsx](../components/chronicle/Replay.tsx). Phân biệt ngữ cảnh live, bản giữ sau rematch và bản lưu local. |
| Kiểu dữ liệu kho và backup | [contract.ts](../lib/archive/contract.ts). Kho có database/schema cục bộ V1 và backup JSON V1 riêng. Payload là PublishedChronicleV1. Metadata có UUID, `gameId`, `publicRevision`, `source`, `nameMode`, title, favorite, thời điểm local và summary. |

- IndexedDB `werewolf-archive` có store `entries` cho metadata, `snapshots` cho payload và `settings` cho generation. Hai phần của bản lưu ghi cùng transaction. Index duy nhất theo `gameId`. Trạng thái thành công dựa trên transaction đã hoàn tất.
- Backup Portable V1 giới hạn 25 MiB/file, 8 MiB/snapshot, 200 mục, độ sâu 24 và một triệu nút. Chronicle V1 giới hạn 10.000 event. Các giới hạn này thuộc backup JSON. SPEC-14E cần đặt giới hạn riêng cho việc dựng ảnh.
- UUID local là khóa mở trong hồ sơ hiện tại. `gameId` định danh ván, còn `publicRevision` định danh bản công bố. Quyền dùng bản live đến từ luồng đã cấp quyền. Bản JSON nhập luôn mang `source: "imported-unverified"`, kể cả khi nhập lại một bản từng lưu trực tiếp. `saved-from-game` ghi nhận nguồn thao tác lưu ban đầu. Hai provenance này đều không phải chứng thư xác thực.
- Fixture tổng hợp dùng cho SPEC-14E nằm ở [chronicle-v1-handoff.json](fixtures/chronicle-v1-handoff.json), gồm 10 bản Published Chronicle V1 và 1 bản legacy để kiểm đường từ chối. Chỉ dùng nguồn Published V1 hợp lệ cho model xuất ảnh. Bản preview, legacy, hỏng hoặc chưa được cấp quyền không đủ điều kiện.

## Quyền riêng tư và allowlist đầu vào ảnh

| Mặc định được phép dựng | Chỉ đưa vào sau lựa chọn riêng và preview | Giữ ngoài model ảnh |
|---|---|---|
| Tên ghế trung tính, vai đã chia hoặc vai cuối có bằng chứng, phe và ghế thắng, số liệu quan sát có coverage, artwork vai/làng đã dùng trong dự án. | `roster[].displayName`, title tự đặt, lý do thắng nguyên văn và text tự do của bản công bố. Chỉ dùng các trường cần cho ảnh cụ thể. | Token, mã khôi phục, link tham gia, quyền quản trò, raw room state, dữ liệu preview và nội dung cá nhân dùng trong telemetry. |

- Seat-only chỉ loại `roster[].displayName`. Tiêu đề và nội dung text được giữ lại trong các trường khác vẫn có thể chứa thông tin cá nhân. Preset ảnh mặc định chọn trường cấu trúc, và giữ nguyên fact trong snapshot gốc.
- Giữ nhãn chưa xác minh trong cả preview và ảnh của bản `imported-unverified`. Nếu chưa ghi nhận vai hoặc diễn biến cần cho một dòng ảnh, dùng nhãn chưa rõ hoặc bỏ dòng theo quy tắc coverage.
- Dựng ảnh từ model allowlist riêng dùng artwork nội bộ. Tránh lấy ảnh chụp nguyên màn hình điều hành vì có thể chứa thông tin của phòng hoặc người chơi. Render text như chữ. Việc bỏ tên trên Shared TV chỉ áp dụng cách hiển thị trong lượt trình chiếu.

## Bằng chứng và release gate

- Build local `1b0b114` đã qua 13 suite unit, TypeScript check, production build webpack, Archive browser và **17/17 full E2E**. Browser kiểm 10 fixture công bố, từ chối legacy, thư viện 200 ván và snapshot 10.000 event.
- Đã kiểm polling sau lưu, xóa từ tab khác, duplicate giữa lựa chọn tên khác nhau, provenance nhập, quota, thiếu IndexedDB, writer chặn upgrade từ V1 lên V2 và hồ sơ Chromium cô lập. Ca backup hỗn hợp xuất 9 bản hợp lệ trong 10 bản và xác nhận bản hỏng còn nguyên trong kho.
- Đo production Chromium, JS lạnh của `/archive` tăng 452 B từ 2e2843d. Với 200 ván, p95 từ IDB mở tới thẻ đầu hiện là 58 → 75 ms qua hai lượt độc lập. Ảnh và số liệu chi tiết nằm trong [verification](spec-14d-verification.md#visual-polish-và-kiểm-định-cuối-từ-2e2843d).
- Ca trình duyệt/thiết bị thật, trình đọc màn hình, khởi động lạnh offline và adapter di chuyển dữ liệu sang schema tương lai còn PARTIAL. Xem [kế hoạch SPEC-13](spec-13-playtest-plan.md). Giữ gate Redis mixed-version/rollback của SPEC-14A. Bàn giao này xác nhận phạm vi kiểm thử local.
