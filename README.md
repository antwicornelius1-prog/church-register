# Church register

Church management app: members and visitors, attendance, cell groups, ministries, giving and follow-up.
Plain HTML, CSS and JavaScript with no build step.

    python3 -m http.server     # in this folder, then open http://localhost:8000

Put the folder on any HTTPS host (GitHub Pages works) and it can be installed on a phone and used offline.

| File | What it does |
|---|---|
| `index.html`, `style.css` | Page frame and look |
| `app.js` | Screens, forms, import and export |
| `store.js` | Saves records: on the device, or in the shared database when run as a claude.ai page |
| `sw.js`, `manifest.webmanifest` | Offline use and installing. Bump `VERSION` in `sw.js` when any file changes |

When self-hosted, records stay in that one browser on that one device. They are not encrypted and are not
sent anywhere, so use a device lock and save a backup regularly (Settings > Save a backup).

Groups come in two kinds: each person has one cell (`member.cell`) and any number of ministries (`member.groups`).
A group saved without a `kind` counts as a ministry.

Age groups (Children under 10, Teens 10 to 17, Youth 18 to 33, Adults 34 and over) are worked out from `member.dob`
each time a screen is drawn. `member.ageGroup` is used only when the date is unknown. Change the limits in `AGES` in `app.js`.

On first use the app asks the church to sign up. That saves its details as `settings/church`; it is not an online
account and has no password. Each device (or each claude.ai page) holds one church.
