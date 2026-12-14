# CHEQBUK for Windows

The Electron desktop app bundles the existing check designer and runs without a web server. The check builders and PDF generation are shared with the browser version.

From the repository root, after installing dependencies with pnpm:

- `pnpm desktop:start` builds the interface and opens the desktop app.
- `pnpm desktop:build` builds the desktop app files.
- `pnpm desktop:pack` creates an unpacked Windows app in `release/win-unpacked/CHEQBUK.exe`.
- `pnpm desktop:dist` creates `release/CHEQBUK-Setup-<version>-<arch>.exe`.

Desktop builds provide the required Vite environment variables automatically. Node.js and pnpm are needed to develop/build, but are not needed to run the installed app. The build downloads Electron and Windows installer tools on its first run.

## Data and exports

Desktop orders are encrypted at rest with Electron safeStorage and Windows DPAPI. On startup, the app copies existing desktop orders into the encrypted store and removes the old browser-storage entry after the copy succeeds. Legacy browser profiles, operating-system backups and previously exported files are outside this migration.

The Windows account and an active license control desktop access. Native prompts ask the operator to confirm the account holder’s permission before processing an order or printing or exporting a PDF.

Settings saves encrypted backups tied to the Windows account and machine. The audit file, activity-audit.jsonl, in the desktop profile records template changes and print authorization and submission outcomes using internal IDs. An accepted print job records Windows submission. Physical printer output cannot be verified by CHEQBUK.

Customer signatures attached to orders are part of those encrypted records. Template artwork and thumbnails are separate from order data. Printed checks and exported PDFs contain the financial information required by their design.

The installer is unsigned and may display a Windows publisher warning. Production distribution requires a code-signing certificate. Uninstalling retains the desktop profile to preserve saved checks.

## Customer licenses

| Plan | Duration | USD |
| --- | ---: | ---: |
| Monthly | 30 days | $20 |
| Quarterly | 90 days | $50 |
| Semi-Annual | 180 days | $90 |
| Annual | 365 days | $150 |

Each purchase provides a fixed term. To issue manually, run `node electron/issue-license.cjs "buyer@example.com" monthly order-1001.2hc`. Version 1.3 also accepts valid 1.2 term licenses through their original expiration date. Keep the private issuer key outside the app and website.


## Template Manager

Open Template Manager in the Windows app and select the owner signing key file (`%LOCALAPPDATA%\2HChecks-Licensing\issuer.pem`). CHEQBUK checks the key locally and never exposes it to the interface. Lock the manager when finished. The catalog is stored separately in `template-library.json` in the CHEQBUK Windows profile. It is local to this installation and should be backed up separately from saved checks. Deleting a custom template removes it from the catalog while preserving the design for older orders.
