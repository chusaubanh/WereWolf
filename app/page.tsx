"use client";
import "@fontsource-variable/cinzel";
import "./landing.css";

import Link from "next/link";
import { ArrowDown, ArrowRight, Plus } from "lucide-react";
import { Brand } from "@/components/SeatTable";
import { useTranslate } from "@/components/Language";

const steps = [
  ["Mở bàn", "Quản trò tạo phòng. Mọi người quét QR hoặc nhập mã rồi chọn ghế."],
  ["Nhận vai bí mật", "Quản trò chọn bộ vai. Mỗi người mở lá bài riêng trên điện thoại."],
  ["Qua đêm, tranh luận, bỏ phiếu", "Quản trò dẫn từng lượt. Cả bàn nói chuyện trực tiếp và bỏ phiếu trên điện thoại."],
] as const;

export default function Home() {
  const t = useTranslate();
  return (
    <div className="landing">
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-scene" aria-hidden="true" />
        <Brand title="Werewolf" sub="" />
        <div className="container landing-content">
          <div className="landing-intro" data-enter>
            <h1 id="landing-title" lang="en">Werewolf</h1>
            <p className="landing-line">{t("Đêm xuống. Đừng tin ai.")}</p>
            <p className="landing-description">{t("Ma Sói cho 3–20 người chơi quanh bàn. Dùng điện thoại để nhận vai, tranh luận trực tiếp với bạn bè.")}</p>
            <div className="landing-actions">
              <Link className="btn primary" href="/play">{t("Vào phòng")} <ArrowRight size={19} aria-hidden="true" /></Link>
              <Link className="btn" href="/play#host" scroll={false}><Plus size={19} aria-hidden="true" /> {t("Tạo phòng")}</Link>
            </div>
          </div>
          <a className="landing-more" href="#cach-choi">{t("Xem cách chơi")} <ArrowDown size={17} aria-hidden="true" /></a>
        </div>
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
