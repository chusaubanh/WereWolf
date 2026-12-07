"use client";
import { useTranslate } from "@/components/Language";

import { useEffect, useId, useState, type FormEvent } from "react";
import * as RadioGroup from "@radix-ui/react-radio-group";
import * as Tabs from "@radix-ui/react-tabs";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, Clock3, LockKeyhole, MessageCircle, Moon, ScrollText, Sun, UsersRound, Vote } from "lucide-react";
import { guidedActors, guidedCall, guidedPublic, type Guided, type GuidedTask, type GuidedView } from "@/lib/guided";
import type { GameState, Roles } from "@/lib/game";
import { ROLES } from "@/lib/roles";

type Seats = Record<string, string>;
const seatLabel = (seats: Seats, seat: number) => `Ghế ${seat} · ${seats[String(seat)] ?? "?"}`;

const COPY: Record<GuidedView["stage"], [string, string]> = {
  ready: ["Xem thẻ vai", "Quản trò sẽ bắt đầu khi cả bàn đã sẵn sàng."],
  settle: ["Cả làng nhắm mắt", "Đặt điện thoại xuống. Chờ quản trò gọi đến vai của bạn."],
  night: ["Cả làng đang ngủ", "Giữ im lặng và chỉ xem điện thoại khi quản trò gọi."],
  counting: ["Đang chốt kết quả", "Chờ kết quả bỏ phiếu trên màn hình."],
  announce: ["Bình minh", "Cả làng mở mắt và xem tin buổi sáng."],
  discussion: ["Thảo luận", "Đặt điện thoại xuống. Cả bàn tranh luận trực tiếp."],
  vote: ["Bỏ phiếu", "Gửi lựa chọn trên điện thoại trước khi hết giờ."],
  verdict: ["Kết quả bỏ phiếu", "Chờ quản trò bắt đầu đêm tiếp theo."],
  finished: ["Ván kết thúc", ""],
};

function useCountdown(deadline: number | null, serverNow: number) {
  const [timer, setTimer] = useState<{ deadline: number; seconds: number } | null>(null);
  useEffect(() => {
    if (deadline == null) return;
    const started = performance.now();
    const update = () => {
      const seconds = Math.max(0, Math.ceil((deadline - serverNow - (performance.now() - started)) / 1000));
      setTimer((current) => current?.deadline === deadline && current.seconds === seconds ? current : { deadline, seconds });
    };
    update();
    const id = setInterval(update, 200);
    return () => clearInterval(id);
  }, [deadline, serverNow]);
  if (deadline == null) return null;
  return timer?.deadline === deadline ? timer.seconds : Math.max(0, Math.ceil((deadline - serverNow) / 1000));
}

function GuidedStatus({ view, host = false }: { view: GuidedView; host?: boolean }) {
  const t = useTranslate();
  const seconds = useCountdown(view.deadline, view.serverNow);
  const reduce = useReducedMotion();
  const [title, help] = COPY[view.stage];
  const night = view.stage === "settle" || view.stage === "night";
  const paper = view.stage === "announce" || view.stage === "discussion" || view.stage === "verdict";
  const label = view.stage === "ready" ? t("Trước khi chơi") : view.stage === "finished" ? t("Kết quả") : `${night ? t("Đêm") : t("Ngày")} ${view.day}`;
  const Icon = night ? Moon : view.stage === "vote" ? Vote : view.stage === "discussion" ? MessageCircle : Sun;
  const progress = seconds != null && view.durationSeconds ? Math.min(1, seconds / view.durationSeconds) : null;
  return (
    <motion.section
      key={view.stage}
      initial={reduce ? false : { y: 5, opacity: 0.9 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: reduce ? 0 : 0.23, ease: [0.22, 1, 0.36, 1] }}
      className={`guided-status ${paper ? "paper" : ""} ${night ? "night-status" : ""}`}
      data-stage={view.stage}
    >
      <div className="phase-heading">
        <span className="phase-symbol"><Icon size={23} aria-hidden /></span>
        <div>
          <p className="phase-label">{label}</p>
          <h1>{t(title)}</h1>
        </div>
      </div>
      {seconds != null && <div className="phase-time">
        <div className="guided-clock" role="timer" aria-label={t("Thời gian còn lại")}>
          {Math.floor(seconds / 60)}<span aria-hidden>:</span>{String(seconds % 60).padStart(2, "0")}
        </div>
        {progress != null && <div className="phase-track" aria-hidden><span style={{ transform: `scaleX(${progress})` }} /></div>}
      </div>}
      {help && <p className="phase-help">{host && view.stage === "night" ? t("Theo dõi lời gọi và tiến độ gửi lựa chọn ở bên dưới.") : t(help)}</p>}
      {seconds === 0 && <p className="small" role="status">{t("Đang đồng bộ lượt tiếp theo…")}</p>}
    </motion.section>
  );
}

function PublicResults({ view, seats }: { view: GuidedView; seats: Seats }) {
  const t = useTranslate();
  return <>
    {view.winner && <div className="banner" role="status">{t(view.winner)}</div>}
    {(view.stage === "announce" || view.stage === "verdict") && <section className="public-results">
      <h2>{view.stage === "announce" ? t("Tin buổi sáng") : t("Thông báo cho cả bàn")}</h2>
      {view.deaths.length ? <ul className="result-list">
        {view.deaths.map((seat) => <li key={seat}>
          <span className="seat-medallion" aria-hidden>{String(seat).padStart(2, "0")}</span>
          <span className="grow"><strong>{seats[String(seat)] ?? t(`Ghế ${seat}`)}</strong><small>{t("Ghế") + " "}{seat}</small></span>
          <span className="tag tag-dead">{t("Đã chết")}</span>
        </li>)}
      </ul> : <p>{t("Không ai chết trong lượt này.")}</p>}
    </section>}
  </>;
}

export function GuidedPlayer({
  view, seats, mySeat, answer,
}: {
  view: GuidedView;
  seats: Seats;
  mySeat: number | null;
  answer: (turn: number, targets: number[], save: boolean) => Promise<boolean>;
}) {
  const t = useTranslate();
  const dead = mySeat != null && view.dead.includes(mySeat);
  return <>
    {(view.stage !== "ready" || mySeat == null) && <GuidedStatus view={view} />}
    {view.task && <TaskForm key={view.turn} task={view.task} seats={seats} answer={(targets, save) => answer(view.turn, targets, save)} />}
    {!view.task && dead && <div className="warn notice">{t("Bạn đã chết trong ván và vẫn xem được thông báo chung.")}</div>}
    <PublicResults view={view} seats={seats} />
    {view.dead.length > 0 && view.stage !== "night" && view.stage !== "settle" && <details className="card roster-disclosure">
      <summary><UsersRound size={17} aria-hidden />{" " + t("Trạng thái bàn chơi") + " "}<span className="muted">{Object.keys(seats).length - view.dead.length}{" " + t("còn sống")}</span></summary>
      <ul className="plist">
        {Object.keys(seats).map(Number).map((seat) => <li key={seat}>
          <span className="grow">{t(seatLabel(seats, seat))}</span>
          <span className={`tag ${view.dead.includes(seat) ? "tag-dead" : ""}`}>{view.dead.includes(seat) ? t("Đã chết") : t("Còn chơi")}</span>
        </li>)}
      </ul>
    </details>}
  </>;
}

function TaskForm({ task, seats, answer }: {
  task: GuidedTask; seats: Seats; answer: (targets: number[], save: boolean) => Promise<boolean>;
}) {
  const t = useTranslate();
  const pickerId = useId();
  const [first, setFirst] = useState<number | null>(task.selection ?? null);
  const [second, setSecond] = useState<number | null>(null);
  const [save, setSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const pack = task.pack;
  const sentOnce = task.sent || sent;
  const complete = sentOnce && !pack;
  const targets = first == null ? [] : second == null ? [first] : [first, second];
  const missing = task.id === "witch" ? !save && first == null : targets.length !== task.picks.length;

  async function submit(targets: number[], save: boolean) {
    if (busy || complete) return;
    setBusy(true);
    if (await answer(targets, save)) setSent(true);
    setBusy(false);
  }

  function formSubmit(event: FormEvent) {
    event.preventDefault();
    if (!missing) void submit(targets, save);
  }

  return <form className="card stack guided-task" data-kind={task.id} onSubmit={formSubmit}>
    <div className="task-heading">
      <span className="task-mark">{task.id === "vote" ? <Vote size={20} aria-hidden /> : <LockKeyhole size={20} aria-hidden />}</span>
      <h2>{t(task.title)}</h2>
    </div>
    {task.info && <p className="ok">{task.id === "wolfmeet"
      ? task.info.split(/, (?=Ghế \d+ ·)/).map(t).join(", ")
      : t(task.info)}</p>}
    {pack && <div className="stack">
      <p className="small muted">{t("Xem lựa chọn của bầy và đổi mục tiêu đến khi quản trò bấm Tiếp.")}</p>
      <ul className="plist">
        {pack.map(({ seat, target, submitted }) => <li key={seat}>
          <span className="grow">{t(seatLabel(seats, seat))}</span>
          <span className="tag">{target != null ? t(`Chọn ghế ${target}`) : submitted ? t("Bỏ lượt") : t("Chưa gửi")}</span>
        </li>)}
      </ul>
      {sentOnce && <p className="ok" role="status">{t("Đã gửi. Bạn vẫn có thể đổi lựa chọn.")}</p>}
    </div>}
    {task.bitten != null && !complete && <p>{t("Sói chọn") + " "}{t(seatLabel(seats, task.bitten))}.</p>}
    {complete ? <p role="status" className="ok row"><Check size={17} aria-hidden />{task.id === "vote" ? t("Đã ghi phiếu.") : t("Đã gửi. Hãy nhắm mắt lại khi quản trò gọi.")}</p> : <>
      {task.picks.map((label, index) => {
        const id = `${pickerId}-${index}`;
        if (task.picks.length === 1) return <div className="guided-field" key={label}>
          <p id={id}>{t(label)}</p>
          <RadioGroup.Root aria-labelledby={id} className="target-grid" disabled={busy} value={first == null ? "" : String(first)}
            onValueChange={(value) => setFirst(Number(value))}>
            {task.options.map((seat) => <RadioGroup.Item key={seat} className="target-option" value={String(seat)}
              aria-label={t(seatLabel(seats, seat))}>
              <span className="seat-medallion" aria-hidden>{String(seat).padStart(2, "0")}</span>
              <span className="target-name">{seats[String(seat)] ?? t(`Ghế ${seat}`)}</span>
              <RadioGroup.Indicator className="target-check"><Check size={15} aria-hidden /></RadioGroup.Indicator>
            </RadioGroup.Item>)}
          </RadioGroup.Root>
        </div>;
        return <label key={label} className="guided-field">
          {t(label)}
          <select value={(index === 0 ? first : second) ?? ""} disabled={busy || (index === 1 && first == null)} onChange={(event) => {
            const seat = event.target.value ? Number(event.target.value) : null;
            if (index === 1) setSecond(seat);
            else {
              setFirst(seat);
              if (seat == null || seat === second) setSecond(null);
            }
          }}>
            <option value="">{t("Chọn ghế")}</option>
            {task.options.filter((seat) => index === 0 || seat !== first).map((seat) => <option key={seat} value={seat}>{t(seatLabel(seats, seat))}</option>)}
          </select>
        </label>;
      })}
      {task.allowSave && <label className="row"><input type="checkbox" checked={save} disabled={busy} onChange={(event) => setSave(event.target.checked)} />{" " + t("Dùng bình cứu")}</label>}
      <div className="task-actions">
        {(task.picks.length > 0 || task.allowSave) && <button className="btn primary grow" disabled={busy || missing}>
          {task.id === "vote" ? t("Gửi phiếu") : pack && sentOnce ? t("Cập nhật lựa chọn") : t("Xác nhận")} <ArrowRight size={17} aria-hidden />
        </button>}
        <button type="button" className="btn grow" disabled={busy} onClick={() => void submit([], false)}>
          {task.picks.length === 0 && !task.allowSave ? t("Đã xem") : task.id === "vote" ? t("Bỏ phiếu trắng") : t("Bỏ lượt")}
        </button>
      </div>
    </>}
  </form>;
}

export function GuidedHost({
  state, game, seats, roles, serverNow, next, reset,
}: {
  state: Guided; game: GameState; roles: Roles; seats: Seats; serverNow: number;
  next: (turn: number) => Promise<boolean>; reset: () => void;
}) {
  const t = useTranslate();
  const [busy, setBusy] = useState(false);
  const view = guidedPublic(state, game, roles, null, seats, serverNow);
  const act = state.stage === "call" || state.stage === "task";
  const actors = act || state.stage === "vote" ? guidedActors(state, game, roles).length : 0;
  const sent = Object.keys(state.replies).length;
  const label = state.stage === "ready" ? t("Bắt đầu đêm 1") : state.stage === "verdict" ? game.winner ? t("Chốt ván") : t("Bắt đầu đêm tiếp theo")
    : state.stage === "call" ? t("Mở lượt trên điện thoại") : t("Tiếp");
  const canNext = act || state.stage === "ready" || state.stage === "verdict";
  async function progress() {
    if (busy) return;
    if (state.stage === "task" && sent < actors && !confirm(t("Có người chưa gửi lựa chọn. Chốt lượt này với các lựa chọn đã nhận?"))) return;
    setBusy(true);
    await next(state.turn);
    setBusy(false);
  }
  const progressButton = <button type="button" className="btn primary block" disabled={busy} onClick={() => void progress()}>
    {t(label)} <ArrowRight size={18} aria-hidden />
  </button>;
  return <div className="guided-host">
    <div className="guide-main">
      <GuidedStatus view={view} host />
      {act && <section className="card stack call-sheet">
        <h2>{t("Lời gọi của quản trò")}</h2>
        <blockquote>“{t(guidedCall(state, game, roles))}”</blockquote>
        {state.stage === "task"
          ? <div className="reply-count" role="status"><strong>{sent}/{actors}</strong><span>{t("đã gửi lựa chọn")}</span></div>
          : <p className="muted">{t("Đọc lời gọi rồi mở lượt để người giữ vai thao tác.")}</p>}
        {progressButton}
      </section>}
      {state.stage === "vote" && <div className="card reply-count" role="status"><strong>{sent}/{actors}</strong><span>{t("đã gửi phiếu")}</span></div>}
      <PublicResults view={view} seats={seats} />
      {canNext && !act && progressButton}
    </div>
    <aside className="guide-side">
      <section className="card host-roster">
        <div className="task-heading">
          <span className="task-mark"><LockKeyhole size={19} aria-hidden /></span>
          <h2>{t("Riêng quản trò")}</h2>
        </div>
        <p className="small muted row host-settings"><Clock3 size={15} aria-hidden /> {state.discussionMinutes}{" " + t("phút thảo luận · 30 giây bỏ phiếu")}</p>
        <Tabs.Root defaultValue="seats">
          <Tabs.List className="entry-tabs" aria-label={t("Thông tin riêng của quản trò")}>
            <Tabs.Trigger value="seats"><UsersRound size={17} aria-hidden />{" " + t("Ghế và vai")}</Tabs.Trigger>
            <Tabs.Trigger value="log"><ScrollText size={17} aria-hidden />{" " + t("Nhật ký")}</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="seats">
            <ul className="plist host-list">
              {Object.entries(roles).map(([id, role]) => <li key={id}>
                <span className="seat-medallion" aria-hidden>{id.padStart(2, "0")}</span>
                <span className="grow"><strong>{seats[id] ?? t(`Ghế ${id}`)}</strong>
                  {game.dead[id] && <small className="death-cause">{t(game.dead[id])}</small>}
                </span>
                <span className="tag">{t(ROLES[role].name)}</span>
              </li>)}
            </ul>
          </Tabs.Content>
          <Tabs.Content value="log">
            {game.log.length ? <ul className="log host-log">{[...game.log].reverse().map((entry) => <li key={entry.id}>
              <span className="ph">{t(entry.phase)}</span><span className="tx">{entry.kind === "note" ? entry.text : t(entry.text)}</span>
            </li>)}</ul> : <p className="muted small host-log">{t("Chưa có diễn biến.")}</p>}
          </Tabs.Content>
        </Tabs.Root>
      </section>
      <button type="button" className="btn ghost block" disabled={busy} onClick={reset}>{t("Kết thúc ván · Về sảnh")}</button>
    </aside>
  </div>;
}
