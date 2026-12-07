"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Download, MessageSquare, Star } from "lucide-react";
import { SiteFooter, SiteNav } from "@/components/SiteNav";
import "@fontsource-variable/cinzel";
import "../landing.css";
import { useTranslate } from "@/components/Language";
import "./support.css";

export default function SupportPage() {
  const t = useTranslate();

  return (
    <div className="landing">
      <SiteNav />
      <section className="support-page" aria-labelledby="support-title">
        <div className="support-copy">
          <Link href="/" className="support-return"><ArrowLeft size={17} aria-hidden="true" />{t("Về trang chủ WereWolf")}</Link>
          <h1 id="support-title">{t("Mời tác giả một ly cà phê")}</h1>
          <p>{t("Nếu WereWolf góp thêm tiếng cười cho buổi chơi, bạn có thể mời mình một ly cà phê. Cảm ơn bạn đã chơi WereWolf!")}</p>
        </div>
        <aside className="support-qr" aria-labelledby="support-qr-title">
          <h2 id="support-qr-title">{t("Quét mã VietQR")}</h2>
          <img src="/support-coffee-qr.png" width={480} height={480} alt={t("Mã VietQR để mời tác giả một ly cà phê")} />
          <a href="/support-coffee-qr.png" download="werewolf-vietqr.png" className="btn primary">
            <Download size={17} aria-hidden="true" />{t("Tải ảnh QR")}
          </a>
        </aside>
        <div className="support-actions">
          <a className="btn" href="https://github.com/chusaubanh/WereWolf">
            <Star size={18} aria-hidden="true" />{t("Thả sao trên GitHub")}<ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <a className="btn" href="https://github.com/chusaubanh/WereWolf/issues">
            <MessageSquare size={18} aria-hidden="true" />{t("Gửi góp ý")}<ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
