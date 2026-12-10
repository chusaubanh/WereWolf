"use client";

import Link from "next/link";
import Image from "next/image";
import { RoleArt } from "@/components/RoleArt";
import { useRef, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { DeckExplorer } from "@/components/site/DeckExplorer";
import { MoreLink } from "@/components/site/MoreLink";
import { SectionHead } from "@/components/site/SectionHead";
import { WIDE_ART_SIZES } from "@/lib/site";
import { ROLES, TEAM_LABEL, roleArt, type RoleId } from "@/lib/roles";

// Typed as RoleId[], so an unknown id fails type-checking; all of them have /roles/<id>.webp.
const DRAW_IDS: RoleId[] = ["villager", "seer", "witch", "hunter", "wolf", "guard", "cupid", "elder", "idiot"];
const FEATURED_IDS: RoleId[] = ["wolf", "seer", "witch", "hunter", "guard", "cupid"];
const SEATS = [["An", false], ["Bình", false], ["Chi", false], ["Dũng", true], ["Em", false], ["Phúc", true]] as const;

function DrawCard() {
  const t = useTranslate();
  const [id, setId] = useState<RoleId | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [broken, setBroken] = useState(false);
  const busy = useRef(false);
  // Ignore clicks while the flip runs (rapid double-click safe).
  const lock = (act: () => void) => { if (busy.current) return; busy.current = true; act(); setTimeout(() => { busy.current = false; }, 650); };
  const draw = () => lock(() => {
    const pool = DRAW_IDS.filter((x) => x !== id);
    setId(pool[Math.floor(Math.random() * pool.length)]);
    setBroken(false);
    setRevealed(true);
  });
  const role = id && ROLES[id];

  return (
    <section className="home-section home-band home-draw" aria-labelledby="draw-title">
      <SectionHead kicker={t("Rút bài thử")} title={t("Định mệnh của bạn là gì?")} id="draw-title" />
      <button type="button" className="draw-card" data-flipped={revealed} onClick={draw}
        aria-label={t("Lật lá bài")} disabled={revealed}>
        <span className="draw-face draw-back"><img src="/roles/back.webp" alt="" width={506} height={335} loading="lazy" /></span>
        <span className="draw-face draw-front">
          {id && !broken
            ? <img src={roleArt(id)} alt="" width={510} height={340} onError={() => setBroken(true)} />
            : <strong>{role ? t(role.name) : ""}</strong>}
        </span>
      </button>
      <div className="home-actions">
        {revealed
          ? <button type="button" className="btn" onClick={() => lock(() => setRevealed(false))}><RotateCcw size={17} aria-hidden="true" /> {t("Rút lại")}</button>
          : <button type="button" className="btn primary" onClick={draw}>{t("Tiết lộ thân phận")}</button>}
      </div>
      <div className="draw-result" aria-live="polite">
        {role && revealed ? <>
          <h3>{t(role.name)}</h3>
          <p className="home-faction">{t(TEAM_LABEL[role.team])}</p>
          <p>{t(role.short)}</p>
          <MoreLink href={`/roles/${role.id}`}>{t("Xem chi tiết vai")}</MoreLink>
        </> : <p>{t("Chạm vào lá bài để lật.")}</p>}
      </div>
    </section>
  );
}

function CharacterGallery() {
  const t = useTranslate();
  const [id, setId] = useState<RoleId>(FEATURED_IDS[0]);
  const role = ROLES[id];
  return (
    <section className="home-section home-band home-roles" aria-labelledby="roles-title">
      <SectionHead kicker={t("Nhân vật")} title={t("Gặp gỡ các nhân vật")} id="roles-title" />
      <div className="home-split home-split-flip">
        <div className="role-feature">
          <RoleArt key={id} id={id} variant="hero" alt={t(role.name)} />
        </div>
        <div className="deck-detail">
          <h3>{t(role.name)}</h3>
          <p className="home-faction">{t(TEAM_LABEL[role.team])}</p>
          <p>{t(role.short)}</p>
          <p><strong>{t("Năng lực nổi bật")}: </strong>{t(role.rules[0])}</p>
          <MoreLink href={`/roles/${id}`}>{t("Xem chi tiết vai")}</MoreLink>
          <MoreLink href="/features">{t("Xem tất cả nhân vật")}</MoreLink>
        </div>
      </div>
      <div className="role-strip" role="group" aria-label={t("Nhân vật nổi bật")}>
        {FEATURED_IDS.map((x) => (
          <button type="button" key={x} aria-pressed={id === x} onClick={() => setId(x)}>
            <RoleArt id={x} variant="thumb" />
            <span>{id === x ? "✓ " : ""}{t(ROLES[x].name)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function SeerDemo() {
  const t = useTranslate();
  const [seat, setSeat] = useState<number | null>(null);
  const pad = (n: number) => String(n + 1).padStart(2, "0");
  return (
    <section className="home-section home-band home-gm" aria-labelledby="gm-title">
      <SectionHead kicker={t("Demo quản trò — dữ liệu giả lập")} title={t("Trở thành Quản trò")} id="gm-title" />
      <div className="home-split">
        <div className="role-feature"><RoleArt id="seer" variant="hero" alt={t(ROLES.seer.name)} /></div>
        <div className="deck-detail">
          <p>{t("Chạm vào một người để xem kết quả soi")}</p>
          <div className="seer-seats" role="group" aria-label={t("Ghế giả lập")}>
            {SEATS.map(([name], i) => (
              <button type="button" key={name} aria-pressed={seat === i} onClick={() => setSeat(i)}>
                <b>{pad(i)}</b> {name}{seat === i ? " ✓" : ""}
              </button>
            ))}
          </div>
          <p className="seer-result" role="status">
            {seat === null ? "" : t(SEATS[seat][1] ? `Ghế ${pad(seat)} — Là Ma Sói` : `Ghế ${pad(seat)} — Không phải Ma Sói`)}
          </p>
          <button type="button" className="btn" onClick={() => setSeat(null)}><RotateCcw size={17} aria-hidden="true" /> {t("Thử lại")}</button>
        </div>
      </div>
    </section>
  );
}

function PlayTogether() {
  const t = useTranslate();
  return (
    <section className="home-section home-band home-together" aria-labelledby="together-title">
      <div className="home-split">
        <div className="deck-detail">
          <SectionHead kicker={t("Chơi cùng nhau")} title={t("Ma Sói quanh bàn")} id="together-title" />
          <p>{t("Quản trò gọi từng vai trên máy. Người chơi nhận vai riêng trên điện thoại, rồi nói chuyện, chỉ tay và bỏ phiếu trực tiếp với nhau.")}</p>
          <ol className="home-steps">
            <li><b>1</b> {t("Tạo phòng")}</li>
            <li><b>2</b> {t("Quét QR và nhận vai")}</li>
            <li><b>3</b> {t("Chơi cùng nhau")}</li>
          </ol>
        </div>
        <Image className="landing-photo" src="/guide/table-night.webp" width={1440} height={960} sizes={WIDE_ART_SIZES} alt={t("Nhóm bạn chơi Ma Sói và tranh luận quanh bàn")} />
      </div>
    </section>
  );
}

function FinalCta() {
  const t = useTranslate();
  return (
    <section className="home-section home-band home-final" aria-labelledby="final-title">
      <h2 id="final-title">{t("Đêm nay, ai sẽ sống sót?")}</h2>
      <Link className="btn primary" href="/play#host" scroll={false}>{t("Bắt đầu ngay")} <ArrowRight size={19} aria-hidden="true" /></Link>
    </section>
  );
}

export function HomeSections() {
  return <><DrawCard /><DeckExplorer band /><CharacterGallery /><SeerDemo /><PlayTogether /><FinalCta /></>;
}
