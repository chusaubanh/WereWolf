import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Ủng hộ | WereWolf — Table & Phone",
  description: "Mời tác giả một ly cà phê nếu WereWolf góp thêm tiếng cười cho buổi chơi của bạn.",
};

export default function SupportLayout({ children }: { children: ReactNode }) {
  return children;
}
