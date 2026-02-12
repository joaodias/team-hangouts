# 🏛️ UK Payroll UNO 💷

A retro-styled online multiplayer UNO card game themed around UK payroll — built for team hangouts!

## Quick Start

```bash
# Install dependencies
npm install

# Start the server
npm start
```

Then open **http://localhost:3000** in your browser. Share the URL with your team!

## How to Play

1. **Join**: Open the page, type your name, and click **CLOCK IN**
2. **Start**: The first player (host 👑) clicks **START PAYROLL RUN** when everyone's in
3. **Play**: Match cards by colour or value, use action cards strategically, and be the first to empty your hand!

## Card Types

### Colours
| Colour | Theme |
|--------|-------|
| 🔴 HMRC Red | Tax references |
| 🔵 PAYE Blue | Pay-as-you-earn |
| 🟢 P45 Green | Leaving/joining |
| 🟡 Pension Gold | Pension references |

### Number Cards (0-9)
Each number has a payroll-themed name like "Tax Code 1257L", "Payslip Day", "April 6th", etc.

### Action Cards
| Card | Effect |
|------|--------|
| 🏖️ **Bank Holiday** | Skip next player's turn |
| 🔄 **HMRC Audit** | Reverse play direction |
| 💸 **Emergency Tax** | Next player draws 2 cards |
| 🎩 **Budget Day** | Wild — choose any colour |
| 🕵️ **IR35 Investigation** | Wild — choose colour + next player draws 4 |

### ⚡ Power Cards (1 of each in the deck)
| Card | Effect |
|------|--------|
| 📦 **Redundancy Package** | Choose an opponent and give them one of your cards |
| 🔍 **HMRC Inspection** | See an opponent's entire hand |
| ⏰ **Late Filing Penalty** | Revoke UNO status from a player who called it (they draw 2!) |
| 🤑 **Tax Rebate** | Steal a random card from an opponent |

**Power card rules:**
- Can be played on top of any card on your turn
- When played, you choose a new active colour
- Only 1 of each exists in the deck

## Rules

- **Match**: Play a card matching the current colour or value
- **Draw**: Can't play? Draw a card from the pile
- **Stacking**: Draw 2 cards can be stacked (play another Draw 2 to pass it on)
- **UNO**: Call UNO when you have 1 card left — other players can challenge you if you forget (penalty: draw 2!)
- **Win**: First player to empty their hand wins the round

## Tech Stack

- **Node.js** + **Express** + **Socket.IO** for real-time multiplayer
- Vanilla HTML/CSS/JS frontend with retro pixel-art theme
- No database needed — game state lives in memory

## Deployment

The game runs anywhere Node.js is available. For remote teams, deploy to any platform:

```bash
# Example: deploy to Railway, Render, Fly.io, etc.
# Just push the code — it reads PORT from environment
PORT=3000 npm start
```

## License

MIT — Have fun with your team! 🎉
