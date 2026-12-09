"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Moon, Plus, Sun } from "lucide-react";
import { HeroWordmark } from "@/components/HeroWordmark";
import { SiteNav } from "@/components/SiteNav";
import { useTranslate } from "@/components/Language";

export function HomeHero() {
  const t = useTranslate();
  const [day, setDay] = useState(false);
  const [dayRequested, setDayRequested] = useState(false); // the day image is fetched only after the first toggle
  const [dayReady, setDayReady] = useState(false);
  const choose = (next: boolean) => { setDay(next); if (next) setDayRequested(true); };
  // Until the day image has decoded, the night image stays visible (no flash).
  const showDay = day && dayReady;

  return (
    <section className="home-hero" aria-labelledby="landing-title" data-mode={day ? "day" : "night"}>
      <div className="home-hero-art" aria-hidden="true">
        <img src="/site/village-night.webp" alt="" width={1672} height={941} fetchPriority="high" />
        {dayRequested && <img className="home-hero-day" data-on={showDay} src="/site/village-day.webp" alt="" width={1672} height={941}
          onLoad={() => setDayReady(true)} />}
      </div>
      <SiteNav sound />
      <div className="home-hero-content">
        <HeroWordmark headingId="landing-title" />
        {/* Both taglines share one grid cell, so the block is as tall as the longer one and nothing below moves. */}
        <p className="home-tagline">
          <span aria-hidden={day}>{t("Đêm xuống. Đừng tin ai.")}</span>
          <span aria-hidden={!day}>{t("Một ngôi làng. Nhiều bí mật.")}</span>
        </p>
        <p className="home-lede">{t("Chơi Ma Sói cùng bạn bè ngoài đời, không cần bộ bài vật lý.")}</p>
        <div className="home-actions">
          <Link className="btn primary" href="/play#host" scroll={false}><Plus size={19} aria-hidden="true" /> {t("Tạo phòng")}</Link>
          <Link className="btn" href="/play">{t("Tham gia phòng")} <ArrowRight size={19} aria-hidden="true" /></Link>
        </div>
        <p className="home-support">{t("Miễn phí · Không cần tài khoản · Không cần cài đặt")}</p>
        <div className="home-mode" role="group" aria-label={t("Chọn cảnh làng")}>
          <button type="button" aria-pressed={!day} onClick={() => choose(false)}><Moon size={17} aria-hidden="true" /> {t("Đêm")}</button>
          <button type="button" aria-pressed={day} onClick={() => choose(true)}><Sun size={17} aria-hidden="true" /> {t("Ngày")}</button>
        </div>
      </div>
    </section>
  );
}
