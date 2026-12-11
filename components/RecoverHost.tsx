"use client";
import "../app/recovery.css";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { KeyRound, LoaderCircle } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { RecoveryCodePanel, CodeBox } from "@/components/RecoveryPanel";
import { api, ApiError, deviceToken } from "@/lib/client";
import { adoptHost, clearPending, PENDING_MAX_AGE, pendingCodes, probeClaim, readPending, writePending, type PendingClaim } from "@/lib/claim";
import { generateCode, generateToken, normalizeCode } from "@/lib/recovery-code";

type Kind = "recovery" | "transfer";
type Status = "idle" | "confirmSave" | "sending" | "unknown" | "stuck" | "done";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Claim the host seat of a room with a recovery code or a transfer code. Shared by /play and the lost-authority screen. */
export function RecoverHost({ initialRoom = "", onClaimed }: { initialRoom?: string; onClaimed?: (room: string) => void }) {
  const t = useTranslate();
  const [room, setRoom] = useState(initialRoom);
  const [kind, setKind] = useState<Kind>("recovery");
  const [secret, setSecret] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [done, setDone] = useState<{ room: string; code: string; stored: boolean } | null>(null);
  const [unsavedCode, setUnsavedCode] = useState("");
  const held = useRef<{ room: string; secret: string; pending: PendingClaim } | null>(null);
  const busy = status === "sending" || status === "unknown";

  // A claim whose answer never arrived (reload, crash, network) is settled by asking the server about its next host token.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const code of pendingCodes()) {
        const pending = readPending(code);
        if (!pending) { clearPending(code); continue; }
        if (Date.now() - pending.ts > PENDING_MAX_AGE) {
          clearPending(code);
          if (!cancelled) setNotice(`Yêu cầu nhận quyền phòng ${code} đã quá 10 phút và được bỏ đi. Hãy nhập mã để thử lại.`);
          continue;
        }
        const result = await probeClaim(code, pending.nextHostToken);
        if (cancelled) return;
        if (result === "host") {
          const stored = adoptHost(code, pending.nextHostToken);
          clearPending(code);
          setDone({ room: code, code: pending.nextRecoveryCode, stored });
          return;
        }
        setRoom((current) => current || code);
        setKind(pending.action === "claimHostTransfer" ? "transfer" : "recovery");
        setNotice(result === "no" ? `Yêu cầu nhận quyền phòng ${code} chưa hoàn tất. Nhập lại mã để tiếp tục.` : `Chưa kiểm tra được yêu cầu nhận quyền phòng ${code}. Kiểm tra mạng rồi thử lại.`);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  function finish(claim: NonNullable<typeof held.current>) {
    const stored = adoptHost(claim.room, claim.pending.nextHostToken);
    clearPending(claim.room);
    held.current = null;
    setSecret("");
    setError("");
    setDone({ room: claim.room, code: claim.pending.nextRecoveryCode, stored });
    setStatus("done");
  }

  async function send() {
    const claim = held.current;
    if (!claim) return;
    const { pending } = claim;
    setError("");
    setStatus("sending");
    let uncertain = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15_000);
      try {
        await api("POST", deviceToken(), {
          action: pending.action, code: claim.room, [pending.action === "claimHostTransfer" ? "transferCode" : "recoveryCode"]: claim.secret,
          nextHostToken: pending.nextHostToken, nextRecoveryCode: pending.nextRecoveryCode, opId: pending.opId,
        }, "", controller.signal);
        return finish(claim);
      } catch (e) {
        // After an unknown outcome a 429 says nothing about the first attempt, so it is not a final answer.
        if (e instanceof ApiError && e.status < 500 && !(uncertain && e.status === 429)) {
          if (uncertain) {
            // The first attempt may have committed: only a definite "no" lets the pending values go.
            const probed = await probeClaim(claim.room, pending.nextHostToken);
            if (probed === "host") return finish(claim);
            if (probed === "unknown") return setStatus("stuck");
          }
          clearPending(claim.room);
          held.current = null;
          setError(e.message);
          return setStatus("idle");
        }
        uncertain = true;
        setStatus("unknown");
        if (await probeClaim(claim.room, pending.nextHostToken) === "host") return finish(claim);
        await sleep(e instanceof ApiError && e.retryAfter ? Math.min(e.retryAfter, 30) * 1_000 : 1_500 * (attempt + 1));
      } finally {
        window.clearTimeout(timeout);
      }
    }
    setStatus("stuck");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const target = room.trim().toUpperCase();
    const code = normalizeCode(secret);
    if (!/^[A-Z0-9]{4}$/.test(target)) return setError("Mã phòng gồm 4 ký tự.");
    if (!code) return setError("Mã gồm 12 ký tự, chỉ dùng chữ cái và số trên màn hình quản trò cũ.");
    const action: PendingClaim["action"] = kind === "transfer" ? "claimHostTransfer" : "recoverHost";
    // The same next-values are reused until the claim is settled, so a retry is an idempotent repeat, never a second claim.
    const previous = readPending(target);
    const pending = previous && previous.action === action && Date.now() - previous.ts < PENDING_MAX_AGE
      ? previous : { opId: generateToken(), nextHostToken: generateToken(), nextRecoveryCode: generateCode(), action, ts: Date.now() };
    held.current = { room: target, secret: code, pending };
    setError("");
    setNotice("");
    if (!writePending(target, pending)) {
      // Storage is blocked: the new code must be saved by the user before anything is sent.
      setUnsavedCode(pending.nextRecoveryCode);
      return setStatus("confirmSave");
    }
    void send();
  }

  if (done) {
    return (
      <RecoveryCodePanel code={done.code} room={done.room} title="Đã nhận quyền quản trò" onDone={() => { onClaimed ? onClaimed(done.room) : window.location.assign(`/host/${done.room}`); }}>
        <p className="small">{t("Mã khôi phục cũ đã hết tác dụng. Đây là mã mới.")}</p>
        {!done.stored && <div className="error" role="alert">{t("Trình duyệt đang chặn lưu quyền quản trò. Hãy lưu mã khôi phục này, rồi mở WereWolf trong Chrome hoặc Safari.")}</div>}
      </RecoveryCodePanel>
    );
  }
  if (status === "confirmSave") {
    return (
      <section className="recovery-panel" aria-labelledby="save-first">
        <h3 id="save-first">{t("Lưu mã khôi phục mới trước khi tiếp tục")}</h3>
        <p className="small">{t("Trình duyệt không cho lưu tạm yêu cầu này. Hãy lưu mã mới dưới đây ở nơi riêng, vì mã cũ sẽ hết tác dụng ngay khi nhận quyền.")}</p>
        <CodeBox code={unsavedCode} label="Mã khôi phục mới" />
        <div className="recovery-actions">
          <button type="button" className="btn primary" onClick={() => void send()}>{t("Tôi đã lưu mã mới, gửi yêu cầu")}</button>
          <button type="button" className="btn ghost" onClick={() => { held.current = null; setStatus("idle"); }}>{t("Hủy")}</button>
        </div>
      </section>
    );
  }

  return (
    <form className="recovery-form" onSubmit={submit} noValidate>
      {notice && <div className="warn" role="status">{t(notice)}</div>}
      <label htmlFor="recover-room">{t("Mã phòng")}</label>
      <input id="recover-room" type="text" className="code-input" autoCapitalize="characters" autoComplete="off" spellCheck={false} value={room} maxLength={4}
        disabled={busy} placeholder={t("4 ký tự")} onChange={(event) => { setRoom(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")); setError(""); }} />
      <fieldset>
        <legend>{t("Loại mã")}</legend>
        <div className="recovery-kind">
          {(["recovery", "transfer"] as const).map((option) => (
            <label key={option}>
              <input type="radio" name="recover-kind" value={option} checked={kind === option} disabled={busy} onChange={() => { setKind(option); setError(""); }} />
              {t(option === "recovery" ? "Mã khôi phục" : "Mã chuyển quyền")}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="recover-code">{t(kind === "recovery" ? "Mã khôi phục" : "Mã chuyển quyền")}</label>
      <input id="recover-code" type="text" className="code-input" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
        value={secret} disabled={busy} placeholder="XXXX-XXXX-XXXX" aria-invalid={Boolean(error)} aria-describedby={error ? "recover-error" : "recover-help"}
        onChange={(event) => { setSecret(event.target.value.toUpperCase().replace(/[^A-Z0-9 -]/g, "").slice(0, 16)); setError(""); }} />
      <p className="small muted" id="recover-help">{t(kind === "recovery"
        ? "Mã 12 ký tự bạn đã lưu khi tạo phòng. Máy quản trò hiện tại sẽ mất quyền."
        : "Mã 12 ký tự hiện trên máy quản trò đang chuyển quyền. Mã hết hạn sau 5 phút.")}</p>
      {error && <div className="error" id="recover-error" role="alert">{t(error)}</div>}
      {status === "unknown" && <div className="warn" role="status"><LoaderCircle size={16} aria-hidden="true" />{" " + t("Chưa xác định đã nhận quyền — đang kiểm tra lại")}</div>}
      {status === "stuck" && <div className="warn" role="alert">{t("Chưa xác nhận được kết quả. Kiểm tra mạng rồi bấm thử lại; yêu cầu sẽ được gửi lại đúng như cũ.")}</div>}
      <button className="btn primary block" disabled={busy}>
        <span><KeyRound size={18} aria-hidden="true" />{" " + t(busy ? "Đang xác nhận…" : status === "stuck" ? "Kiểm tra lại" : "Nhận quyền quản trò")}</span>
      </button>
    </form>
  );
}
