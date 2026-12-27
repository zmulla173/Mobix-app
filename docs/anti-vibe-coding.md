# Mobix Anti-Vibe-Coding & UI Quality Charter

> **Status:** Active (Stage 1)  
> **Applies to:** Every UI component, screen, interaction, and copy string from Stage 2 onward.  
> **Standards referenced:** WCAG 2.2 Level AA, ISO/IEC 25010, OWASP ASVS. *(Reference guides only; not a certification.)*

## 1. Visual Identity Consistency
- **Brand wordmark:** `Mobix` with only the lowercase **`x`** highlighted in `#DC2626`. Tagline: *"TECHNOLOGY WITHOUT THE NOISE."*
- **Palette (overrides legacy GetSetMobiles blue/orange/purple docs):**
  - Primary black / obsidian: `#000000` / `#111111` (desktop sidebar, opening intro, editorial hero banners, high-contrast primary buttons)
  - Brand red: `#DC2626` (the `x`, hover/brand CTA accents, active nav accent, `DEMO` markers, focus accents)
  - Gallery white canvas: `#FFFFFF` (main content canvas, crisp product & dashboard cards, inputs)
  - Architectural stone & hairline borders: `#F2F2F0` studio phone pedestals, `#F7F7F5` subtle filter panels, `#E5E5E5` / `#D4D4D4` crisp 1px borders (high-contrast grayscale only — no stray blue/purple/yellow/orange chrome)
- **Layout:** Black `#111111` fixed sidebar on desktop; crisp white header & 5-column dark `#111111` bottom navigation + drawer on mobile; **3 to 4 phone cards per row on desktop**; no separate Deals page.
- **Chat widget:** Fixed at bottom-right; ChatGPT-style monochrome panel; always clearly identifies itself as AI.

## 2. Hard Motion Constraints
- **Opening animation:** `Mobix` appears -> the red `x` grows -> site opens. Must have a visible **Skip** button and respect `prefers-reduced-motion: reduce`.
- **Zero animation on phone images:** No hover zoom, scale, parallax, fade-in, pulse, or expanding hero-image transitions on product photos anywhere (cards, quick view, gallery, compare, details).
- **Zero animation on battery information:** No pulsing icons, animated progress bars, count-up numbers, or blinking indicators on battery health percentage or its source label.
- **Other motion:** Subtle and functional only; disabled when `prefers-reduced-motion: reduce`.

## 3. Honesty & Anti-Fake-Data Rules
- **No fabricated statistics:** Never invent user counts, ratings totals, "10,000+ happy buyers", fake trust badges, or fake live viewer counters.
- **No fabricated reviews:** Reviews are empty-state until real or clearly labelled Stage 3 fixture data exists (flagged with a visible `Mock / Demo Data` badge in Stages 3–12).
- **No invented policies or fees:** Every unresolved business rule (reservation refund, hold time, courier SLA, warranty, fees, return conditions, KYC list, exchange deductions) renders an explicit `[TBD]` placeholder from `src/config/policies.ts`.
- **Battery transparency:** Always display battery health alongside its **source** (or `Unverified / TBD`).

## 4. Zero Dead Controls & Complete UI States
Every interactive element (button, link, chip, icon, menu item, form) must perform a real action or be visibly disabled with an explanation. Every data-backed view must implement:
1. **Loading state** (accessible `aria-busy` skeleton — static on phone image & battery slots).
2. **Empty state** (clear explanation + actionable next step, e.g., "Clear filters").
3. **Error state** (plain-language cause + Retry action, never raw stack traces).
4. **Success feedback** (inline message or accessible status toast `role="status"`).

## 5. Accessibility (WCAG 2.2 AA)
- **Color contrast:** Minimum `4.5:1` for normal text, `3:1` for large text and UI components (verify white text on `#DC2626` and `#000000`).
- **Touch targets:** Minimum `48 x 48 px` (meets both WCAG 2.2 AA and attached Android guideline).
- **Color is never the only indicator:** Order status, stock, battery source, and errors always include text labels and/or icons.
- **Keyboard & focus:** Full keyboard operation, logical tab order, visible high-contrast focus rings, `Escape` closes drawers/modals/chat.
- **Semantics & screen readers:** Single `<h1>` per view, landmark regions (`nav`, `main`, `aside`), `aria-label` on icon-only buttons, meaningful `alt` text on phone photos, form errors linked with `aria-describedby`.
- **Text scaling & reflow:** Usable at 200% zoom and 320px viewport width without horizontal overflow.

## 6. Responsive Layout Targets
- **Small phone (< 640px):** 1 phone card per row, collapsible nav drawer.
- **Large phone / small tablet (640px – 1023px):** 2 phone cards per row.
- **Desktop (1024px – 1279px):** Black sidebar + 3 phone cards per row.
- **Wide desktop (>= 1280px):** Black sidebar + 4 phone cards per row.

## 7. AI Chatbot UI Rules
- Permanent visible notice stating: *"AI assistant — may make mistakes; prices, stock, and orders come from live Mobix data."*
- Never ask users for OTPs, passwords, PINs, or card/CVV details.
- Any state-changing action (add to cart, start return, create ticket, submit sell request) displays an explicit **Confirm / Cancel** card before execution.
- Always provide a visible button to escalate to human customer support.
