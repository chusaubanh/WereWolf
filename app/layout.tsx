import type { Metadata, Viewport } from "next";
import { LanguageProvider, SkipToMain } from "@/components/Language";
import "@fontsource/be-vietnam-pro/vietnamese-400.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/vietnamese-600.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "@fontsource-variable/lora";
import "./globals.css";

const title = "WereWolf — Table & Phone";
const description = "Chơi Ma Sói quanh bàn với bạn bè. Nhận vai, dùng kỹ năng và bỏ phiếu trên điện thoại.";

export const metadata: Metadata = {
  title,
  description,
  other: { "page-type": "software", "site-kind": "gaming" },
  openGraph: {
    title,
    description,
    locale: "vi_VN",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#191411",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" data-type="software">
      <body>
        <LanguageProvider>
          <SkipToMain />
          <main id="main" className="wrap" tabIndex={-1}>{children}</main>
        </LanguageProvider>
      </body>
    </html>
  );
}
