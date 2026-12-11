# Bonusable – anonymized design mockup

Captured from https://qaarp.mantu.com/Bonusable on 2026-12-10/11 (desktop layout, 1440px).

## Open it
- Double-click `index.html` (Chrome/Edge), or
- serve the folder: `python -m http.server 8777 --directory bonusable-replica` → http://localhost:8777

## How it works
- Pages are the **original server HTML** with the **original JS bundles** (jQuery 2.2.4, Bootstrap 3.4.1, Select2 4.0.13, MvcGrid, MAF, page bundles) and the original CSS (`assets/site.css`, fonts/images embedded).
- `assets/mock.js` replaces XMLHttpRequest/fetch:
  - GET requests are answered from recorded responses (`assets/fixtures/*.js`).
  - **Every POST/PUT/PATCH/DELETE is blocked** (a toast says "disabled") → nothing can change data. Forms never submit; external hosts are never contacted.
  - Unrecorded GETs fall back to a recorded response of the same endpoint (e.g. another search term / page), else 404.

## Pages
| File | Original |
|---|---|
| index.html | Home (grid 5 pages, filters, Manager/Entity search) |
| search.html | Search commissions |
| report.html | Reports – all 7 report types with data |
| account.html | Account infos (Search / Snapshots / Account openings / Sample tabs) |
| rawfinancial.html | Raw financials (Data / Projects / Tools / Orphans, EPM error modal) |
| profile.html | Profiles (row detail, Add / Edit modals) |
| commission-setting.html | Commission (AI Read OL File, Manage Commission, AI Prompt, Pending, Add Manual) |
| import.html, teambonus.html | Import, Team Bonus |
| cache.html, healthcheck.html, security.html, workertask.html | System settings (worker task view modal) |
| about.html | About |
| manager.html | Manager homepage (sample: managerId 29785) |
| commission.html | Commission detail 1744 (Summary/Breakdown/Financial/Payments/Documents) |
| commissionsetup.html, financialadjustment.html, commissionfinancial.html | Setup / Adjustment / Financial data of commission 1744 |

## Limits
- Detail pages exist for one sample (manager 29785, commission 1744); other rows open that sample.
- Search/filter/sort return the recorded sample data, not real filtering.
- Delete/confirm/import/export/download actions were never executed during capture and are disabled here.
- Names, ids, the signed-in user and money amounts are fake (generated). UI, layout and behaviour are the original.
