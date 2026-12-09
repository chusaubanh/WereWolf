export const ULTIMATE_ROLES = [
  ["auraseer", "village", "Tiên tri hào quang", "Aura Seer", "✨", "Mỗi đêm soi một người để biết họ có vai đặc biệt hay không. Dân thường và Sói thường không có hào quang.", "Each night, learn whether one player has a special role. Plain Villagers and Werewolves have no aura."],
  ["mysticseer", "village", "Tiên tri huyền bí", "Mystic Seer", "🔮", "Mỗi đêm xem chính xác lá chức năng hiện tại của một người.", "Each night, learn one player's exact current role."],
  ["beholder", "village", "Kẻ chứng kiến", "Beholder", "👁️", "Đêm đầu được biết ai là Tiên tri.", "On the first night, learn who the Seer is."],
  ["pi", "village", "Thám tử", "Paranormal Investigator", "🔎", "Một lần mỗi ván, kiểm tra có Sói trong một người và hai hàng xóm còn sống gần nhất hay không.", "Once per game, learn whether a player or either living neighbor is a werewolf."],
  ["diseased", "village", "Người bệnh", "Diseased", "🦠", "Nếu chết vì Sói cắn, bầy Sói mất toàn bộ lượt cắn đêm sau.", "If killed by a werewolf bite, the pack skips all bites the next night."],
  ["oldman", "village", "Ông lão", "Old Man", "⌛", "Chết vào đêm thứ N, với N là số Sói ban đầu cộng một.", "Die on the night numbered one more than the starting wolf count."],
  ["oldhag", "village", "Phù thủy già", "Old Hag", "🌿", "Mỗi đêm chọn một người khác rời làng vào hôm sau. Họ không tham gia thảo luận, bỏ phiếu hay bị xử trong ngày đó.", "Each night, send another player away for the following day. They cannot discuss, vote or be executed that day."],
  ["spellcaster", "village", "Người phù phép", "Spellcaster", "🪄", "Chọn một người không được nói trong ngày tiếp theo. Người đó vẫn được bỏ phiếu.", "Choose a player who cannot speak the next day but may still vote."],
  ["toughguy", "village", "Kẻ cứng đầu", "Tough Guy", "🪨", "Nếu bị Sói cắn chết, sống đến đêm kế tiếp rồi chết nếu vẫn còn trong ván.", "A fatal werewolf bite kills you the following night if you are still alive."],
  ["troublemaker", "village", "Kẻ gây rối", "Troublemaker", "⚡", "Một lần mỗi ván, kích hoạt hai lượt biểu quyết vào ngày tiếp theo.", "Once per game, trigger two votes the following day."],
  ["pacifist", "village", "Người yêu hòa bình", "Pacifist", "🕊️", "Luôn bỏ phiếu chống xử tử khi cả bàn biểu quyết thuận hoặc chống.", "Always vote against execution when the table votes for or against it."],
  ["ultimateidiot", "village", "Thằng ngốc làng", "Village Idiot", "🎭", "Luôn bỏ phiếu thuận xử tử khi cả bàn biểu quyết thuận hoặc chống.", "Always vote for execution when the table votes for or against it."],
  ["ghost", "village", "Hồn ma", "Ghost", "👻", "Chết trong đêm đầu. Từ đêm sau, mỗi đêm gửi một chữ cái làm manh mối.", "Die on the first night. Starting the next night, leave one letter as a clue each night."],
  ["insomniac", "village", "Người mất ngủ", "Insomniac", "🌘", "Mỗi đêm biết có ít nhất một người ngồi cạnh đã thức hay không.", "Each night, learn whether at least one living neighbor woke up."],
  ["priest", "village", "Người sùng đạo", "Priest", "🕯️", "Một lần mỗi ván, ban phước cho một người khác. Phước chặn lần tử vong ban đêm đầu tiên rồi hết.", "Once per game, bless another player. The blessing stops their next nighttime death, then expires."],
  ["martyr", "village", "Kẻ tử vì đạo", "Martyr", "🕊️", "Chọn chết thay người bị tuyên xử ngay trước khi hành quyết.", "Choose to die in place of a condemned player before execution."],
  ["lonewolf", "solo", "Sói cô đơn", "Lone Wolf", "🐺", "Đi săn cùng bầy Sói. Chỉ thắng khi là người sống cuối cùng.", "Hunt with the pack. Win only as the last survivor."],
  ["dreamwolf", "wolf", "Sói chiêm bao", "Dream Wolf", "🌙", "Thuộc bầy Sói nhưng chỉ thức cùng bầy sau khi một Sói khác chết.", "You belong to the pack and join its night turn after another werewolf dies."],
  ["vampire", "solo", "Ma cà rồng", "Vampire", "🦇", "Chọn một nạn nhân ban đêm. Nạn nhân còn sống sẽ chết sau lượt biểu quyết cuối ngày hôm sau.", "Choose a victim at night. If alive, they die after the final vote the following day."],
  ["cultleader", "solo", "Trưởng giáo phái", "Cult Leader", "🔔", "Mỗi đêm kết nạp một người. Thắng khi còn sống và mọi người sống khác đã gia nhập.", "Recruit one player each night. Win while alive when every other survivor has joined."],
  ["hoodlum", "solo", "Du côn", "Hoodlum", "🗡️", "Đêm đầu chọn hai người. Đồng thắng nếu cả hai đã chết và bạn còn sống khi ván kết thúc.", "Choose two players on the first night. Share a win if both are dead and you survive the game."],
  ["doppelganger", "village", "Nhân bản", "Doppelgänger", "🪞", "Đêm đầu chọn một người khác. Khi họ chết, nhận vai hiện tại của họ. Các kỹ năng đã dùng và lượt chỉ có ở đêm đầu không được làm lại.", "Choose another player on the first night. When they die, inherit their current role. Spent abilities and first-night turns do not reset."],
  ["drunk", "village", "Say rượu", "Drunk", "🍺", "Chơi như Dân thường. Đêm thứ ba được xem và bắt đầu dùng lá vai dự trữ.", "Play as a Villager until your reserve role is revealed and activates on night three."],
] as const;

export type UltimateRoleId = typeof ULTIMATE_ROLES[number][0];

export const ULTIMATE_ROLE_COPY = Object.fromEntries(ULTIMATE_ROLES.flatMap(([, , name, englishName, , rule, englishRule]) =>
  [[name, englishName], [rule, englishRule]],
));

export const ULTIMATE_NIGHT_STEPS = [
  ["doppelganger", "target", "first"],
  ["hoodlum", "target", "first"],
  ["beholder", "confirm", "first"],
  ["priest", "target", "once"],
  ["vampire", "target", "always"],
  ["auraseer", "target", "always"],
  ["mysticseer", "target", "always"],
  ["pi", "target", "once"],
  ["oldhag", "target", "always"],
  ["spellcaster", "target", "always"],
  ["cultleader", "target", "always"],
  ["troublemaker", "confirm", "once"],
  ["insomniac", "confirm", "always"],
  ["ghost", "confirm", "afterFirst"],
] as const;
