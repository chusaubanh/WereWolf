"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Download, Gamepad2, MessageSquare } from "lucide-react";
import { SiteFooter, SiteNav } from "@/components/SiteNav";
import "../landing.css";
import "../home.css";
import { useTranslate } from "@/components/Language";
import "./support.css";

export default function SupportPage() {
  const t = useTranslate();

  return (
    <div className="landing site-home">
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
          <a className="btn" href="https://www.facebook.com/phuong.do.1309/">
            <MessageSquare size={18} aria-hidden="true" />{t("Góp ý qua Facebook")}<ArrowUpRight size={16} aria-hidden="true" />
          </a>
          <Link className="btn primary" href="/play"><Gamepad2 size={18} aria-hidden="true" />{t("Quay lại chơi")}</Link>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
