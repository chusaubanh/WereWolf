<p align="center">
  <img src="app/icon.svg" alt="WereWolf logo" width="84" height="84" />
</p>

<h1 align="center">WereWolf — Table &amp; Phone</h1>

<p align="center"><strong>English</strong> · <a href="README.vi.md">Tiếng Việt</a></p>

<p align="center">
  <strong>Night falls. Trust no one.</strong><br />
  Play Werewolf around the table with 3–20 people. Keep your role secret on your phone.
</p>

<p align="center">
  <a href="https://were-wolf-oo.vercel.app/play"><strong>Play now</strong></a> ·
  <a href="https://were-wolf-oo.vercel.app/about">About</a> ·
  <a href="https://were-wolf-oo.vercel.app/features">Role library</a> ·
  <a href="https://were-wolf-oo.vercel.app/how-to-play">How to play</a> ·
  <a href="https://were-wolf-oo.vercel.app/support">Support the maker</a>
</p>

| Night falls | Hold to reveal | Victory poster |
| :---: | :---: | :---: |
| ![Night falls](screenshots/mobile/en/01-landing.png) | ![Hold to reveal](screenshots/mobile/en/06b-player-role-revealed.png) | ![Victory poster](screenshots/mobile/en/23-studio.png) |

## Werewolf around the table

WereWolf is built for in-person games with 3–20 players and a host. Players join by QR or four-character room code, pick a seat, and hold their card to read their secret role.

- **Build a deck.** Choose Classic, Expanded, or Double Face. The first two deal one card per seat. Double Face deals two cards to each of 7–9 players, with a choice of public roles or two secret cards.
- **Manual play.** The host calls each role and records night actions. The table votes in person during the day. The host records the decision or tally and previews the result in private before publishing who was eliminated.
- **Reveal and rematch.** When the host publishes the end of a Manual game, seated players see every role and the recorded story. Playing again keeps the room, seats, and deck settings, then takes the table back to the lobby.

## WereWolf Chronicles

Once the host publishes the result, open the **Epilogue** together, turn over the cards and step through recorded events in **Replay**. Gaps in the record stay unknown.

- **Archive** saves games you choose in this browser on this device. Roster names are removed by default, but titles and notes may still contain names. Export a JSON backup before clearing browser data.
- **Poster Studio** turns the verdict, cast or a recorded highlight into a square or 9:16 PNG. Download it or share directly on supported devices. Names are hidden by default. Posters from imported games carry an unverified label.

## Mobile screenshots

Captured in Chromium at a simulated phone size of 390 × 844 using local sample games. Room codes and QR codes are examples only. Select an image to enlarge it.

| Verdict | Role cards | Story |
| :---: | :---: | :---: |
| ![Verdict](screenshots/mobile/en/14-verdict.png) | ![Role cards](screenshots/mobile/en/12-player-recap.png) | ![Story](screenshots/mobile/en/13-player-story.png) |

<details>
<summary>Replay, archive and posters</summary>

| Replay | Local archive |
| :---: | :---: |
| ![Replay](screenshots/mobile/en/22-replay.png) | ![Local archive](screenshots/mobile/en/25-archive.png) |

| Cast poster | Legend poster |
| :---: | :---: |
| ![Cast poster](screenshots/mobile/en/24-cast.png) | ![Legend poster](screenshots/mobile/en/29-legend.png) |

</details>

<details>
<summary>Players · Joining and receiving a role</summary>

| Create or join | Pick a seat | Hidden role |
| :---: | :---: | :---: |
| ![Create or join](screenshots/mobile/en/03-play-entry.png) | ![Pick a seat](screenshots/mobile/en/05-player-seat.png) | ![Hidden role](screenshots/mobile/en/06a-player-role-hidden.png) |

</details>

<details>
<summary>Host · From the deal to the vote</summary>

| Lobby and QR code | Choose roles | Review the deck |
| :---: | :---: | :---: |
| ![Lobby and QR code](screenshots/mobile/en/04-host-lobby.png) | ![Choose roles](screenshots/mobile/en/21-selection.png) | ![Review the deck](screenshots/mobile/en/10-deck-review.png) |

| Night actions | Private day preview |
| :---: | :---: |
| ![Night actions](screenshots/mobile/en/07-host-night-phase.png) | ![Private day preview](screenshots/mobile/en/11-host-day-review.png) |

</details>

<details>
<summary>Double Face</summary>

| Host view of both cards | Secret faction | Double Face reveal |
| :---: | :---: | :---: |
| ![Host view of both cards](screenshots/mobile/en/26-double-host.png) | ![Secret faction](screenshots/mobile/en/27-double-player.png) | ![Double Face reveal](screenshots/mobile/en/28-double-recap.png) |

</details>

<details>
<summary>Roles, rules and home page</summary>

| Role library | How to play | The Witch |
| :---: | :---: | :---: |
| ![Role library](screenshots/mobile/en/08-features-roles.png) | ![How to play](screenshots/mobile/en/09-how-to-play.png) | ![The Witch](screenshots/mobile/en/18-role-detail.png) |

| Decks | Classic deck | Draw a card |
| :---: | :---: | :---: |
| ![Decks](screenshots/mobile/en/16-decks.png) | ![Classic deck](screenshots/mobile/en/17-deck-detail.png) | ![Draw a card](screenshots/mobile/en/20-home-draw.png) |

| Daytime home page | About WereWolf |
| :---: | :---: |
| ![Daytime home page](screenshots/mobile/en/15-home-day.png) | ![About WereWolf](screenshots/mobile/en/19-about.png) |

</details>

## Start a game

1. The host opens [WereWolf](https://were-wolf-oo.vercel.app/play) and creates a room.
2. Players scan the QR code or enter the room code, type their names, and choose seats.
3. The host chooses a deck, reviews the setup, and confirms the deal.
4. Players hold their cards to check their roles. The host starts the first night.

To run locally, use `npm ci` and `npm run dev -- --webpack`, then open [localhost:3100/play](http://localhost:3100/play).

[Double Face house rules](Spec/double-face-rules.md) · [Role coverage](Spec/role-coverage.md) · [Artwork](Spec/artwork-spec08.md)

## If the connection drops

- **Host recovery code.** When the host creates a room, a recovery code is shown once. Write it down. If the host loses the device or clears the browser, open `/play`, choose "Recover host access", and enter the room code and the recovery code. A new code is issued after each recovery. To move hosting to a second device on purpose, create a transfer code in the host settings; it works once and expires after 5 minutes.
- **Rooms expire 24 hours after the last change.** A room with no activity for a day is deleted.
- **Connection status.** "Synced" means the screen matches the server. "Reconnecting" means the app is retrying and keeps showing the last confirmed data. "Disconnected" means the network or server is unreachable; changes are paused until it returns.
- **Save status (host).** "Saved" was confirmed by the server. "Saving" is in flight. "Not confirmed as saved" appears when the answer was lost; sending the same action again is safe because the server ignores duplicates. "Needs resync" asks you to reload the room state. "Host access lost" means another device took over.
- **One tab per room.** Opening the same room in a second tab on one device shows a notice. Work in one tab to avoid conflicts.

## Deploy notes

Operators: the environment variables, deploy order, smoke checks and rollback are in [Spec/spec-11-verification.md](Spec/spec-11-verification.md).

## Support and credits

If WereWolf has made your game night more fun, you can [buy the maker a coffee or share feedback](https://were-wolf-oo.vercel.app/support).

The wolf howl was edited from a public-domain recording by the U.S. Fish and Wildlife Service. [Original recording](https://commons.wikimedia.org/wiki/File:Wolf_howls.ogg).
