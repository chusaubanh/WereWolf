# WereWolf — SPEC-08: Deck Collection & Game Lobby

**Trạng thái:** Proposed / Ready for implementation theo các điều kiện bên dưới  
**Baseline:** `6170e1bfc3a6565a899c7fc1e4631cce02996dd4` (ZIP WereWolf-6170e1b)  
**Phạm vi:** Product refinement, Game Settings, Deck Collection, public Deck Showcase, Manual-only gameplay  
**Đối tượng:** AI coding agent triển khai trên repo hiện tại  
**Ngôn ngữ:** UI VI/EN, tài liệu triển khai tiếng Việt

> Số hóa bộ bài, không số hóa hành vi chơi. WereWolf là công cụ chơi Ma Sói trực tiếp, không phải game multiplayer online tự vận hành.

## 1. Mục tiêu và quyết định sản phẩm

- Quản trò bắt buộc phải có trong mọi ván. Người chơi trao đổi, chỉ tay, bỏ phiếu và sử dụng kỹ năng ngoài đời; quản trò ghi nhận, xử lý và công bố bằng God View.
- Nâng cấp lobby thành **Custom Game Lobby / Match Setup**, không phải một trang form quản trị. Quản trò vừa chờ thành viên vừa chọn bộ bài, chọn nhân vật và kiểm tra cấu hình.
- Người chơi sau khi chọn ghế nhìn thấy thành viên, ghế còn trống và cấu hình công khai được quản trò cập nhật. Không có nút Ready, không có quyền sửa Game Settings.
- Bộ bài là một sản phẩm/collection có luật và danh mục riêng, lấy cảm hứng từ các bộ bài vật lý. Không đồng nhất deck với preset theo số người.
- Có ba collection có thể chơi: Truyền thống, Mở rộng, Hai Mặt (Double You). Hai Mặt hiện chưa có code trong baseline; phải triển khai ruleset phù hợp, không giả định đã tồn tại.
- Thêm mục **Bộ bài / Decks** vào navbar công khai, có trang giới thiệu từng deck và danh mục nhân vật.
- Hoàn thiện thư viện nhân vật và assets phù hợp với các collection hỗ trợ. Tái sử dụng hình hiện có nếu đạt chuẩn; tạo hình mới đồng bộ theme khi thiếu.
- Loại bỏ Guided Mode khỏi luồng mới; bảo toàn Manual V2, các cơ chế kiểm tra, giải quyết kỹ năng, bỏ phiếu, tổng kết và rematch.

### 1.1 Không thuộc phạm vi

Không triển khai Workshop, Village View, Soundboard, matchmaking, voice chat, AI quản trò, chế độ không cần quản trò, tài khoản bắt buộc, quảng cáo, offline/LAN, hệ thống sự kiện New Moon đầy đủ hoặc nghề nghiệp/công trình The Village. Không đổi transport, framework hay database chỉ vì UI mới. Không sao chép artwork/branding thương mại của các bộ bài vật lý.

### 1.2 Tài liệu và điều kiện bắt đầu

Đọc `AGENTS.md` và guide Next.js được yêu cầu, `Spec/WereWolf-God-View-spec.md`, SPEC-02, SPEC-03, SPEC-06, SPEC-07, test và code hiện tại. Nếu HEAD khác baseline, đối chiếu diff trước khi sửa; bảo toàn mọi thay đổi mới. Nếu CodeGraph hoặc Graphify đã được cấu hình, tận dụng index để tra cứu dependency; không cài thêm dịch vụ bắt buộc chỉ để thực hiện spec.

## 2. Audit baseline và điểm tích hợp

| Thành phần hiện tại | Thay đổi yêu cầu |
|---|---|
| `components/SiteNav.tsx` (`siteLinks`, `SiteFooter`) | Thêm `/decks`, VI/EN, active state và mobile nav; không phá menu hiện có |
| `app/(info)/`, `components/InfoPages.tsx` | Tạo trang Deck Showcase theo layout công khai hiện hữu; liên kết qua lại `/features` và `/how-to-play` |
| `app/host/[code]/page.tsx` | Tách layout lobby thành HostLobby/MatchSetup, giữ controller và xác thực host |
| `components/DeckBuilder.tsx` | Tái sử dụng editor, preset, search/filter, số lượng, review, warning; thay UI và phạm vi role theo deck |
| `app/p/[code]/page.tsx` | Giữ join/seat; sau khi có ghế dùng PlayerLobby read-only; giữ role reveal/HUD/finished |
| `lib/roles.ts`, `lib/english.ts`, `lib/translate.ts` | Registry 30 vai hiện có, dữ liệu song ngữ; bổ sung vai thiếu và metadata theo nguồn luật |
| `lib/deck.ts` | `DeckConfig`, `LobbyDeck`, `readDeckConfig`, `validateDeck`: hỗ trợ collection, ruleset, pool và migration |
| `app/api/room/route.ts` | Giữ `updateDeck`, `reviewDeck`, `deal`, `rematch`, revisions, CAS, HMAC, receipts; thêm public lobby projection |
| `lib/game.ts`, `lib/manual.ts`, `lib/manual-day.ts` | Adapter thân phận nhiều lá, giữ hành vi single-role, host quyết định |
| `lib/hud.ts`, `components/GameHud.tsx` | Giữ HUD manual, bỏ nhánh Guided khỏi luồng mới |
| `lib/recap.ts`, `components/FinishedGame.tsx` | Hỗ trợ reveal nhiều lá; giữ cổng công bố cuối ván |
| `lib/client.ts`, `lib/store.ts`, Cloudflare worker | Dùng transport, polling fallback, CAS hiện tại |
| `lib/guided.ts`, `components/GuidedRoom.tsx` | Deprecate, sau đó xóa theo điều kiện migration tại §9 |
| `public/roles/`, CSS/font/theme hiện có | Kiểm kê assets, thêm deck covers và minh họa thiếu, không làm lại hàng loạt vô lý |

Baseline có `Roles = Record<string, RoleId>`, một ghế một vai. `DeckConfig` có `composition`, `mode`, `discussionMinutes`, `presetId`. `LobbyDeck` có `deckRevision`, `rosterRevision`, `config`, `eligibleSeats`. `updateDeck` chưa trả `_notify: true`, GET player chưa có lobbyDeck. `deal` hiện shuffle một danh sách và ánh xạ theo ghế; không dùng nguyên xi với hai lá. Đây là các điểm cần xử lý thực tế, không phải lý do xây engine mới hoàn toàn.

## 3. Deck Collection: mô hình và phạm vi luật

### 3.1 Ba bộ bài

| ID ổn định | Tên VI / EN | Loại | Cấu hình |
|---|---|---|---|
| `classic` | Ma Sói Truyền Thống / Classic | 1 lá/người | Vai quen thuộc, ruleset single-role hiện tại; hiển thị rõ đây là bộ WereWolf tuyển chọn |
| `expanded` | Ma Sói Mở Rộng / Expanded | 1 lá/người | Classic + danh mục vai mở rộng tương thích, bảo toàn toàn bộ 30 vai hiện tại |
| `double-face` | Ma Sói Hai Mặt / Double Face | 2 lá/người | Hai biến thể Double You: một vai công khai + phe bí mật, hoặc hai lá bí mật |

Tên trên là tên hiển thị mặc định. Không bắt buộc tên tiếng Anh giả tưởng như The Origins / The Awakening; có thể dùng làm subtitle nếu phù hợp art direction. Không giới thiệu Expanded như bản sao đầy đủ của New Moon, Characters, The Village hay Ultimate Werewolf.

**Collection ≠ preset ≠ role ≠ ruleset.** Collection xác định catalog và phương thức chơi; preset là số lượng lá đề xuất theo số người; role là nhân vật; ruleset định nghĩa cách chia, quyền nhìn, kỹ năng và kết thúc. `Cơ bản/Nâng cao` trong phần setup chỉ là mức hiển thị tùy chỉnh. Hai Mặt có hai lựa chọn luật riêng, gọi rõ tên để không nhầm với mức setup.

### 3.2 Registry dùng chung

Đề xuất `lib/decks/registry.ts`, `classic.ts`, `expanded.ts`, `double-face.ts`, `lib/identity.ts` (tên file có thể điều chỉnh theo dependency thực tế). Registry thuần dữ liệu, không import UI/browser/server secret; dùng chung client/server/public pages. Ví dụ hợp đồng, không phải code bắt buộc nguyên văn:

```ts
type DeckId = 'classic' | 'expanded' | 'double-face';
type RulesetId = 'single-role' | 'double-public-role' | 'double-secret-roles';
interface DeckDefinition {
  id: DeckId;
  name: { vi: string; en: string };
  description: { vi: string; en: string };
  rulesets: readonly RulesetId[];
  defaultRuleset: RulesetId;
  allowedRoleIds: readonly RoleId[];
  minPlayers: number;
  maxPlayers: number;
  presetIds: readonly string[];
  artwork: { cover: string; hero: string; emblem?: string; accent: string };
  rulesVersion: number;
}
```

- Một ID vai có thể thuộc nhiều bộ; nếu kỹ năng khác nhau thật sự, dùng override theo ruleset/version có tài liệu, không ghi đè luật global.
- Mỗi ruleset có hàm `expectedCards`, `suggestComposition`, `validate`, `deal`, `resolveIdentity`, `getPublicRoles` và các policy cần thiết. Không tạo 3 bản sao engine.
- Preset hiện hữu tiếp tục dùng nếu tất cả vai và số lượng hợp lệ; không âm thầm lọc rồi mất cân bằng. Preset không phù hợp thì ẩn hoặc giải thích và đề xuất cấu hình hợp lệ.
- Giữ khoảng hỗ trợ single-role hiện có (phòng 3–20, các điều kiện validation thực tế vẫn áp dụng). Double Face giới hạn 7–9 người ở luật gốc cho P0; mở rộng số người chỉ khi có preset và kiểm thử chứng minh tính hợp lệ. Giới hạn nằm ở registry, không hardcode riêng trong UI.
- Mọi deck được quảng bá là chơi được phải có quy trình chia bài, xử lý, bảo mật và tổng kết hoàn chỉnh; nếu ruleset chưa sẵn sàng thì không cho deal và hiển thị trạng thái rõ ràng, không dùng dữ liệu giả.

### 3.3 Ma Sói Hai Mặt: phạm vi và nguồn luật

Nguồn tham khảo: New Moon, mục 5 Double “You”. Đây là một biến thể trong sách luật, được đóng gói thành collection độc lập **trong WereWolf**, không tuyên bố là một sản phẩm thương mại độc lập. Không thêm cơ chế hai mạng/đổi vai khi chết.

- **Vai công khai / Public role:** `N` lá chức năng (Tiên tri, Thợ săn, Phù thủy, Cupid, Bảo vệ, Già làng, Kẻ thế tội, tối đa 2 Dân làng theo luật tham khảo) và `N` lá phe (2 Sói, còn lại Dân ở 7–9 người). Shuffle độc lập từng pool bằng random phía server. Phe bí mật quyết định phe chiến thắng; vai công khai không đổi phe. Không đưa Thief, Little Girl, Idiot, Piper vào danh mục này. Một người có thể là Tiên tri công khai nhưng thuộc Sói bí mật.
- **Hai vai bí mật / Secret roles:** chuẩn bị các lá tương ứng như biến thể trên, gộp và shuffle rồi chia 2 lá/người. Ít nhất một lá Sói thì người đó là Sói; giữ kỹ năng của lá còn lại. Hai vai chức năng cùng người có thể cùng sử dụng. Tất cả lá riêng tư trước công bố. Số lá Sói khác số người Sói nếu hai lá Sói vào cùng ghế; không được bí mật chia lại để cưỡng ép hai người Sói, trừ khi có house rule riêng được công bố (ngoài phạm vi P0).
- Mỗi ghế có một trạng thái sống/chết, một quyền bỏ phiếu mặc định; các ngoại lệ kỹ năng theo luật, không mặc định hai mạng hoặc hai phiếu.
- Luật chi tiết tương tác đặc biệt (Cupid/lovers, mất kỹ năng khi Già làng bị xử, Tiên tri thấy phe, xử lý kết quả sau chết, Kẻ thế tội) phải được ghi thành bảng quyết định, có nguồn và test. Nếu chưa có quy tắc xác định từ nguồn, ghi rõ quy ước WereWolf và yêu cầu duyệt trước khi mở tính năng, không tự suy diễn luật chính thức. Không áp dụng quy tắc parity hiện tại nếu xung đột với điều kiện thắng ruleset; tách policy xác định thắng và phe thực tế.
- Giới hạn vai tương thích Double Face không đồng nghĩa xóa các vai này khỏi Expanded. Không mở tùy ý toàn bộ vai solo, chuyển phe hoặc nhân bản kỹ năng chưa kiểm thử trong Double Face.

Nguồn: [New Moon rulebook, Asmodee, mục 5](https://images-cdn.asmodee.us/filer_public/52/28/5228a257-b6d8-46b5-b282-d732eff97706/kg02_rules.pdf), [bản văn bản để đối chiếu](https://www.rulespal.com/the-werewolves-of-millers-hollow-new-moon/rulebook). Các mô tả trên là diễn giải, không phải chép sách luật. Phần trích xuất văn bản của sách luật đã được kiểm tra; ảnh trang PDF không tải được trong lần soạn spec.

## 4. Host Lobby — Match Setup

### 4.1 Layout desktop

```text
┌────────────────────────────────────────────────────────────────┐
│ WEREWOLF / MATCH SETUP          Room 8K2M [QR] [Copy] [Language]│
├─────────────────────────────────────────────────┬──────────────┤
│ [Bộ bài] [Nhân vật] [Luật chơi]                  │ THÀNH VIÊN   │
│                                                 │ 08 / 10      │
│  Hero / artwork của deck đang chọn              │ #01 Minh     │
│  Tên deck, mô tả, luật chính, số lá/người        │ #02 Huy      │
│                                                 │ ...          │
│  [Classic cover] [Expanded cover] [Double Face] │ #09 Trống    │
│                                                 │ #10 Trống    │
│  Nội dung theo tab: catalog / composition / rule│ Mời / quản lý│
├─────────────────────────────────────────────────┴──────────────┤
│ Bộ bài · 10 lá / 8 người đang ngồi · Thiếu 2 ... [Kiểm tra/chia]│
└────────────────────────────────────────────────────────────────┘
```

- Main area ưu tiên game settings, sidebar ghế luôn hiện diện ở desktop. Header mã phòng, QR hiện tại, copy link, điều chỉnh số ghế và kick có xác nhận. Không đánh dấu online nếu không có presence thực; ghi “đã vào ghế”/“trống”.
- Không biến tab thành wizard bắt buộc tuần tự; đổi tab không mất draft. Quản trò có thể chọn deck, role, luật trong bất kỳ thứ tự nào hợp lệ, kể cả chưa có thành viên.
- Hero vừa đủ lớn, artwork hòa vào background và có overlay bảo đảm tương phản; không chiếm hết màn hình. Deck selector dạng cover card, có selected state, tên rõ ràng, tag thể loại, số lá/người, độ khó nếu có cơ sở, số người hỗ trợ. Đổi deck cập nhật hero/accent/catalog đồng nhất; hỏi xác nhận nếu thay đổi làm mất cấu hình đã chỉnh. Không tự bỏ vai không tương thích mà không thông báo.
- Tab Nhân vật: lưới card artwork phân theo Dân/Sói/Riêng (hoặc pool theo Double Face), số lượng +/− rõ ràng, tìm kiếm VI/EN, filter đã chọn/toàn bộ/tương thích, tooltip hoặc detail sheet luật. Có chế độ danh sách gọn cho điện thoại. Giữ logic tự bù Dân làng hiện có theo policy deck; thao tác sửa phải có phản hồi rõ.
- Composition summary: tổng lá, phân bố phe (Double Face bí mật chỉ gọi là số lá phe Sói hoặc ước tính, không giả định số người Sói), preset, lỗi và cảnh báo. Giữ flow review của SPEC-07; cảnh báo manual-only role phải được xác nhận.
- Tab Luật: xem luật deck, chọn biến thể Hai Mặt, giữ thời gian thảo luận 3/5 phút hiện có nếu chưa mở rộng schema, các luật thực sự được hỗ trợ. Không thêm checkbox giả chỉ đổi UI mà không có semantics trong God View/Mortal View. Có thể thêm rule về lật bài khi chết sau khi implement đầy đủ policy, mặc định bảo toàn hành vi cũ. Không đưa Guided vào tab này.
- Footer action sticky: tình trạng lưu, ghế, đủ/thiếu lá, review và CTA chia bài. Khi roster chưa đủ so với số ghế dự kiến, dùng nhãn rõ “8/10 ghế đã có người”, không mặc định 10 người sẽ được chia. Quyết định cuối dựa `eligibleSeats` server + validation; nếu cho bắt đầu khi còn ghế trống thì giữ hành vi SPEC-07 và yêu cầu review số người thực tế, không tự ép chờ đầy.

### 4.2 Responsive và tương tác

Desktop 1280+: main + sidebar (sidebar khoảng 260–320px, tùy content). Tablet: sidebar thu gọn hoặc xếp dưới header. Mobile 360–430px: header gọn, thành viên tóm tắt + panel mở rộng, tab sticky, card grid 2 cột hoặc list, footer CTA không che nội dung/safe-area. Kiểm tra 320px không overflow.

Transition deck nhẹ 150–250ms (chỉ opacity/transform), tôn trọng `prefers-reduced-motion`; focus visible, keyboard tab, control label đúng, target tối thiểu khoảng 44px, không dùng màu làm dấu hiệu duy nhất. Tất cả trạng thái có nội dung VI/EN. Không thêm hiệu ứng âm thanh tự phát.

## 5. Player Lobby — Read-only

Trước khi chọn ghế giữ flow hiện tại (QR/deep link, nhập tên, chọn ghế). Sau khi chọn thành công, hiển thị:

1. Mã phòng, ghế của bạn, tên bạn, trạng thái kết nối/thử lại thực tế.
2. Thành viên `8/10`, `2 ghế trống`, danh sách/sơ đồ ghế theo đúng số ghế; làm nổi bật ghế của mình; cập nhật người vào/rời/đổi ghế. Không thêm trạng thái Ready.
3. Deck đang chọn: artwork, tên, biến thể luật, số lá dự kiến, trạng thái “Quản trò đang thiết lập” / “Đã lưu cấu hình”. Role counts công khai, nếu chưa chọn hiển thị empty state; không hiện role được gán, preview shuffle hoặc dữ liệu bí mật.
4. Tóm tắt luật công khai thực sự có hiệu lực, xem chi tiết luật nhân vật nếu cần (không ép thao tác). Các chi tiết không công khai của ruleset không đưa lên lobby.
5. Dòng trạng thái chờ chia bài; giữ đổi/rời ghế theo quyền hiện tại. Khi deal thành công, chuyển tự động sang Mortal View, không bắt người chơi tải lại.

Không cung cấp editor, nút ready, voting/skill actions hoặc quyền xem host draft chưa lưu. Player Lobby là bản projection công khai của **cấu hình server đã commit**, không phải bản sao local state host. Khi lỗi mạng, giữ dữ liệu xác nhận gần nhất và ghi đang kết nối lại; không reset ghế.

## 6. Public Deck Showcase — Navbar và trang giới thiệu

- Thêm `['/decks', 'Bộ bài']` vào `siteLinks` trong `components/SiteNav.tsx`, dịch `Decks`. Thứ tự đề xuất: Giới thiệu / Chức năng / Bộ bài / Hướng dẫn / Ủng hộ. Tận dụng `SiteFooter` để hiển thị nhất quán, kiểm tra navbar desktop/mobile, active state và accessibility.
- Tạo `app/(info)/decks/page.tsx` (hoặc route tương đương giữ đúng conventions). Title, metadata VI/EN theo cơ chế repo hiện tại. Dùng layout công khai có sẵn, không yêu cầu token/room/account.
- Hero “Khám phá các bộ bài” + grid cover ba collection, mỗi card có tên, mô tả thực chất, số người được hỗ trợ, số lá/người, loại luật, độ khó nếu đã xác định.
- Chi tiết từng deck có thể dùng `/decks/[deckId]` (ưu tiên URL chia sẻ được) hoặc section anchor nếu phù hợp cấu trúc repo. Hiện luật tóm tắt, nhân vật thuộc deck có art và mô tả, khác biệt với deck khác; Hai Mặt minh họa hai lá và ví dụ Tiên tri/Sói, phân biệt rõ hai biến thể.
- Chỉ sử dụng registry/policy/role catalog chung. Không hardcode lần thứ hai tên, số người, vai, card count hoặc support state. `/features` tiếp tục là thư viện chức năng/vai, liên kết từ role sang collection phù hợp và ngược lại nếu hợp lý; không xóa nội dung cũ.
- CTA “Chơi ngay” tới `/play`. Nếu truyền deck preference qua query, chỉ preselect khi host tạo phòng mới và phải validate; không tự thay cấu hình phòng đã tồn tại. Nếu chưa hỗ trợ preselect, CTA trung thực là mở trang tạo phòng.
- Giữ navbar trong phòng theo hành vi hiện có; bảo đảm đi ra trang public không vô tình xóa token, đổi ghế hoặc reset ván. Không quảng bá deck chưa playable như đã hoàn thành. Không dùng packaging/hình ảnh thương mại bên ngoài nếu chưa có quyền.

## 7. Server state, synchronization và tính toàn vẹn dữ liệu

### 7.1 Hợp đồng cấu hình

Nâng cấp `DeckConfig` theo schema version; giữ `composition` với single-role, dùng discriminated union cho Double Face, không ép 2N vào validation single-role. Ví dụ hợp đồng đề xuất:

```ts
type MatchConfig = {
  schemaVersion: 2;
  deckId: DeckId;
  rulesVersion: number;
  discussionMinutes: 3 | 5;
  presetId?: string;
} & (
  | { ruleset: 'single-role'; composition: Composition }
  | { ruleset: 'double-public-role'; abilities: Composition;
      alignments: { villager: number; wolf: number } }
  | { ruleset: 'double-secret-roles'; composition: Composition }
);
```

Secret-roles phải validate thành phần theo pool nguồn đã xác định, không cho phép pool tùy ý chỉ vì tổng đúng. Nếu cần giữ `mode: 'manual'` trong wire schema để giảm migration, chỉ chấp nhận manual với cấu hình mới; không để nó là user-facing option. Parser strict: allowlist deck/ruleset/role keys, số nguyên an toàn, giới hạn count, kích thước body hữu hạn. Điều chỉnh cap 4096 chỉ khi cần thiết và có test. Registry server là nguồn xác thực cuối cùng; không tin tổng lá, danh mục, version hoặc phép kiểm tra từ client.

### 7.2 Draft vs committed match

- Draft được lưu tại server bằng `updateDeck`, vẫn giữ CAS, host token, `gameNo`, `deckRevision`, `rosterRevision`. Tất cả thay đổi deck/ruleset/preset/role/rule phải tăng deckRevision nếu nội dung thay đổi. Không tăng revision do đọc hoặc no-op.
- Cấu hình draft có thể thiếu/dư lá hoặc chưa đủ người; cho lưu nếu schema an toàn và role thuộc deck. Chặn review/deal cho đến khi cấu hình hợp lệ với roster thực tế. Không làm người dùng không thể chọn deck khi chưa có thành viên.
- `reviewDeck` xác thực cả hai revisions, rules version, composition/pools, eligible seat set và cảnh báo. HMAC ký canonical config và snapshot theo cơ chế hiện tại, có thể tăng namespace version; mọi thay đổi sau review vô hiệu hóa reference. `deal` revalidate cùng snapshot rồi commit atomic; idempotent retry không chia lại.
- Số ghế dự kiến và số người đủ điều kiện là hai khái niệm khác nhau. Roster thay đổi phải cập nhật summary, gợi ý cân bằng lại và invalidate review; không tự thay đổi danh sách nhân vật của host mà không có policy rõ ràng. Xử lý ghế không liên tục, người ra/vào, đổi ghế và kick.
- Khi deal, lưu immutable `matchConfig`/version và identity assignments theo gameNo; cấm sửa deck đang chơi. `rematch` giữ cấu hình trước làm draft có thể sửa, giữ token/ghế, xóa toàn bộ identity/game/recap cũ theo quy tắc hiện tại; mọi request stale bị từ chối.

### 7.3 Public Lobby State

Thêm DTO allowlist riêng, không trả `Room` hoặc spread object chứa thông tin bí mật cho player:

```ts
interface PublicLobbySettings {
  gameNo: number;
  deckRevision: number;
  rosterRevision: number;
  seatCount: number;
  eligibleSeats: number;
  config: null | {
    deckId: DeckId;
    ruleset: RulesetId;
    rulesVersion: number;
    plannedRoleCounts: Composition;
    // Chỉ thêm pool counts nếu chính ruleset xác định là công khai.
    publicRuleSummary: { discussionMinutes: 3 | 5 };
  };
}
```

- Trả `lobbySettings` từ GET player khi status lobby và token có ghế hợp lệ; room code không thay thế xác thực. Giữ contract roster hiện có. Không gửi host token, seat token khác, review reference, hidden seed/order, identity chưa chia, private logs/night draft/day draft/preview.
- `updateDeck` trả `_notify: true` khi commit config thay đổi; các luồng seat/leave/config/kick/rematch/deal tiếp tục notify. Cloudflare WebSocket chỉ báo có thay đổi như cơ chế hiện tại, client fetch projection phù hợp; không broadcast secret payload. Redis/polling fallback vẫn hoạt động.
- Debounce lưu khoảng 300–500ms, serialize request theo revision, coalesce thay đổi liên tiếp, flush khi đổi tab/review/deal nếu còn pending; tránh gửi request cũ chồng lên draft mới. Hiển thị “Đang lưu”, “Đã lưu”, “Không thể lưu / Thử lại”, conflict 409 có tải lại hoặc xử lý rõ ràng. Không xem local edit chưa commit là trạng thái công khai.
- Client bỏ response cũ theo gameNo/revision/request sequence. Khi WebSocket mất, chuyển polling hiện tại, reconnect và resync; không thêm transport mới. Kiểm tra 20 player nhận update mà không phải reload, không tạo request storm.

## 8. Identity adapter và tích hợp God View / Mortal View

### 8.1 Migration an toàn từ một vai

Baseline `Roles` ánh xạ ghế tới `RoleId`; dùng adapter có thể đọc cả record cũ và identity mới, hoặc chuyển schema ở một ranh giới normalize rõ ràng. Không duy trì hai nguồn truth có thể lệch nhau. Ví dụ:

```ts
interface PlayerIdentity {
  cards: readonly { instanceId: string; roleId: RoleId; purpose: 'role' | 'alignment' }[];
  // Phe gốc suy ra từ ruleset + cards, phe hiệu lực còn phụ thuộc game state.
}
```

Các helper cần có (tên tùy repo): `getIdentity`, `getPlayerRoles`, `getFaction`, `isWolfSeat`, `hasRolePower`, `getNightHolders`, `getSeerResult`, `getVisibleCards(viewer, phase)`. Tách ba khái niệm phe chiến thắng, tham gia săn mồi và kết quả Tiên tri (không đồng nhất chúng: minion, sorcerer, whitewolf, lycan trong game cũ là các phản ví dụ). Cập nhật game conversion, lovers, skill disable, dead, pendingHunter; xác định power state theo ghế + kỹ năng/card instance khi cần, không dùng global flag nếu có thể xuất hiện nhiều người giữ cùng kỹ năng. Không chọn `cards[0]` như workaround để chạy qua code cũ.

### 8.2 God View

- Giữ Manual V2 server-authoritative: host ghi nhận hành động, preview, xác nhận publish đêm/ngày, xử lý Hunter, override, publish finish. Hệ thống có thể tính outcome theo luật nhưng không tự thực thi/auto advance khi chưa được host xác nhận.
- Header hiển thị deck/ruleset hiện tại. Seat card có cả hai lá (nếu Double Face), phe hiệu lực, trạng thái còn sống/chết và kỹ năng khả dụng. Đối với single-role giữ UI và hành vi cũ, không thêm khoảng trống vô nghĩa.
- Night call order được xây theo role instances + ruleset; một người có thể xuất hiện nhiều bước. Không gọi vai chết hoặc mất kỹ năng trái luật. Quản trò có thể tra cứu mô tả đầy đủ và quy tắc tương tác.
- Bỏ phiếu/hành quyết vẫn theo ghế, không theo lá. Đếm người khi xét thắng, không đếm lá. Xử lý công bố và override có nhật ký rõ ràng, không tạo hai người chết từ một ghế mang hai lá.
- Với vai chưa auto-resolve, cung cấp host instructions và cơ chế ghi nhận outcome thủ công đúng kiểu Manual hiện có. Không giả vờ engine đã hiểu kỹ năng. Nếu outcome không thể biểu diễn bằng state/override hiện có, bổ sung tối thiểu state/event cần thiết trước khi đánh dấu vai playable.

### 8.3 Mortal View

- Giữ cơ chế giữ để xem, thả để úp, khóa khi blur/visibilitychange/pagehide, theo kiểm tra hiện có. Với hai lá, thiết kế vùng xem rõ ràng: hai lá hoặc chuyển qua lại trong vùng riêng tư; mặt sau không khác màu theo phe/role, accessible label khi úp không chứa vai bí mật.
- Public role variant: lá chức năng có thể hiển thị công khai cho các player hợp lệ khi đã chia; lá phe chỉ chủ ghế và host thấy trước thời điểm được phép lật. Secret roles variant: cả hai lá chỉ chủ ghế và host. Không có ảnh preload/DOM attribute công khai cho thân phận người khác.
- Một người chỉ nhận đúng dữ liệu mình được phép xem; việc úp lá là bảo mật khỏi người ngồi cạnh, không thay thế auth server. Không gửi toàn bộ assignments để lọc ở client.
- Tiếp tục hỗ trợ HUD, trạng thái sống/chết, role details, reload/rejoin. Không có GuidedPlayer, action targeting, nút vote hoặc skill UI dành cho người chơi.

### 8.4 End Game & Story Chronicle

Giữ gate công bố thắng, publicRevision, gameNo, pending hunter resolution, snapshot bất biến và recap idempotent. Mở rộng record cuối ván để lưu cả lá gốc, phe gốc/phe cuối, public/private status nếu cần và diễn biến thực sự đã ghi. Sau publish finish, người chơi đủ quyền thấy toàn bộ lá, winner và timeline theo SPEC-06; trước đó không được lộ thông tin. Legacy recap một lá vẫn hiển thị đúng. Không tự tạo sự kiện hoặc lời kể từ dữ liệu chưa ghi nhận.

## 9. Remove Guided Mode không phá ván đang chơi

- Xóa lựa chọn Manual/Guided khỏi lobby mới, từ chối `mode: guided` trong create/update/deal mới, gỡ CTA và nội dung quảng bá Guided khỏi landing, info pages, README, bản dịch.
- Audit `lib/guided.ts`, `components/GuidedRoom.tsx`, nhánh GuidedHost/GuidedPlayer trong host/player pages, `advanceClock`, `guidedAnswer`, `guidedNext`, các branch HUD, `supportsGuided`, preset filter, worker và test. Phân biệt thuật toán thực sự dùng chung với Guided-only; giữ phần dùng chung.
- Migration cấu hình lobby cũ thiếu `deckId`: nếu toàn bộ vai phù hợp Classic thì map Classic, còn lại Expanded; bảo toàn role counts, timer, preset nếu hợp lệ. Draft Guided cũ chuyển thành Manual và hiển thị thông báo rõ. Không chuyển active Guided state thành Manual giữa ván vì draft/night/vote semantics khác nhau.
- Triển khai an toàn: ngăn ván Guided mới trước, giữ compatibility path tối thiểu cho ván Guided đang hoạt động tới khi kết thúc hoặc hết TTL (kiểm tra TTL thật của cả Redis và Durable Object), sau đó xóa code/endpoint Guided-only. Nếu môi trường có thể xác nhận không tồn tại phòng Guided đang hoạt động, có thể xóa ngay. Không reset phòng silently. Tài liệu release ghi cách xử lý, không tuyên bố đã xóa hoàn toàn khi còn shim.
- Giữ `saveGame`/legacy Manual compatibility nếu còn phòng dùng; không xóa cùng Guided theo tên hoặc vì dùng chung component. Update test package scripts/CI sau khi thay bằng các test regression tương đương. Không bỏ coverage để làm CI xanh.

## 10. Role Catalog và kiểm kê nhân vật

- Baseline 30 role IDs là danh mục hợp nhất từ nhiều biến thể, không phải danh sách nguyên bản của một bộ thương mại. Giữ toàn bộ vai đã có trong Expanded và khả năng chơi cũ; Classic chọn subset phù hợp luật đã công bố, không tự đánh đồng tất cả role hiện có với bản vật lý gốc.
- Trước khi code thêm, tạo `Spec/role-coverage.md` (hoặc tài liệu tương đương) có matrix theo nguồn: bộ gốc, nhân vật New Moon, Characters, các vai WereWolf hiện có; cột ID chuẩn, tên VI/EN/alias, deck, loại bài (nhân vật/phe/chức vụ/sự kiện), nguồn luật/phiên bản, faction, night order, giới hạn, kỹ năng, interaction, auto-resolve hoặc host-managed, asset, test và trạng thái.
- Đối chiếu đầy đủ danh mục nhân vật của phạm vi Classic + Expanded đã chọn, không chỉ thêm vai phổ biến. Nguồn tham khảo ban đầu: [base game](https://www.asmodee.ca/en/product/werewolves-loups-garous/), [New Moon](https://www.asmodee.ca/en/product/werewolves-of-millers-hollow-the-new-moon/), [Characters](https://www.asmodee.ca/en/product/werewolves-of-millers-hollow-the-characters/), [The Pact](https://www.asmodee.ca/en/product/werewolves-of-millers-hollow-the-the-pact/). Dùng sách luật theo từng edition để xác minh; product pages không đủ cho logic. Kiểm tra các vai có khả năng thiếu như Thief, Big Bad Wolf, Wild Child, Wolf-Hound, Two Sisters, Three Brothers, Angel, Actor, Stuttering Judge, Knight with Rusty Sword, Devoted Servant, Fox, Bear Tamer, Gypsy, Town Crier; đây là danh sách rà soát, không phải khẳng định tất cả đều là role card cùng loại hoặc chưa tồn tại. Phân biệt chức vụ Sheriff/Mayor với role thực, không tạo duplicate ID theo alias. Các cơ chế nghề nghiệp/sự kiện ngoài phạm vi không được quảng bá là đã hỗ trợ.
- Khi thêm vai, cung cấp rules VI/EN tự viết, short + full rules, host instructions, wake condition/phase, max count, dependencies, faction/visibility/win, source, art. Phân biệt `supported`, `host-managed`, `planned`. Chỉ hai trạng thái đầu được chọn khi có validation và quy trình xử lý đầy đủ; planned chỉ xuất hiện nếu rõ ràng chưa chơi được, không tính là đã hoàn thành coverage.
- Thêm test cho mỗi vai mới; test interaction theo ma trận (đặc biệt đổi phe, tình nhân, nhiều kỹ năng, chết dây chuyền, mất quyền bỏ phiếu). Không cần tự động hóa toàn bộ nhưng không được bỏ qua trạng thái hoặc kết quả mà host cần ghi.
- Hoàn tất matrix là điều kiện nghiệm thu phần catalog; mọi ngoại lệ chưa hỗ trợ trong phạm vi đã chọn phải được ghi rõ và được người dùng chấp thuận trước khi tuyên bố “đầy đủ”. Không dùng số lượng vai để đánh giá chất lượng.

## 11. Art direction và design system

**Premium Gothic Game UI**: dark fantasy, medieval woodcut/engraving; tham chiếu theme hiện tại và assets `public/roles/*.webp`. Giữ nhận diện WereWolf, wordmark/font hiện hữu nếu phù hợp. Không biến UI thành tập hợp card viền vàng dày, glow, gradient và badge ngẫu nhiên. Ưu tiên hierarchy, khoảng thở, artwork nổi bật và controls gọn.

- Deck Classic: hổ phách/nâu đen, làng đêm; Expanded: tím trầm/ánh vàng, thế lực huyền bí; Double Face: đỏ sẫm/hổ phách, hai thân phận. Accent chỉ định hướng, đối chiếu CSS/tokens hiện có trước khi chốt; typography, background, border, spacing dùng chung. Màu faction độc lập với deck accent để không gây hiểu nhầm.
- Mỗi deck có cover dọc 2:3 và key visual ngang 16:9, biểu tượng riêng nếu cần; dùng cùng metadata cho Public Showcase, Host Lobby, Player Lobby. Có thể derive thumbnail từ art chính nếu không làm hỏng bố cục. Không đưa chữ vào ảnh; UI render chữ theo ngôn ngữ.
- Giữ hình nhân vật hiện tại (RoleCard dùng art 510×340, tỉ lệ 3:2) nếu đạt chất lượng; không kéo giãn thành 2:3. Khi cần card dọc dùng crop có kiểm tra hoặc thiết kế frame thích hợp; hình mới nhất quán về nét khắc, tương phản, mức chi tiết và framing. Tái sử dụng art giữa các deck nếu role giống nhau.
- Kiểm kê asset ID → path → tỉ lệ → nguồn/quyền → trạng thái, kiểm tra thiếu file và broken link; ảnh mới do dự án tạo hoặc có license phù hợp, không sao chép artwork/packaging nhà phát hành. Nếu agent không có công cụ tạo ảnh, bàn giao manifest + brief cho các asset còn thiếu và placeholder rõ ràng trong dev; không đánh dấu art complete hoặc ship placeholder như art chính thức.
- WebP/AVIF phù hợp pipeline, responsive sizes, khai báo dimensions chống layout shift, lazy load hình ngoài viewport, không tải cả catalog độ phân giải cao ngay lobby. Preload hero đã chọn vừa đủ; không preload art theo secret role qua public channel. Có fallback màu/icon nếu ảnh lỗi.
- Artwork phải có khả năng đọc trên điện thoại, contrast chữ tốt, màu không phải dấu hiệu duy nhất. Mặt sau lá bài đồng nhất trong ván, không phân biệt phe qua URL hiển thị hoặc pattern riêng tư.
- Không thay đổi homepage/global design ngoài phần cần thiết cho nav và deck discovery. So sánh screenshot trước/sau của landing, Host Lobby, Player Lobby, role reveal, God View và finished screen. Kiểm tra desktop/mobile và reduced motion.

## 12. Kế hoạch triển khai trong cùng SPEC (dependency order, không phải roadmap tính năng mới)

1. Audit HEAD, chạy baseline checks nếu có môi trường; lập matrix role và source, ghi lại contract API và test đang có. Chốt quy ước Hai Mặt chưa rõ trước khi implement ruleset tương ứng.
2. Registry + schema migration + Manual-only deprecation, mở rộng validation theo deck. Giữ Classic/Expanded chạy đúng với một lá; regression test trước khi đụng identity logic.
3. Host Lobby / Player Lobby và public lobby state realtime; tích hợp navbar `/decks` và public showcase dùng registry. Kiểm tra responsive, VI/EN, keyboard, UI states; không phụ thuộc asset chưa tạo.
4. Identity adapter + Double Face ruleset + God/Mortal/recap. Thực hiện unit/integration test cả hai biến thể; nếu còn blocker luật, không bật ruleset chưa an toàn.
5. Hoàn thiện vai/asset matrix, polish art/UX; migration Guided cleanup theo điều kiện ở §9; chạy toàn bộ test, kiểm tra security và deployment compatibility. Cập nhật README, tài liệu luật, release notes và giới hạn thực tế.

Các bước có thể commit nhỏ, review độc lập; không để branch ở trạng thái single-role bị hỏng. Không xóa spec cũ: ghi SPEC-08 supersedes chỉ các quyết định Guided và catalog/lobby bị thay thế. Không thay đổi AGENTS.md nếu không có yêu cầu.

## 13. Acceptance criteria / Definition of Done

Match Setup, sảnh người chơi và `/decks` dùng cùng registry Classic, Expanded và Hai Mặt. Ván mới dùng Manual. Phòng Guided đang chơi tiếp tục dùng luồng tương thích, còn bản nháp Guided cũ được đọc thành Manual. Tab Luật mô tả các luật hiện hành và chọn biến thể Hai Mặt. Thời lượng thảo luận 3/5 phút được giữ khi đọc cấu hình cũ vì Manual điều hành tại bàn và không có đồng hồ tự chuyển lượt.

[Quy ước Hai Mặt đã duyệt](double-face-rules.md) · [Phạm vi vai thực tế](role-coverage.md) · [23 minh họa và ba bộ hình chủ đạo/bìa](artwork-spec08.md) · [Ảnh giao diện EN](../screenshots/en/spec-08)

Đợt rà soát bổ sung đồng bộ lại 30 minh họa đời trước và chụp lại ảnh EN của luồng chơi một lá. Bộ kiểm thử browser bao phủ sảnh trước/sau khi ngồi, hai biến thể Hai Mặt, giữ/thả thẻ, ẩn thẻ khi mất focus, tổng kết và quay lại sảnh. Kiểm thử Cloudflare chạy bằng Worker và Durable Object local. Ca tải thêm kiểm tra 20 kết nối nhận tín hiệu WebSocket và đọc cấu hình đúng quyền qua API.

### A. Lobby và public website

- [ ] Navbar có Bộ bài/Decks, footer, desktop/mobile, active state, VI/EN. Truy cập `/decks` không cần tài khoản. Mọi deck card hiển thị dữ liệu từ cùng registry như lobby.
- [ ] Host tạo phòng và chọn deck khi chưa có người; vẫn mời qua QR/copy; thấy thành viên/ghế trống trong suốt quá trình cấu hình. Đổi tab không mất draft.
- [ ] Mỗi deck giới hạn danh mục vai, preset và luật đúng. Host chỉnh count, tìm/lọc, xem chi tiết, thấy error/warning; review/deal đúng với người thực tế. Đổi deck không âm thầm xóa cấu hình quan trọng.
- [ ] Player vào/chọn ghế, nhìn thấy tên người đã vào, ghế trống và cấu hình công khai. Không có Ready hoặc quyền sửa. Hai client thấy cập nhật khi host đổi deck/count/rules; polling fallback cũng thấy cập nhật.
- [ ] Mobile 320/360/390px không overflow; desktop 1280/1440px ưu tiên match setup; loading/empty/conflict/reconnect rõ ràng. No fake presence, no dead-end button, no mock count trong production.

### B. Server correctness và bảo mật

- [ ] Chặn payload sai ID/count/ruleset/version; chặn update/deal từ player; chặn mutation sau deal. Hai host tab conflict không ghi đè lặng lẽ.
- [ ] Roster thay đổi sau review → review invalid; deal stale → 409; retry deal cùng reference không phát sinh bộ bài thứ hai. CAS đồng thời hoạt động cả Redis và Cloudflare.
- [ ] Player GET/WS trước chia không có secret; sau chia chỉ thấy identity mình + các trường được công khai. Token không hợp lệ không lấy được private role hoặc finished snapshot; thử inspect raw JSON, network, DOM, console. Không rò `hostToken`, `review reference`, pool order, draft night/day, story chưa publish.
- [ ] Sau finish mới lật bài theo quyền; rematch giữ ghế, sạch role/state/recap cũ, sửa deck được; không rò data ván trước qua cache hoặc stale response.

### C. Gameplay regression và Double Face

- [ ] Single-role Classic/Expanded chạy từ create → seat → update → review → deal → Manual night/day/hunter/override → finish → rematch; hành vi roles cũ (seer exceptions, lovers, conversion, solo winner, vote exceptions) giữ nguyên.
- [ ] Public role Double Face: với 7–9 người có N lá chức năng và N lá phe; hai lá Sói trong alignment pool; public role đúng, phe bí mật chỉ host/chủ ghế; kỹ năng Tiên tri có thể thuộc Sói; không có vai bị cấm.
- [ ] Secret roles Double Face: mỗi người đúng 2 lá, tổng 2N; một ghế hai Sói là một người Sói, không được đếm hai; hai kỹ năng cùng ghế không mất hoặc thực hiện nhầm; một death và quyền vote đúng. Có fixture deterministic kiểm thử ghép cặp xấu, không chỉ random happy path.
- [ ] Policy winner/visibility/interaction được tài liệu hóa và test; mọi luật còn thiếu phải chặn kích hoạt hoặc được giải quyết, không fallback sai sang single-role. God View hiển thị và ghi nhận đúng nhiều lá; Mortal View giữ bảo mật khi thả tay/blur/reload.
- [ ] Guided không còn lựa chọn hay action trong luồng mới; active legacy Guided xử lý theo kế hoạch migration, không biến thành ván Manual lỗi. Không còn quảng bá chế độ không cần quản trò.

### D. Content, artwork, quality gates

- [ ] Role coverage matrix đủ phạm vi đã thống nhất, không duplicate alias; role VI/EN, rules/asset/host handling và test đầy đủ. Assets có nguồn/quyền; không còn ảnh gãy hoặc minh họa không đồng bộ chưa được báo cáo.
- [ ] Chạy `npm ci`, `npm test`, `npm run build`, `npm run test:e2e` theo Node version/CI hiện tại. Bổ sung test catalog, public lobby, Double Face, security, nav, migration; update tests Guided cũ đúng mục tiêu. `tests/cloudflare-v2.mjs` chạy trong môi trường phù hợp (đọc script và cấu hình trước; không tự gọi production). Không ghi “pass” khi chưa thực sự chạy.
- [ ] Playwright screenshot và smoke test desktop/mobile, 2+ client đồng thời; kiểm tra 20 ghế single-role, số ghế biên Double Face, reconnect và conflict. Ghi baseline và sau sửa cho request count/asset transfer nếu đo được; không đặt số liệu cải thiện tùy ý.
- [ ] Báo cáo cuối gồm file thay đổi, các quyết định ruleset, test commands/result, screenshots, migration notes, vai/asset còn thiếu, giới hạn thực tế. Nếu có blocker, ghi rõ nguyên nhân và phạm vi đã hoàn thành, không báo toàn bộ SPEC done.

## 14. Chỉ thị cho AI Agent

Thực hiện trên repo WereWolf hiện có. Đọc baseline và spec cũ trước khi chỉnh. Tận dụng code đang chạy; không rewrite framework/engine, không tạo app thứ hai cho Double Face. Thiết kế theo game lobby thật, không dùng form dashboard generic. Navbar Decks, host setup và player lobby phải lấy cùng một registry. Loại bỏ Guided khỏi luồng mới và giữ host điều hành. Ưu tiên correctness, security, migration và chất lượng trải nghiệm thay vì số lượng tính năng. Không tạo dữ liệu giả, không ship UI không có logic, không tự mở rộng ruleset chưa được xác định. Hoàn thành và báo cáo theo checklist §13.
