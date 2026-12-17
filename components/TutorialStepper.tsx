"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslate } from "@/components/Language";

type View = "player" | "host";
// Source: SPEC-10 §8 table. Real host screenshots (spec09) only where they match the step.
const STEPS = [
  ["Tập hợp", "Quét QR, nhập tên, chọn ghế", "Tạo phòng, chia sẻ mã", undefined],
  ["Nhận thân phận", "Xem lá bài bí mật", "Chọn deck, vai, kiểm tra, chia bài", undefined],
  ["Ban đêm", "Nhắm mắt, thức dậy khi được gọi", "Gọi vai, ghi nhận hành động", ["/site/gm-seer.webp", "Màn hình quản trò đang gọi Tiên tri trong đêm"]],
  ["Trời sáng", "Nghe công bố và suy luận", "Xử lý và công bố kết quả", ["/site/gm-night.webp", "Màn hình quản trò xem trước kết quả đêm trước khi công bố"]],
  ["Phán quyết", "Thảo luận, bỏ phiếu trực tiếp", "Ghi nhận phiếu, xử lý hành quyết", ["/site/gm-vote.webp", "Màn hình quản trò ghi nhận quyết định của cả bàn"]],
  ["Kết thúc", "Xem vai và diễn biến", "Công bố kết quả, tổng kết/rematch", undefined],
] as const;

export function TutorialStepper() {
  const t = useTranslate();
  const [step, setStep] = useState(0);
  const [view, setView] = useState<View>("player");
  const [title, player, host, shot] = STEPS[step];
  return (
    <section className="tutorial" aria-labelledby="tutorial-title">
      <h2 id="tutorial-title">{t("Học nhanh qua 6 mốc")}</h2>
      <div className="tutorial-views" role="group" aria-label={t("Góc nhìn")}>
        {(["player", "host"] as const).map((option) => (
          <button type="button" key={option} aria-pressed={view === option} onClick={() => setView(option)}>
            {view === option ? "✓ " : ""}{t(option === "player" ? "Người chơi" : "Quản trò")}
          </button>
        ))}
      </div>
      <ol className="tutorial-steps" aria-label={t("Các mốc")}>
        {STEPS.map(([name], index) => (
          <li key={name}>
            <button type="button" aria-current={index === step ? "step" : undefined} onClick={() => setStep(index)}>
              <b>{index + 1}</b> {t(name)}
            </button>
          </li>
        ))}
      </ol>
      <div className="tutorial-panel" aria-live="polite">
        <p className="home-kicker">{t(`Bước ${step + 1} / ${STEPS.length}`)}</p>
        <h3 key={step}>{step + 1}. {t(title)}</h3>
        <p key={`${view}-${step}`} className="tutorial-line">{t(view === "player" ? player : host)}</p>
        {view === "host" && shot && (
          <figure>
            <Image src={shot[0]} width={1200} height={560} sizes="(max-width: 960px) 100vw, 900px" alt={t(shot[1])} />
            <figcaption>{t("Ảnh chụp màn hình thật của quản trò (giao diện tiếng Anh)")}</figcaption>
          </figure>
        )}
      </div>
      <div className="tutorial-nav">
        <button type="button" className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}><ChevronLeft size={18} aria-hidden="true" /> {t("Trước")}</button>
        <button type="button" className="btn primary" disabled={step === STEPS.length - 1} onClick={() => setStep(step + 1)}>{t("Tiếp")} <ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    </section>
  );
}
