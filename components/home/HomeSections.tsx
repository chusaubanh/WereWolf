"use client";

import Link from "next/link";
import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { DECK_COLLECTIONS, DECK_IDS, type DeckId } from "@/lib/deck-collections";
import { ROLES, TEAM_LABEL, roleArt, type RoleId } from "@/lib/roles";

// Typed as RoleId[], so an unknown id fails type-checking; all of them have /roles/<id>.webp.
const DRAW_IDS: RoleId[] = ["villager", "seer", "witch", "hunter", "wolf", "guard", "cupid", "elder", "idiot"];
const FEATURED_IDS: RoleId[] = ["wolf", "seer", "witch", "hunter", "guard", "cupid"];
const ACCENT: Record<DeckId, string> = { classic: "#B98C53", expanded: "#D0777C", "double-face": "#9C86AE" };
const SEATS = [["An", false], ["Bình", false], ["Chi", false], ["Dũng", true], ["Em", false], ["Phúc", true]] as const;

const Head = ({ kicker, title, id }: { kicker: string; title: string; id: string }) =>
  <header className="home-head"><p className="home-kicker">{kicker}</p><h2 id={id}>{title}</h2></header>;

function RoleLink({ id, children }: { id: RoleId; children: string }) {
  return <Link className="landing-more" href={`/roles/${id}`}>{children} <ArrowRight size={17} aria-hidden="true" /></Link>;
}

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
    <section className="home-section home-draw" aria-labelledby="draw-title">
      <Head kicker={t("Rút bài thử")} title={t("Định mệnh của bạn là gì?")} id="draw-title" />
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
          <RoleLink id={role.id}>{t("Xem chi tiết vai")}</RoleLink>
        </> : <p>{t("Chạm vào lá bài để lật.")}</p>}
      </div>
    </section>
  );
}

export function DeckExplorer({ title = "Chọn bộ bài của bạn", kicker = "Bộ bài", initial = DECK_IDS[0], preload = false }: { title?: string; kicker?: string; initial?: DeckId; preload?: boolean }) {
  const t = useTranslate();
  const [pick, setPick] = useState<DeckId>(initial);
  const deck = DECK_COLLECTIONS[pick];
  const playable = deck.roles.length > 0; // the registry has no "released" flag; every deck with roles is playable today
  return (
    <section className="home-section home-decks" aria-labelledby="decks-title" style={{ "--accent": ACCENT[pick] } as React.CSSProperties}>
      <Head kicker={t(kicker)} title={t(title)} id="decks-title" />
      <div className="home-split">
        <div className="deck-covers" role="group" aria-label={t("Bộ bài")}>
          {DECK_IDS.map((id) => (
            <button type="button" key={id} aria-pressed={pick === id} onClick={() => setPick(id)} style={{ "--accent": ACCENT[id] } as React.CSSProperties}>
              <Image src={DECK_COLLECTIONS[id].cover ?? DECK_COLLECTIONS[id].artwork} alt="" width={420} height={630} sizes="(max-width: 800px) 30vw, 180px" quality={50} />
              <span>{pick === id ? "✓ " : ""}{t(DECK_COLLECTIONS[id].name)}</span>
            </button>
          ))}
        </div>
        <div className="deck-detail">
          <Image key={pick} className="deck-art" src={deck.artwork} alt="" width={1408} height={792} sizes="(max-width: 800px) 100vw, 55vw" quality={60} preload={preload} />
          <h3>{t(deck.name)}</h3>
          <p>{t(deck.description)}</p>
          <p className="home-faction">{deck.roles.length} {t("vai")} · {deck.minPlayers}–{deck.maxPlayers} {t("người chơi")}</p>
          <div className="home-actions">
            <Link className="btn" href={`/decks/${pick}`}>{t("Xem bộ bài")} <ArrowRight size={17} aria-hidden="true" /></Link>
            {playable
              ? <Link className="btn primary" href="/play#host" scroll={false}>{t("Chơi bộ này")}</Link>
              : <span className="home-faction">{t("Đang phát triển")}</span>}
          </div>
          <Link className="landing-more" href="/decks">{t("Xem tất cả")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}

function CharacterGallery() {
  const t = useTranslate();
  const [id, setId] = useState<RoleId>(FEATURED_IDS[0]);
  const role = ROLES[id];
  return (
    <section className="home-section home-roles" aria-labelledby="roles-title">
      <Head kicker={t("Nhân vật")} title={t("Gặp gỡ các nhân vật")} id="roles-title" />
      <div className="home-split home-split-flip">
        <div className="role-feature">
          <Image key={id} src={roleArt(id)} alt={t(role.name)} width={510} height={340} sizes="(max-width: 800px) 100vw, 55vw" />
        </div>
        <div className="deck-detail">
          <h3>{t(role.name)}</h3>
          <p className="home-faction">{t(TEAM_LABEL[role.team])}</p>
          <p>{t(role.short)}</p>
          <p><strong>{t("Năng lực nổi bật")}: </strong>{t(role.rules[0])}</p>
          <RoleLink id={id}>{t("Xem chi tiết vai")}</RoleLink>
          <Link className="landing-more" href="/features">{t("Xem tất cả nhân vật")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
      <div className="role-strip" role="group" aria-label={t("Nhân vật nổi bật")}>
        {FEATURED_IDS.map((x) => (
          <button type="button" key={x} aria-pressed={id === x} onClick={() => setId(x)}>
            <Image src={roleArt(x)} alt="" width={510} height={340} sizes="(max-width: 640px) 120px, 190px" quality={50} />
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
    <section className="home-section home-gm" aria-labelledby="gm-title">
      <Head kicker={t("Demo quản trò — dữ liệu giả lập")} title={t("Trở thành Quản trò")} id="gm-title" />
      <div className="home-split">
        <div className="role-feature"><Image src={roleArt("seer")} alt={t(ROLES.seer.name)} width={510} height={340} sizes="(max-width: 800px) 100vw, 55vw" /></div>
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
    <section className="home-section home-together" aria-labelledby="together-title">
      <div className="home-split">
        <div className="deck-detail">
          <Head kicker={t("Chơi cùng nhau")} title={t("Ma Sói quanh bàn")} id="together-title" />
          <p>{t("Quản trò gọi từng vai trên máy. Người chơi nhận vai riêng trên điện thoại, rồi nói chuyện, chỉ tay và bỏ phiếu trực tiếp với nhau.")}</p>
          <ol className="home-steps">
            <li><b>1</b> {t("Tạo phòng")}</li>
            <li><b>2</b> {t("Quét QR và nhận vai")}</li>
            <li><b>3</b> {t("Chơi cùng nhau")}</li>
          </ol>
        </div>
        <Image className="landing-photo" src="/guide/table-night.webp" width={1440} height={960} sizes="(max-width: 800px) 100vw, 55vw" alt={t("Nhóm bạn chơi Ma Sói và tranh luận quanh bàn")} />
      </div>
    </section>
  );
}

function FinalCta() {
  const t = useTranslate();
  return (
    <section className="home-section home-final" aria-labelledby="final-title">
      <h2 id="final-title">{t("Đêm nay, ai sẽ sống sót?")}</h2>
      <Link className="btn primary" href="/play#host" scroll={false}>{t("Bắt đầu ngay")} <ArrowRight size={19} aria-hidden="true" /></Link>
    </section>
  );
}

export function HomeSections() {
  return <><DrawCard /><DeckExplorer /><CharacterGallery /><SeerDemo /><PlayTogether /><FinalCta /></>;
}
