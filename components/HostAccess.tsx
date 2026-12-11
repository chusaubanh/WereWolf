"use client";
import "../app/recovery.css";

import { useEffect, useState } from "react";
import { ArrowRightLeft, KeyRound, ShieldCheck, TriangleAlert } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { CodeBox } from "@/components/RecoveryPanel";
import { api, ApiError } from "@/lib/client";
import { generateCode, generateToken } from "@/lib/recovery-code";

export type HostAccessState = { configured: boolean; transferExpiresAt: number | null; clockOffset: number };

const clock = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/** Host-only credentials: recovery code and handing the room to another device. Nothing here is sent to players. */
export function HostAccess({ code, token, state, onChanged, onLostAuthority }: {
  code: string; token: string; state: HostAccessState; onChanged: () => void | Promise<void>; onLostAuthority: () => void;
}) {
  const t = useTranslate();
  const [busy, setBusy] = useState<"" | "rotate" | "transfer" | "cancel">("");
  const [error, setError] = useState("");
  const [rotation, setRotation] = useState<{ code: string; opId: string } | null>(null);
  const [fresh, setFresh] = useState("");
  const [transfer, setTransfer] = useState<{ code: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const expiresAt = transfer?.expiresAt ?? state.transferExpiresAt;
  const remaining = expiresAt == null ? 0 : expiresAt - (now + state.clockOffset);

  useEffect(() => {
    if (expiresAt == null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  useEffect(() => {
    if (expiresAt != null && remaining <= 0) {
      setTransfer(null);
      void onChanged();
    }
  }, [expiresAt, remaining, onChanged]);

  async function run(kind: "rotate" | "transfer" | "cancel", body: Record<string, unknown>) {
    setBusy(kind);
    setError("");
    const send = () => api<Record<string, unknown>>("POST", token, { code, ...body });
    try {
      // A lost response is repeated once with the same opId; the server treats a repeat of a rotation as already done.
      return await send().catch((e: unknown) => {
        if (e instanceof ApiError && e.status < 500) throw e;
        return send();
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 403 && e.message === "Chỉ quản trò mới làm được việc này.") onLostAuthority();
      setError(e instanceof ApiError ? e.message : "Chưa xác định đã lưu. Kiểm tra mạng rồi thử lại.");
      return null;
    } finally {
      setBusy("");
    }
  }

  async function rotate() {
    const next = rotation ?? { code: generateCode(), opId: generateToken() };
    setRotation(next);
    if (await run("rotate", { action: "rotateRecovery", nextRecoveryCode: next.code, opId: next.opId })) {
      setFresh(next.code);
      setRotation(null);
      await onChanged();
    }
  }

  async function startTransfer() {
    const result = await run("transfer", { action: "createHostTransfer", opId: generateToken() });
    if (result && typeof result.transferCode === "string" && typeof result.expiresAt === "number") {
      setTransfer({ code: result.transferCode, expiresAt: result.expiresAt });
      setNow(Date.now());
      await onChanged();
    }
  }

  async function cancelTransfer() {
    if (await run("cancel", { action: "cancelHostTransfer", opId: generateToken() })) {
      setTransfer(null);
      await onChanged();
    }
  }

  return (
    <details className="card host-access">
      <summary><ShieldCheck size={18} aria-hidden="true" />{" " + t("Quyền quản trò")}</summary>
      <div className="host-access-body">
        <section className="host-access-block" aria-labelledby="access-recovery">
          <h3 id="access-recovery">{t("Khôi phục quyền quản trò")}</h3>
          <p className="small" role="status">
            {state.configured ? <><ShieldCheck size={15} aria-hidden="true" />{" " + t("Đã có mã khôi phục")}</> : <><TriangleAlert size={15} aria-hidden="true" />{" " + t("Chưa có mã khôi phục")}</>}
          </p>
          <p className="small muted">{t("Nếu mất máy này, nhập mã khôi phục trên máy khác để lấy lại quyền. Tạo mã mới thì mã cũ hết tác dụng.")}</p>
          {fresh && <>
            <CodeBox code={fresh} label="Mã khôi phục mới" />
            <div className="warn" role="note">{t("Lưu mã này ở nơi riêng. Ai có mã có thể nhận quyền quản trò. Mã chỉ hiện một lần.")}</div>
            <button type="button" className="btn primary" onClick={() => setFresh("")}>{t("Tôi đã lưu mã")}</button>
          </>}
          {!fresh && <button type="button" className="btn" disabled={busy !== ""} onClick={() => void rotate()}>
            <KeyRound size={17} aria-hidden="true" />{" " + t(busy === "rotate" ? "Đang tạo…" : "Tạo mã khôi phục mới")}
          </button>}
        </section>

        <section className="host-access-block" aria-labelledby="access-transfer">
          <h3 id="access-transfer">{t("Chuyển quyền quản trò")}</h3>
          <p className="small muted">{t("Nhập mã này trên thiết bị mới. Máy này sẽ mất quyền quản trò ngay khi chuyển xong.")}</p>
          {expiresAt != null && remaining > 0 ? <>
            {transfer ? <CodeBox code={transfer.code} label="Mã chuyển quyền" />
              : <p className="small muted">{t("Đang có một mã chuyển quyền. Mã chỉ hiện lúc tạo; tạo mã mới nếu bạn chưa kịp lưu.")}</p>}
            <p role="timer" aria-live="off" className="recovery-status"><span aria-hidden="true">⏱</span>{t("Còn lại") + " "}<strong>{clock(remaining)}</strong></p>
            <div className="recovery-actions">
              <button type="button" className="btn ghost" disabled={busy !== ""} onClick={() => void cancelTransfer()}>{t("Hủy")}</button>
              <button type="button" className="btn" disabled={busy !== ""} onClick={() => void startTransfer()}>{t("Tạo mã mới")}</button>
            </div>
          </> : <button type="button" className="btn" disabled={busy !== ""} onClick={() => void startTransfer()}>
            <ArrowRightLeft size={17} aria-hidden="true" />{" " + t(busy === "transfer" ? "Đang tạo…" : "Chuyển quyền quản trò")}
          </button>}
        </section>
        {error && <div className="error" role="alert">{t(error)}</div>}
      </div>
    </details>
  );
}
