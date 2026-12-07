"use client";
import "@fontsource-variable/cinzel";
import "./landing.css";

import Link from "next/link";
import { ArrowDown, ArrowRight, Plus } from "lucide-react";
import { BrandLink } from "@/components/SeatTable";
import { WolfHowl } from "@/components/WolfHowl";
import { LanguageSwitch, useTranslate } from "@/components/Language";

const steps = [
  ["Mở bàn", "Quản trò tạo phòng. Mọi người quét QR hoặc nhập mã rồi chọn ghế."],
  ["Nhận vai bí mật", "Quản trò chọn bộ vai. Mỗi người mở lá bài riêng trên điện thoại."],
  ["Qua đêm, tranh luận, bỏ phiếu", "Quản trò dẫn từng lượt. Cả bàn nói chuyện trực tiếp và bỏ phiếu trên điện thoại."],
] as const;

const features = [
  ["Tự chỉnh bộ vai", "Thêm bớt Sói và chọn vai phe thứ ba để hợp với nhóm của bạn."],
  ["Lá bài riêng trên điện thoại", "Mỗi người chỉ mở được lá bài của mình. Quản trò xem toàn bộ vai và nhật ký ván."],
  ["Đồng hồ chung cả phòng", "Giờ thảo luận và bỏ phiếu đồng bộ trên từng máy."],
] as const;

export default function Home() {
  const t = useTranslate();
  return (
    <div className="landing">
      <section className="landing-hero" id="gioi-thieu" aria-labelledby="landing-title">
        <div className="landing-scene" aria-hidden="true" />
        <header className="landing-header">
          <nav className="landing-nav" aria-label={t("Điều hướng trang chủ")}>
            <div className="landing-nav-start">
              <a href="#gioi-thieu" className="landing-nav-link">{t("Giới thiệu")}</a>
              <a href="#chuc-nang" className="landing-nav-link">{t("Chức năng")}</a>
            </div>
            <BrandLink title="WereWolf" href="#gioi-thieu" />
            <div className="landing-nav-end">
              <a href="#cach-choi" className="landing-nav-link">{t("Hướng dẫn")}</a>
              <Link href="/support" className="landing-nav-link">{t("Ủng hộ")}</Link>
            </div>
          </nav>
          <div className="landing-sound"><WolfHowl /></div>
          <LanguageSwitch />
        </header>
        <div className="container landing-content">
          <div className="landing-intro" data-enter>
            <h1 id="landing-title">{t("Đêm xuống. Đừng tin ai.")}</h1>
            <p className="landing-description">{t("Ma Sói cho 3–20 người chơi quanh bàn. Dùng điện thoại để nhận vai, tranh luận trực tiếp với bạn bè.")}</p>
          </div>
          <div className="landing-bottom">
            <div className="landing-actions">
              <Link className="btn primary" href="/play">{t("Vào phòng")} <ArrowRight size={19} aria-hidden="true" /></Link>
              <Link className="btn" href="/play#host" scroll={false}><Plus size={19} aria-hidden="true" /> {t("Tạo phòng")}</Link>
            </div>
            <a className="landing-more" href="#cach-choi">{t("Xem cách chơi")} <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      <section className="landing-features" id="chuc-nang" aria-labelledby="features-title">
        <h2 id="features-title">{t("Chức năng")}</h2>
        <ul className="landing-feature-grid">
          {features.map(([title, description]) => (
            <li key={title}>
              <h3>{t(title)}</h3>
              <p>{t(description)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-guide" id="cach-choi" aria-labelledby="guide-title">
        <div className="landing-guide-copy">
          <h2 id="guide-title">{t("Ma Sói quanh bàn")}</h2>
          <ol className="landing-steps">
            {steps.map(([title, description]) => (
              <li key={title}>
                <h3>{t(title)}</h3>
                <p>{t(description)}</p>
              </li>
            ))}
          </ol>
        </div>
        <div className="landing-deck" aria-hidden="true" data-moment>
          <img src="/roles/guard.webp" alt="" loading="lazy" />
          <img src="/roles/wolf.webp" alt="" loading="lazy" />
          <img src="/roles/seer.webp" alt="" loading="lazy" />
        </div>
      </section>
    </div>
  );
}
