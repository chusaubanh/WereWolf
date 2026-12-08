"use client";
import "./landing.css";

import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { HeroWordmark } from "@/components/HeroWordmark";
import { SiteFooter, SiteNav } from "@/components/SiteNav";
import { useTranslate } from "@/components/Language";
import { ROLE_ORDER } from "@/lib/roles";

export default function Home() {
  const t = useTranslate();
  return (
    <div className="landing">
      <section className="landing-hero" id="gioi-thieu" aria-labelledby="landing-title">
        <div className="landing-scene" aria-hidden="true" />
        <div className="blood-moon-light" aria-hidden="true" />
        <SiteNav sound />
        <div className="container landing-content">
          <div className="landing-intro" data-enter>
            <HeroWordmark headingId="landing-title" />
            <p className="landing-tagline">{t("Đêm xuống. Đừng tin ai.")}</p>
            <p className="landing-description">{t("Ma Sói cho 3–20 người. Nhận vai trên điện thoại, tranh luận quanh bàn.")}</p>
          </div>
          <div className="landing-bottom">
            <div className="landing-actions">
              <Link className="btn primary" href="/play">{t("Vào phòng")} <ArrowRight size={19} aria-hidden="true" /></Link>
              <Link className="btn" href="/play#host" scroll={false}><Plus size={19} aria-hidden="true" /> {t("Tạo phòng")}</Link>
            </div>
            <Link className="landing-more" href="/how-to-play">{t("Xem cách chơi")} <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      <section className="landing-preview landing-overview" aria-labelledby="overview-title">
        <div>
          <h2 id="overview-title">{t("Ma Sói quanh bàn")}</h2>
          <p>{t("Nhìn mặt nhau khi tranh luận. Giữ bí mật trên điện thoại khi đến lượt.")}</p>
          <Link href="/about" className="landing-more">{t("Tìm hiểu WereWolf")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <img className="landing-photo" src="/guide/table-night.webp" width={1440} height={960} alt={t("Nhóm bạn chơi Ma Sói và tranh luận quanh bàn")} loading="lazy" />
      </section>

      <section className="landing-preview landing-preview-deck" aria-labelledby="features-title">
        <div>
          <h2 id="features-title">{t("Chức năng từng lá bài")}</h2>
          <p>{t(`Xem phe, năng lực và luật của ${ROLE_ORDER.length} lá bài trước khi bắt đầu.`)}</p>
          <Link href="/features" className="landing-more">{t("Khám phá thẻ vai")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <div className="landing-deck" aria-hidden="true" data-moment>
          <img src="/roles/guard.webp" alt="" loading="lazy" />
          <img src="/roles/wolfchief.webp" alt="" width={506} height={335} loading="lazy" />
          <img src="/roles/seer.webp" alt="" loading="lazy" />
        </div>
      </section>

      <section className="landing-preview landing-preview-guide paper" aria-labelledby="guide-title">
        <div>
          <h2 id="guide-title">{t("Từ mở bàn đến lá phiếu đầu tiên")}</h2>
          <p>{t("Tạo phòng, chia vai rồi bắt đầu đêm đầu tiên. Hướng dẫn có các bước riêng cho quản trò và người chơi.")}</p>
          <Link href="/how-to-play" className="landing-more">{t("Đọc hướng dẫn đầy đủ")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <img className="landing-screen" src="/guide/phone-vote.webp" width={603} height={1065} alt={t("Màn hình bỏ phiếu trên điện thoại trong WereWolf")} loading="lazy" />
      </section>

      <SiteFooter />
    </div>
  );
}
