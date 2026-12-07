"use client";

import Link from "next/link";
import { ArrowLeft, ArrowUpRight, MessageSquare, Star } from "lucide-react";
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
        <Link href="/" className="support-return"><ArrowLeft size={17} aria-hidden="true" />{t("Về trang chủ WereWolf")}</Link>
        <h1 id="support-title">{t("Ủng hộ tác giả")}</h1>
        <p>{t("Nếu WereWolf làm buổi chơi của bạn vui hơn, hãy thả sao trên GitHub hoặc gửi góp ý cho mình.")}</p>
        <div className="support-actions">
          <a className="btn primary" href="https://github.com/chusaubanh/WereWolf">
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
