# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/check-designer run dev` — run check designer app

## Artifacts

### Check Designer & Printer (`artifacts/check-designer`)
- **Preview path**: `/`
- **Type**: react-vite
- **Purpose**: Browser-based check design and printing app for check printing businesses
- **Key files**:
  - `src/App.tsx` — App shell with sidebar navigation, wouter routing
  - `src/pages/Dashboard.tsx` — Home page with stats, recent orders, quick actions
  - `src/pages/CheckBuilder.tsx` — Full check order form with validation
  - `src/pages/Templates.tsx` — Browse and select check templates
  - `src/pages/PrintPreview.tsx` — Visual check preview + PDF download + print
  - `src/pages/Settings.tsx` — Storage management and security info
  - `src/lib/checkTypes.ts` — Data types, localStorage helpers, template definitions
  - `src/lib/micrGenerator.ts` — MICR E-13B line generation and routing number validation
  - `src/lib/pdfGenerator.ts` — pdf-lib PDF generation for all check types
- **Features**:
  - 4 check templates: Business 3-per-page, Voucher, Personal Wallet, Payroll
  - MICR E-13B format with ABA routing number checksum validation
  - Security features: watermark, VOID pantograph, microprint, chemical wash warning
  - Sequential check numbering (auto-increments for batch printing)
  - Logo and signature upload (stored in-browser, embedded in PDF)
  - All data stored in localStorage — fully offline capable
  - PDF generation via pdf-lib (300+ DPI ready)

### API Server (`artifacts/api-server`)
- Shared backend Express server
- Currently only health endpoint

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
