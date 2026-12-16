import { ArchiveError } from "@/lib/archive/contract";

export function archiveErrorText(error: unknown) {
  if (error instanceof ArchiveError) {
    switch (error.code) {
      case "blocked": return "Đóng tab cũ của thư viện rồi thử lại.";
      case "version": return "Cần bản WereWolf mới hơn để đọc dữ liệu này.";
      case "limit": return "Bản sao vượt giới hạn. Hãy xuất từng ván hoặc dùng file nhỏ hơn.";
      case "invalid": return "Bản sao hoặc dữ liệu nhập không hợp lệ.";
      case "corrupt": return "Bản lưu bị lỗi. Bạn có thể xóa nó trong thư viện.";
      case "stale": return "Thư viện vừa thay đổi. Hãy tải lại hoặc xem trước lại.";
    }
  }
  if (error instanceof DOMException) {
    if (error.name === "QuotaExceededError") return "Thiết bị hết dung lượng lưu trữ. Hãy sao lưu trước khi dọn thư viện.";
    if (error.name === "VersionError") return "Cần bản WereWolf mới hơn để đọc dữ liệu này.";
  }
  return "Không thể dùng bộ nhớ của thư viện. Hãy thử lại.";
}

export const archiveNameNotice = "Bỏ tên chỉ loại bỏ tên hiển thị trong danh sách ghế. Tiêu đề và nội dung ghi chép khác vẫn có thể chứa thông tin cá nhân.";
