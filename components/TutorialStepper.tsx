"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronDown, ChevronLeft, Eye, Hand, Moon, QrCode, Sunrise, Trophy, UserRound, Vote } from "lucide-react";
import { useTranslate } from "@/components/Language";

const steps = [
  { icon: QrCode, player: "Vào phòng", host: "Tạo phòng", art: "/guide/table-night.webp",
    playerText: "Quét mã QR hoặc nhập mã phòng. Đặt tên rồi chọn ghế đúng với chỗ ngồi của bạn.",
    hostText: "Chọn số ghế, tạo phòng rồi mời mọi người quét mã QR hoặc nhập mã phòng." },
  { icon: Eye, player: "Xem vai bí mật", host: "Chia bài", art: "/guide/deck-editor-spec08.webp",
    playerText: "Che màn hình rồi nhấn giữ lá bài để xem vai. Thả tay để úp bài lại.",
    hostText: "Chọn bộ bài và các vai. Kiểm tra số lá khớp với số người đã ngồi rồi xác nhận chia bài." },
  { icon: Moon, player: "Ban đêm", host: "Ban đêm", art: "/site/village-night.webp",
    playerText: "Nhắm mắt, thức dậy khi được gọi và ra hiệu cho quản trò. Giữ kín vai của bạn.",
    hostText: "Gọi vai, ghi nhận hành động tại bàn rồi xác nhận trước khi gọi vai tiếp theo.",
    shot: ["/site/gm-seer.webp", "Màn hình quản trò đang gọi Tiên tri trong đêm"] },
  { icon: Sunrise, player: "Trời sáng", host: "Trời sáng", art: "/site/village-day.webp",
    playerText: "Mở mắt khi quản trò gọi cả làng. Lắng nghe kết quả đêm và cùng nhau tìm manh mối.",
    hostText: "Kiểm tra kết quả đêm trên máy riêng. Khi đã sẵn sàng, gọi cả làng dậy và công bố.",
    shot: ["/site/gm-night.webp", "Màn hình quản trò xem trước kết quả đêm trước khi công bố"] },
  { icon: Vote, player: "Bỏ phiếu", host: "Bỏ phiếu", art: "/guide/table-night.webp",
    playerText: "Thảo luận với cả bàn. Nếu còn sống, hãy bỏ phiếu trực tiếp theo lời quản trò.",
    hostText: "Ghi quyết định của bàn hoặc nhập số phiếu từng ghế. Xem lại trước khi công bố.",
    shot: ["/site/gm-vote.webp", "Màn hình quản trò ghi nhận quyết định của cả bàn"] },
  { icon: Trophy, player: "Kết thúc", host: "Kết thúc", art: "/site/village-day.webp",
    playerText: "Khi quản trò công bố kết quả, mở phần hồi kết để xem vai của mọi người và diễn biến đã ghi.",
    hostText: "Xem lại kết quả rồi công bố cho cả bàn. Bạn có thể bắt đầu ván mới với cùng mã phòng." },
] as const;

function PracticeCard() {
  const t = useTranslate();
  const [held, setHeld] = useState(false);
  return <button type="button" className="guide-card" aria-pressed={held}
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setHeld(true);
    }}
    onPointerUp={() => setHeld(false)}
    onPointerCancel={() => setHeld(false)}
    onLostPointerCapture={() => setHeld(false)}
    onBlur={() => setHeld(false)}
    onKeyDown={e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); setHeld(true); }
    }}
    onKeyUp={e => { if (e.key === " " || e.key === "Enter") setHeld(false); }}>
    <img src={held ? "/roles/seer.webp" : "/roles/back.webp"} alt="" draggable={false} />
    <span aria-live="polite">{t(held ? "Tiên tri" : "Bấm giữ để xem vai")}
      <small>{t("Thả tay để úp thẻ")}</small>
    </span>
  </button>;
}

export function TutorialStepper() {
  const t = useTranslate();
  const [step, setStep] = useState(0);
  const [view, setView] = useState<"player" | "host">("player");
  const current = steps[step];
  const next = steps[step + 1];
  const practice = view === "player" && step === 1;
  const shot = view === "host" && "shot" in current ? current.shot : null;
  return <>
    <header className="guide-title">
      <h1>{t("Hướng dẫn chơi")}</h1>
      <div className="tutorial-views" role="group" aria-label={t("Góc nhìn")}>
        <button type="button" aria-pressed={view === "player"} onClick={() => setView("player")}><UserRound size={18} />{t("Người chơi")}</button>
        <button type="button" aria-pressed={view === "host"} onClick={() => setView("host")}><BookOpen size={18} />{t("Quản trò")}</button>
      </div>
    </header>
    <section className="tutorial" aria-label={t("Các mốc")}>
      <ol className="tutorial-steps">
        {steps.map(({ icon: Icon, ...item }, i) => <li key={i}>
          <button type="button" aria-current={step === i ? "step" : undefined} onClick={() => setStep(i)}>
            <Icon size={18} />{t(item[view])}
          </button>
        </li>)}
      </ol>
      <div className="tutorial-panel">
        <div className="guide-count">
          <p className="home-kicker">{t(`Bước 0${step + 1} / 0${steps.length}`)}</p>
          <label className="guide-jump">{t("Các bước")}<ChevronDown size={16} />
            <select aria-label={t("Các bước")} value={step} onChange={e => setStep(Number(e.target.value))}>
              {steps.map((item, i) => <option key={i} value={i}>{i + 1}. {t(item[view])}</option>)}
            </select>
          </label>
        </div>
        <div className="guide-copy" aria-live="polite" aria-atomic="true">
          <h2>{t(current[view])}</h2>
          <p className="tutorial-line" key={view + step}>{t(view === "player" ? current.playerText : current.hostText)}</p>
        </div>
        <div className="guide-art">
          {practice ? <PracticeCard /> : shot ? (
            <a href={shot[0]} target="_blank" rel="noopener noreferrer">
              <img className="guide-shot" src={shot[0]} alt={t(shot[1])} />
            </a>
          ) : <img key={step} src={current.art} alt="" className={step === 1 ? "guide-shot" : ""} />}
        </div>
        {practice && <p className="guide-hint"><Hand size={18} />{t("Thử nhấn giữ lá bài mẫu")}</p>}
        {shot && <small className="guide-hint">{t("Chạm để mở ảnh lớn (tiếng Anh)")}</small>}
        <div className="tutorial-nav">
          <button type="button" className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}><ChevronLeft size={17} />{t("Trước")}</button>
          {next ? <button type="button" className="btn primary" onClick={() => setStep(step + 1)}>{t("Tiếp")} · {t(next[view])}<ArrowRight size={17} /></button>
            : <Link className="btn primary" href={view === "player" ? "/play" : "/play#host"}>{t(steps[0][view])}<ArrowRight size={17} /></Link>}
        </div>
      </div>
    </section>
  </>;
}
