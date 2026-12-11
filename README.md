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

![WereWolf home page under a blood moon](screenshots/en/01-landing-desktop.png)

## Werewolf around the table

WereWolf is built for in-person games with 3–20 players and a host. Players join by QR or four-character room code, pick a seat, and hold their card to read their secret role.

- **Build a deck.** Choose Classic, Expanded, or Double Face. The first two deal one card per seat. Double Face deals two cards to each of 7–9 players, with a choice of public roles or two secret cards.
- **Manual play.** The host calls each role and records night actions. The table votes in person during the day. The host records the decision or tally and previews the result in private before publishing who was eliminated.
- **Reveal and rematch.** When the host publishes the end of a Manual game, seated players see every role and the recorded story. Playing again keeps the room, seats, and deck settings, then takes the table back to the lobby.

## Screenshots

The screenshots show sample games with the interface set to English.

[Deck Collection](screenshots/en/spec-08/01-deck-collection-desktop.png) · [Character Selection](screenshots/en/spec-08/04-character-selection-desktop.png) · [Double Face God View](screenshots/en/spec-08/06-double-face-god-view-desktop.png) · [Double Face Mortal View](screenshots/en/spec-08/07-double-face-mortal-view-mobile.png) · [Double Face recap](screenshots/en/spec-08/08-double-face-recap-mobile.png)

[Mobile home](screenshots/en/02-landing-mobile.png) · [Room entry](screenshots/en/03-play-entry-desktop.png) · [Face-down role card](screenshots/en/06a-player-role-hidden-mobile.png)

### Host controls

| Invite players and choose a deck | Review the deck before dealing |
| :---: | :---: |
| ![Host lobby with a QR code, seats, and the current deck](screenshots/en/04-host-lobby-desktop.png) | ![Deck review showing the chosen roles and play mode](screenshots/en/10-deck-review-desktop.png) |

| Record night actions | Review a daytime vote |
| :---: | :---: |
| ![Manual host controls for the first night](screenshots/en/07-host-night-phase-desktop.png) | ![Private preview of the daytime vote result](screenshots/en/11-host-day-review-desktop.png) |

### Player view

| Wait for the deal | Hold to reveal your role |
| :---: | :---: |
| ![Player lobby on a phone](screenshots/en/05-player-seat-mobile.png) | ![Werewolf card revealed while held](screenshots/en/06b-player-role-revealed-mobile.png) |

| Reveal every role | Read the story |
| :---: | :---: |
| ![All role cards revealed after a Manual game ends](screenshots/en/12-player-recap-mobile.png) | ![The recorded night and daytime events on a phone](screenshots/en/13-player-story-mobile.png) |

### Role library and guide

| Browse the role cards | Learn the flow for hosts and players |
| :---: | :---: |
| ![Searchable role card library](screenshots/en/08-features-roles-desktop.png) | ![How-to-play guide](screenshots/en/09-how-to-play-desktop.png) |

### The website

| Home page by day | Draw a card on your phone |
| :---: | :---: |
| ![Home page in daylight with the deck and an invitation to play](screenshots/en/15-home-day-desktop.png) | ![Drawing a fate card on a phone](screenshots/en/20-home-mobile-draw.png) |

| Choose a deck | Inside one deck |
| :---: | :---: |
| ![Deck collection](screenshots/en/16-decks-desktop.png) | ![Classic deck detail](screenshots/en/17-deck-detail-desktop.png) |

| Meet a role | About the game |
| :---: | :---: |
| ![Witch role detail page](screenshots/en/18-role-detail-desktop.png) | ![About WereWolf](screenshots/en/19-about-desktop.png) |

## Start a game

1. The host opens [WereWolf](https://were-wolf-oo.vercel.app/play) and creates a room.
2. Players scan the QR code or enter the room code, type their names, and choose seats.
3. The host chooses a deck, reviews the setup, and confirms the deal.
4. Players hold their cards to check their roles. The host starts the first night.

To run locally, use `npm ci` and `npm run dev -- --webpack`, then open [localhost:3000/play](http://localhost:3000/play).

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
