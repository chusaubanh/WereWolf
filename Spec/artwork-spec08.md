# Artwork SPEC‑08

Minh họa nguyên bản tạo bằng công cụ imagegen tích hợp để dùng trong WereWolf. Các ảnh nhân vật dùng WebP 510×340 và trình chọn nhân vật cắt ảnh theo khung lá dọc. Hình chủ đạo dùng WebP 1408×792. Bìa dọc 420×630 được cắt từ cùng hình chủ đạo để nhận diện nhất quán.

| Bộ | Hình chủ đạo | Bìa |
|---|---|---|
| Classic | `public/decks/classic-hero.webp` | `public/decks/classic-cover.webp` |
| Expanded | `public/decks/expanded-hero.webp` | `public/decks/expanded-cover.webp` |
| Double Face | `public/decks/double-face-hero.webp` | `public/decks/double-face-cover.webp` |

| Vai | Tệp trong `public/roles/` | Hình ảnh |
|---|---|---|
| Aura Seer | `auraseer.webp` | Nhà tiên tri với gương sáng xanh |
| Mystic Seer | `mysticseer.webp` | Thầy bói bên quả cầu tím |
| Beholder | `beholder.webp` | Người chứng kiến nghi lễ qua khe cửa |
| P.I. | `pi.webp` | Thám tử dò dấu chân bằng đèn |
| Diseased | `diseased.webp` | Người bệnh bên thuốc thảo dược |
| Old Man | `oldman.webp` | Ông lão bên đồng hồ mặt trời |
| Old Hag | `oldhag.webp` | Phù thủy già nơi cửa rừng |
| Spellcaster | `spellcaster.webp` | Người vẽ ký hiệu phép bằng tay |
| Tough Guy | `toughguy.webp` | Người thợ cối xay chống chọi giông |
| Troublemaker | `troublemaker.webp` | Kẻ gây rối bên chuông quán trọ |
| Pacifist | `pacifist.webp` | Người giảng hòa cầm cành ô liu |
| Village Idiot | `ultimateidiot.webp` | Anh hề làng cầm thẻ bỏ phiếu gỗ |
| Ghost | `ghost.webp` | Bóng ma ghi dấu lên phiến đá |
| Insomniac | `insomniac.webp` | Người nhìn từ cửa sổ lúc khuya |
| Priest | `priest.webp` | Tu sĩ cầm nến ban phước |
| Martyr | `martyr.webp` | Người che chở hàng xóm |
| Lone Wolf | `lonewolf.webp` | Sói đứng một mình trên vách đá |
| Dream Wolf | `dreamwolf.webp` | Sói ngủ dưới nền sao xanh |
| Vampire | `vampire.webp` | Ma cà rồng bên cửa kính đỏ |
| Cult Leader | `cultleader.webp` | Người dẫn lễ trong hầm thờ |
| Hoodlum | `hoodlum.webp` | Kẻ du côn trong ngõ tối |
| Doppelgänger | `doppelganger.webp` | Hai hình người cạnh tấm gương |
| Drunk | `drunk.webp` | Người say cầm cốc gỗ ở quán |

Prompt chung yêu cầu khắc gỗ gothic thời trung cổ, nét khắc đậm, vân giấy, sắc độ tối và bố cục dễ đọc ở kích thước lá bài. Hình nhân vật giữ chủ thể trong 60% vùng giữa để cắt dọc và dùng một prompt riêng cho từng tình huống trên. Ba hình chủ đạo lần lượt là làng đêm với đèn hổ phách, tu viện đổ dưới trăng tím với sói trắng và hai bóng người/sói đối nhau trong gương dưới ánh trăng đỏ. Toàn bộ hình dùng viền ảnh liền mạch và không có chữ hay nhãn hiệu tích hợp.

## Ba mươi lá đời trước

Áp dụng cùng kỹ thuật khắc gỗ và dùng vùng trung tâm 55% cho chủ thể. Mỗi lá có prompt riêng, dựa trên nhân vật WereWolf và đạo cụ như khiên, thuốc, đèn, ấn, thẻ bỏ phiếu hoặc sáo. Các tệp giữ ID trong [bảng nhân vật](role-coverage.md) để ứng dụng dùng chung ở thư viện, trình chọn vai, God View, Mortal View và tổng kết.

- Dân làng, Tiên tri, Bảo vệ, Phù thủy, Thợ săn, Cupid, Già làng, Cô bé, Kẻ khờ và Trưởng làng.
- Kẻ thế tội, Bán Sói, Người mang gen Sói, Hội kín, Thầy đồng, Cáo, Người dắt gấu, Tiên tri tập sự và Hoàng tử.
- Ma Sói, Sói Trùm, Sói nguyền, Sói con, Sói tiên tri, Tay sai, Pháp sư, Sói trắng, Kẻ chán đời, Sát nhân và Người thổi sáo.
