import type { Metadata, Viewport } from "next";
import { LanguageProvider, SkipToMain } from "@/components/Language";
import "./fonts.css";
import "./globals.css";

const title = "WereWolf — Table & Phone";
const description = "Chơi Ma Sói quanh bàn với bạn bè. Nhận vai, dùng kỹ năng và bỏ phiếu trên điện thoại.";
const shareImage = {
  url: "/og-werewolf.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "WereWolf — Table & Phone, với hình sói tru dưới trăng tròn",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://were-wolf-oo.vercel.app"),
  title,
  description,
  other: { "page-type": "software", "site-kind": "gaming" },
  openGraph: {
    title,
    description,
    locale: "vi_VN",
    type: "website",
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    images: [shareImage],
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
