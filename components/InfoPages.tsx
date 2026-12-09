"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { TutorialStepper } from "@/components/TutorialStepper";
import { DECK_COLLECTIONS, DECK_IDS, type DeckId } from "@/lib/deck-collections";
import { searchable, translateEnglish } from "@/lib/translate";
import { GENERAL_RULES, ROLES, ROLE_ORDER, TEAM_LABEL, roleArt, type RoleId, type Team } from "@/lib/roles";

function PlayActions() {
  const t = useTranslate();
  return (
    <div className="info-actions">
      <Link className="btn primary" href="/play#host" scroll={false}>{t("Tạo phòng")} <ArrowRight size={17} aria-hidden="true" /></Link>
      <Link className="btn" href="/play">{t("Tham gia phòng")}</Link>
    </div>
  );
}

const TEAMS: readonly Team[] = ["village", "wolf", "solo"];
const FACTION_KEY: Record<Team, RoleId> = { village: "seer", wolf: "wolf", solo: "piper" };
// Goals come from the registry's general rules ("Mục tiêu": village, wolf, third-party lines).
const FACTION_GOAL: Record<Team, string> = { village: GENERAL_RULES[0].items[0], wolf: GENERAL_RULES[0].items[1], solo: GENERAL_RULES[0].items[2] };

function FactionExplorer() {
  const t = useTranslate();
  const [team, setTeam] = useState<Team>("village");
  const reps = ROLE_ORDER.filter((id) => ROLES[id].team === team).slice(0, 4);
  return (
    <section className="info-section faction" aria-labelledby="faction-title">
      <h2 id="faction-title">{t("Các phe trong làng")}</h2>
      <div className="faction-tabs" role="group" aria-label={t("Chọn phe")}>
        {TEAMS.map((x) => (
          <button type="button" key={x} aria-pressed={team === x} onClick={() => setTeam(x)}>
            {team === x ? "✓ " : ""}{t(TEAM_LABEL[x])}
          </button>
        ))}
      </div>
      <div className="faction-body" data-team={team}>
        <Image key={team} src={roleArt(FACTION_KEY[team])} width={510} height={340} sizes="(max-width: 800px) 100vw, 50vw" alt={t(ROLES[FACTION_KEY[team]].name)} />
        <div>
          <h3>{t(TEAM_LABEL[team])}</h3>
          <p>{t(FACTION_GOAL[team])}</p>
          {team === "solo" && <p className="pub-hint">{t("Nhóm này chỉ để trình bày: các vai trong đó không thắng cùng nhau.")}</p>}
          <ul className="pub-chips">
            {reps.map((id) => <li key={id}><Link className="btn" href={`/roles/${id}`}>{t(ROLES[id].name)}</Link></li>)}
          </ul>
          <Link className="landing-more" href={`/features?faction=${team}`}>{t("Xem tất cả nhân vật")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}

export function AboutPage() {
  const t = useTranslate();
  return (
    <article className="info-page">
      <header className="info-lead">
        <h1>{t("Thế giới WereWolf")}</h1>
        <p>{t("WereWolf là trò Ma Sói suy luận xã hội, chơi trực tiếp quanh bàn với 3–20 người và một quản trò. Điện thoại giữ lá bài bí mật, còn cuộc tranh luận diễn ra giữa những gương mặt thật.")}</p>
        <Image className="info-cover" src="/guide/table-night.webp" width={1440} height={960} sizes="(max-width: 960px) 100vw, 960px" preload alt={t("Nhóm bạn chơi Ma Sói và tranh luận quanh bàn")} />
      </header>
      <FactionExplorer />
      <section className="info-section" aria-labelledby="roles-split">
        <h2 id="roles-split">{t("Quản trò và người chơi")}</h2>
        <div className="about-split">
          <div className="info-reading">
            <h3>{t("Quản trò")}</h3>
            <p>{t("Tạo phòng, chọn bộ bài, chia vai rồi gọi từng vai trong đêm. Quản trò ghi nhận hành động và công bố kết quả tại bàn.")}</p>
          </div>
          <figure>
            <Image className="info-screenshot" src="/site/gm-seer.webp" width={1200} height={800} sizes="(max-width: 800px) 100vw, 45vw" alt={t("Màn hình quản trò đang gọi Tiên tri trong đêm")} />
            <figcaption>{t("Ảnh chụp màn hình thật của quản trò (giao diện tiếng Anh)")}</figcaption>
          </figure>
          <div className="info-reading">
            <h3>{t("Người chơi")}</h3>
            <p>{t("Quét QR hoặc nhập mã, chọn ghế và xem lá bài bí mật của mình trên điện thoại. Phần còn lại diễn ra quanh bàn: nhắm mắt, lắng nghe, thảo luận và bỏ phiếu trực tiếp.")}</p>
          </div>
        </div>
      </section>
      <section className="info-section" aria-labelledby="philosophy-title">
        <h2 id="philosophy-title">{t("Điện thoại giữ bí mật, cái bàn giữ cuộc chơi")}</h2>
        <div className="info-reading">
          <p>{t("Mỗi thiết bị người chơi chỉ nhận vai của chính mình. Khi công bố kết quả, cả bàn thấy người bị loại. Quản trò có màn hình riêng để xem nguyên nhân và nhật ký.")}</p>
          <Link className="landing-more" href="/how-to-play">{t("Đọc hướng dẫn đầy đủ")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <PlayActions />
      </section>
    </article>
  );
}

const TEAM_VALUES = TEAMS as readonly string[];
const roleCatalog = ROLE_ORDER;

export function RolesPage() {
  const t = useTranslate();
  const [faction, setFaction] = useState<Team | "all">("all");
  const [deck, setDeck] = useState<DeckId | "all">("all");
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const ready = useRef(false);

  // ?faction= and ?deck= are untrusted: unknown values are ignored.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const f = params.get("faction") ?? "", d = params.get("deck") ?? "";
    if (TEAM_VALUES.includes(f)) setFaction(f as Team);
    if ((DECK_IDS as readonly string[]).includes(d)) setDeck(d as DeckId);
    ready.current = true;
  }, []);
  useEffect(() => {
    if (!ready.current) return;
    const params = new URLSearchParams();
    if (faction !== "all") params.set("faction", faction);
    if (deck !== "all") params.set("deck", deck);
    history.replaceState(null, "", location.pathname + (params.size ? `?${params}` : ""));
  }, [faction, deck]);

  const query = searchable(search.trim());
  const roles = roleCatalog.map((id) => ROLES[id]).filter((role) =>
    (faction === "all" || role.team === faction) &&
    (deck === "all" || DECK_COLLECTIONS[deck].roles.includes(role.id)) &&
    searchable(`${role.name} ${translateEnglish(role.name)}`).includes(query),
  );
  const reset = () => { setSearch(""); setFaction("all"); setDeck("all"); searchInput.current?.focus(); };

  return (
    <article className="info-page role-library">
      <header className="info-lead">
        <h1>{t("Nhân vật")}</h1>
        <p>{t(`Thư viện ${ROLE_ORDER.length} nhân vật: tra phe, năng lực và luật của từng lá trước khi chia bài.`)}</p>
      </header>
      <div className="role-library-tools">
        <div className="role-filter" role="group" aria-label={t("Lọc theo phe")}>
          {(["all", ...TEAMS] as const).map((team) => (
            <button type="button" key={team} className={`chip ${team === faction ? "on" : ""}`} aria-pressed={team === faction}
              onClick={() => setFaction(team)}>
              {team === faction ? "✓ " : ""}{t(team === "all" ? "Tất cả" : TEAM_LABEL[team])}
            </button>
          ))}
        </div>
        <div className="role-filter" role="group" aria-label={t("Lọc theo bộ bài")}>
          {(["all", ...DECK_IDS] as const).map((id) => (
            <button type="button" key={id} className={`chip ${id === deck ? "on" : ""}`} aria-pressed={id === deck}
              onClick={() => setDeck(id)}>
              {id === deck ? "✓ " : ""}{t(id === "all" ? "Mọi bộ bài" : DECK_COLLECTIONS[id].name)}
            </button>
          ))}
        </div>
        <label>{t("Tìm lá bài")}
          <input ref={searchInput} name="role-search" type="search" autoComplete="off" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      </div>
      <div className="role-library-status">
        <p className="role-library-count" role="status">{t(`Hiển thị ${roles.length} / ${ROLE_ORDER.length} lá`)}</p>
        <button className="btn" type="button" onClick={reset}>{t("Xóa bộ lọc")}</button>
      </div>
      {roles.length === 0 && (
        <div className="role-empty">
          <p>{t("Không có lá bài nào khớp với bộ lọc.")}</p>
        </div>
      )}
      <ul className="role-library-grid">
        {roles.map((role, index) => (
          <li key={role.id} className="role-library-card">
            <Link href={`/roles/${role.id}`}>
              <Image src={roleArt(role.id)} alt="" width={510} height={340} sizes="(max-width: 640px) 43vw, (max-width: 1024px) 30vw, 220px" quality={50}
                {...(index < 4 ? { loading: "eager" as const, fetchPriority: index < 2 ? ("high" as const) : undefined } : {})} />
              <span className={`tag ${role.team}`}>{t(TEAM_LABEL[role.team])}</span>
              <h2>{t(role.name)}</h2>
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}

const roundSteps = [
  ["Nhắm mắt", "Quản trò bắt đầu đêm để cả bàn nhắm mắt."],
  ["Lượt từng vai", "Quản trò gọi từng vai và ghi lựa chọn tại bàn."],
  ["Tin buổi sáng", "Mọi người mở mắt và xem thông báo ai bị loại."],
  ["Thảo luận", "Cả bàn tranh luận trực tiếp."],
  ["Bỏ phiếu", "Người còn sống bỏ phiếu tại bàn. Quản trò công bố kết quả."],
] as const;

export function HowToPlayPage() {
  const t = useTranslate();
  return (
    <article className="info-page">
      <header className="info-lead">
        <h1>{t("Hướng dẫn chơi WereWolf")}</h1>
        <p>{t("Chuẩn bị một điện thoại cho mỗi người chơi và một máy riêng cho quản trò. Bàn 3–20 người có thể bắt đầu, luật chuẩn phù hợp từ 5 người.")}</p>
        <PlayActions />
      </header>
      <TutorialStepper />
      <h2 className="guide-heading" id="full-guide">{t("Hướng dẫn đầy đủ")}</h2>
      <section className="info-section" aria-labelledby="setup-table">
        <h2 id="setup-table">{t("Trước khi bắt đầu")}</h2>
        <div className="info-reading">
          <h3>{t("Quản trò")}</h3>
          <p>{t("Tạo phòng, đặt số ghế và gửi QR hoặc mã phòng. Khi mọi người đã ngồi, chọn bộ mẫu hoặc tự chỉnh vai rồi chia bài.")}</p>
          <p>{t("Khi số ghế có người thay đổi, chỉnh số lá cho khớp và xem lại cảnh báo trước khi xác nhận chia bài.")}</p>
          <h3>{t("Người chơi")}</h3>
          <p>{t("Đặt tên, nhập mã 4 ký tự hoặc quét QR và chọn ghế tương ứng với chỗ ngồi. Sau khi chia bài, bấm giữ thẻ để xem vai riêng.")}</p>
        </div>
      </section>
      <section className="info-section" aria-labelledby="table-vote">
        <h2 id="table-vote">{t("Bỏ phiếu quanh bàn")}</h2>
        <div className="info-reading">
          <p>{t("Trong chế độ quản trò, cả bàn tranh luận và bỏ phiếu trực tiếp. Quản trò có thể ghi quyết định của cả bàn hoặc nhập số phiếu từng ghế.")}</p>
          <p>{t("Quản trò xem trước kết quả trên máy riêng rồi công bố ai bị loại. Điện thoại người chơi chỉ nhận kết quả đã công bố.")}</p>
        </div>
      </section>
      <section className="info-section info-round" aria-labelledby="round-title">
        <h2 id="round-title">{t("Một vòng chơi quanh bàn")}</h2>
        <div className="info-round-layout">
          <ol className="info-timeline">
            {roundSteps.map(([title, description]) => (
              <li key={title}>
                <h3>{t(title)}</h3>
                <p>{t(description)}</p>
              </li>
            ))}
          </ol>
          <Image className="info-screenshot" src="/guide/table-night.webp" width={1440} height={960} sizes="(max-width: 800px) 100vw, 320px" alt={t("Nhóm bạn chơi Ma Sói và tranh luận quanh bàn")} />
        </div>
      </section>
      <section className="info-section info-faq" aria-labelledby="faq-title">
        <h2 id="faq-title">{t("Câu hỏi thường gặp")}</h2>
        <details><summary>{t("Khi nào cả bàn được xem các lá bài?")}</summary>
          <p>{t("Khi quản trò công bố kết thúc ván Manual, người có ghế sẽ thấy toàn bộ vai và diễn biến đã ghi nhận. Quản trò có thể mở ván mới với cùng mã phòng và ghế.")}</p>
        </details>
        <details><summary>{t("Phòng dùng vai phe thứ ba thì chơi thế nào?")}</summary>
          <p>{t("Người chơi nhận thẻ như bình thường. Quản trò dẫn lượt và nhập kết quả trên máy của mình.")}</p>
        </details>
        <details><summary>{t("Lỡ đóng tab quản trò thì sao?")}</summary>
          <p>{t("Mở lại màn tạo phòng trên cùng trình duyệt và cùng tên miền, rồi chọn Mở lại phòng. Quyền quản trò được lưu trong trình duyệt đó.")}</p>
        </details>
        <details><summary>{t("Có cần ai tạo tài khoản trước không?")}</summary>
          <p>{t("Ai cũng có thể mở bàn hoặc vào phòng bằng mã và tên hiển thị, không cần tài khoản.")}</p>
        </details>
      </section>
    </article>
  );
}
