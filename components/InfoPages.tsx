"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useTranslate } from "@/components/Language";
import { GUIDED_ROLES } from "@/lib/guided";
import { searchable } from "@/lib/translate";
import { PRESETS, ROLES, ROLE_ORDER, TEAM_LABEL, type RoleId, type Team } from "@/lib/roles";

function PlayActions() {
  const t = useTranslate();
  return (
    <div className="info-actions">
      <Link className="btn primary" href="/play#host" scroll={false}>{t("Tạo phòng")} <ArrowRight size={17} aria-hidden="true" /></Link>
      <Link className="btn" href="/play">{t("Vào phòng")}</Link>
    </div>
  );
}

export function AboutPage() {
  const t = useTranslate();
  return (
    <article className="info-page">
      <header className="info-lead">
        <div>
          <h1>{t("Giới thiệu WereWolf")}</h1>
          <p>{t("WereWolf là trò suy luận xã hội cho 3–20 người chơi và một quản trò. Điện thoại giữ lá bài và lượt của mỗi người. Cuộc tranh luận diễn ra ngay quanh bàn.")}</p>
        </div>
        <img className="info-cover" src="/guide/table-night.webp" width={1440} height={960} alt={t("Nhóm bạn chơi Ma Sói và tranh luận quanh bàn")} />
      </header>
      <section className="info-section" aria-labelledby="table-and-phone">
        <h2 id="table-and-phone">{t("Một bàn chơi, hai cách tương tác")}</h2>
        <div className="info-reading">
          <h3>{t("Quanh bàn")}</h3>
          <p>{t("Nghe quản trò gọi vai, quan sát phản ứng của nhau và thuyết phục cả làng trước khi bỏ phiếu.")}</p>
          <h3>{t("Trên điện thoại")}</h3>
          <p>{t("Quét QR hoặc nhập mã để vào bàn. Mở lá bài bí mật của bạn, xem giờ còn lại và gửi lựa chọn khi đến lượt.")}</p>
        </div>
      </section>
      <section className="info-section" aria-labelledby="sides-title">
        <h2 id="sides-title">{t("Các phe trong làng")}</h2>
        <ul className="info-roles">
          {([
            ["villager", "Phe Dân làng", "Suy luận và bỏ phiếu để loại hết Sói."],
            ["wolf", "Phe Ma Sói", "Che giấu thân phận ban ngày và cùng bầy chọn mục tiêu ban đêm."],
            ["piper", "Phe thứ ba", "Mỗi vai có điều kiện thắng riêng. Người thổi sáo thắng khi tất cả người sống khác đã bị bỏ bùa."],
          ] as const).map(([role, title, description]) => (
            <li key={role}>
              <img src={`/roles/${role}.webp`} width={672} height={448} alt="" loading="lazy" />
              <h3>{t(title)}</h3>
              <p>{t(description)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="info-section" aria-labelledby="deck-editor">
        <h2 id="deck-editor">{t("Tự chỉnh bộ vai")}</h2>
        <div className="info-reading">
          <p>{t(`Có ${ROLE_ORDER.length} vai và ${PRESETS.length} bộ mẫu. Quản trò có thể tăng giảm Sói, thêm phe thứ ba và kiểm tra tổng số lá trước khi chia.`)}</p>
          <p>{t("Khi có người vào hoặc rời bàn, sảnh báo số lá thiếu hoặc thừa để quản trò điều chỉnh.")}</p>
          <ul className="info-presets">{PRESETS.map(preset => <li key={preset.id}>{t(preset.name)}</li>)}</ul>
        </div>
        <img className="info-screenshot" src="/guide/deck-editor.webp" width={765} height={803} loading="lazy" alt={t("Màn hình tự chỉnh bộ vai của quản trò")} />
      </section>
      <section className="info-section" aria-labelledby="phone-modes">
        <h2 id="phone-modes">{t("Hai chế độ điều khiển ván")}</h2>
        <div className="info-reading">
          <h3>{t("Người chơi thao tác trên điện thoại")}</h3>
          <p>{t("Quản trò mở từng lượt. Các vai được hỗ trợ có thể gửi lựa chọn trên máy, và người còn sống bỏ phiếu khi hết giờ thảo luận.")}</p>
          <p>{GUIDED_ROLES.map(id => t(ROLES[id].name)).join(" · ")}</p>
          <h3>{t("Quản trò nhập kết quả")}</h3>
          <p>{t("Dành cho bộ có vai chưa hỗ trợ thao tác trên điện thoại, như các vai phe thứ ba. Mọi người vẫn nhận bài riêng, còn quản trò ghi lựa chọn và xử lý những luật cần can thiệp.")}</p>
        </div>
      </section>
      <section className="info-section" aria-labelledby="privacy-title">
        <h2 id="privacy-title">{t("Quyền xem thông tin trong phòng")}</h2>
        <div className="info-reading">
          <p>{t("Mỗi thiết bị người chơi chỉ nhận vai của chính mình. Khi công bố kết quả, cả bàn thấy người bị loại. Quản trò có màn hình riêng để xem nguyên nhân và nhật ký.")}</p>
          <p>{t("Mỗi phòng có mã và QR riêng. Người chơi chọn VI hoặc EN trên từng máy, độc lập với ngôn ngữ cả bàn đang dùng.")}</p>
          <Link className="landing-more" href="/how-to-play">{t("Đọc hướng dẫn đầy đủ")} <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
      </section>
      <PlayActions />
    </article>
  );
}

const featuredRoles: RoleId[] = ["wolfchief", "cursed", "seer", "guard"];
const roleCatalog = [...featuredRoles, ...ROLE_ORDER.filter(id => !featuredRoles.includes(id))];
const factions: (Team | "all")[] = ["all", "village", "wolf", "solo"];

export function RolesPage() {
  const t = useTranslate();
  const [faction, setFaction] = useState<Team | "all">("all");
  const [search, setSearch] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const query = searchable(search.trim());
  const roles = roleCatalog.map(id => ROLES[id]).filter(role =>
    (faction === "all" || role.team === faction) && searchable(`${role.name} ${t(role.name)}`).includes(query),
  );

  return (
    <article className="info-page role-library">
      <header className="info-lead">
        <h1>{t("Chức năng từng lá bài")}</h1>
        <p>{t("Tra phe, năng lực và luật của từng lá trước khi chia bài.")}</p>
      </header>
      <div className="role-library-tools">
        <div className="role-filter" role="group" aria-label={t("Lọc theo phe")}>
          {factions.map(team => (
            <button type="button" key={team} className={`chip ${team === faction ? "on" : ""}`} aria-pressed={team === faction}
              onClick={() => setFaction(team)}>
              {t(team === "all" ? "Tất cả" : TEAM_LABEL[team])}
            </button>
          ))}
        </div>
        <label>{t("Tìm lá bài")}
          <input ref={searchInput} name="role-search" type="search" autoComplete="off" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
      </div>
      <p className="role-library-count" role="status">{t(`Hiển thị ${roles.length} / ${ROLE_ORDER.length} lá`)}</p>
      {roles.length === 0 && (
        <div className="role-empty">
          <p>{t("Không có lá bài nào khớp với bộ lọc.")}</p>
          <button className="btn" type="button" onClick={() => {
            setSearch("");
            setFaction("all");
            searchInput.current?.focus();
          }}>{t("Xóa bộ lọc")}</button>
        </div>
      )}
      <ul className="role-library-grid">
        {roles.map(role => (
          <li key={role.id} className="role-library-card">
            <img src={`/roles/${role.id}.webp`} alt="" width={506} height={335} loading="lazy" />
            <div className="role-library-card-copy">
              <span className={`tag ${role.team}`}>{t(TEAM_LABEL[role.team])}</span>
              <h2>{t(role.name)}</h2>
              <p>{t(role.short)}</p>
              <details>
                <summary aria-label={t(`Luật chi tiết · ${t(role.name)}`)}>{t("Luật chi tiết")}</summary>
                <ul>{role.rules.map(rule => <li key={rule}>{t(rule)}</li>)}</ul>
              </details>
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

const guidedSteps = [
  ["Nhắm mắt", "30 giây", "Quản trò bắt đầu đêm để cả bàn nhắm mắt."],
  ["Lượt từng vai", "Quản trò điều khiển", "Quản trò đọc lời gọi, mở lượt trên điện thoại rồi bấm Tiếp khi đã nhận lựa chọn."],
  ["Tin buổi sáng", "15 giây", "Mọi người mở mắt và xem thông báo ai bị loại."],
  ["Thảo luận", "3 hoặc 5 phút", "Cả bàn tranh luận trực tiếp. Quản trò chọn thời lượng trước khi chia vai."],
  ["Bỏ phiếu", "30 giây", "Người còn sống gửi phiếu. Hòa phiếu hoặc không có phiếu hợp lệ thì không ai bị loại."],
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
        <h2 id="round-title">{t("Một vòng chơi trên điện thoại")}</h2>
        <div className="info-round-layout">
          <ol className="info-timeline">
            {guidedSteps.map(([title, time, description]) => (
              <li key={title}>
                <h3>{t(title)}</h3>
                <span className="info-step-time">{t(time)}</span>
                <p>{t(description)}</p>
              </li>
            ))}
          </ol>
          <img className="info-screenshot" src="/guide/phone-vote.webp" width={603} height={1065} alt={t("Màn hình bỏ phiếu trên điện thoại trong WereWolf")} loading="lazy" />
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
