# TikYarok (תיק ירוק): design plan

The user supplied three mockups and asked us to stick to them ("This is the view, stick to it!").
This plan follows those mockups, and `.newly/brief.md` lists their screens.

## Ground
- **Subject:** one family's winter trip (Prague → Windsor Resort, Špindlerův Mlýn → Prague, Dec 3–11, 2026).
- **Who:** two parents (Anna, Dima) packing for themselves and two kids (Olivia, Dominic), each on their own phone.
- **Core action:** ticking an item as packed for a person, and seeing the shared ring move.
- **Moment of use:** evenings in the week before the trip, standing over an open suitcase, phone in one hand.

## Directions considered
1. **Watercolor travel journal (chosen):** cream paper, Lora serif, a winter Prague painting, forest green and terracotta. This is the user's own mockup.
2. Dark alpine night: deep navy with snow white and SF Rounded. It's moodier, but it isn't what they drew.
3. Luggage-tag utilitarian: kraft brown with mono labels and tag-shaped cards. Distinctive, but it's cold for a family app.
Direction 1 wins because it is the user's own mockup.

## Palette (tokens in src/global.css)
| Name | Hex | Token |
|---|---|---|
| Paper | #F6EEE2 | --background |
| Card cream | #FBF6EE | --surface |
| Linen | #F1E6D6 | --surface-secondary (tiles, chips) |
| Forest | #5E7A4F | --accent (selected chips, rings, checks) |
| Sage | #DCE4CC | --color-sage ("Packed ✓", "In sync") |
| Terracotta | #C8694A | --color-terracotta (cart, logo), peach #F7DCCB for "Need to buy" |
| Ink | #3B3129 | --foreground |

The app stays light in both system modes, because the painted art sits on cream paper.

## Type
Lora Bold/SemiBold for display (brand, trip title, section titles, tile names). SF Pro for body
text, counts and pills. Large numerals in the rings.

## Imagery
Generated watercolor art in one style, painted on cream paper: a winter Prague panorama (hero), Prague old town (hotel
thumb), the Windsor chalet at dusk, a suitcase with a heart (logo) and a passport with tickets (Wallet).

## Shell
```
┌──────────────────────────────┐
│ bell   [green bag] TikYarok       gear │  ← painted panorama behind the header, scrolls away
│        תיק ירוק                         │
│  ~~~ watercolor Prague ~~~             │
│  …screen content on cream…             │
├──────────────────────────────┤
│ Home  Packing  Shopping  Wallet  Family│  ← native Liquid Glass tab bar, forest tint
└──────────────────────────────┘
```
There are five tabs because the user's mockup has five.

## Screens
Home: the panorama, the trip title with its pencil, three itinerary chips, the Packing Progress ring card, the peach "Still missing"
card, a row of four tiles, a Travel Wallet preview list and the sync card.
Packing: a compact trip card with a ring, "Packing List" with an "All people ▾" filter, person chips, category tiles,
the "Anna – Clothes 8 / 10 packed" list with pills, "Show all", then Documents & Bookings.
Shopping: the need-to-buy list grouped by person, with "Mark bought" and an add field.
Travel Wallet: a title with the passport art, filter chips, document cards with PDF rows and "+ Add document".
Family: the collaborators with online dots and Invite (the trip code), the traveler list, Recent Activity, and the account.

First screen considered two ways: (a) the ring card first, then the art; (b) the art first (kept, as the mockup has it).

## Signature moment
**The pack tick.** Tapping an item's box makes it press in and refill in forest green with a springy check. The
row's pill crossfades from "Not ready" to "Packed ✓", a success haptic plays and the section count
ticks. When a person's category reaches every item packed, a sage "All packed!" ribbon slides in once
with a success haptic.

## Unmistakable
It looks like a family's painted travel journal for one winter in Prague, not a to-do app.
