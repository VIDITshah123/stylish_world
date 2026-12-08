# Stylish World: UI / UX Design Specification

| | |
|---|---|
| **System** | Stylish World E-commerce Platform (storefront + admin) |
| **Version** | 1.0 (Draft for review) |
| **Date** | 7 December 2026 |
| **Brand reference** | Attached logo: black "SW" monogram, "Stylish World" serif wordmark, fine horizontal rule, on white |
| **Companion docs** | `PRD.md` · `TRD.md` · `App_Flow.md` |

---

## 0. Key Points to Remember

1. **Premium = restraint.** Generous white space, one calm palette, one consistent image ratio, very few effects. Nothing shouts.
2. **The logo is the design system's seed.** Pure black on pure white, a bold monogram, a classical tracked serif wordmark, and a hairline rule. The palette, typography, and the single signature motion all come from those four things.
3. **Muted pastel & multi-tone light luxury.** Seafoam sage ground (`#DCE7E2`), eucalyptus mist surfaces (`#CCDCD5`), deep emerald-pine ink (`#09201C`), royal jade buttons & accents (`#135248`), and soft complementary pastel bands in dusty champagne-peach (`#EADBC8`), powder slate-blue (`#CFDCE6`), and muted dusty rose (`#E8D0D3`)—removing stark white and beige while keeping the entire interface airy and light.
4. **Mobile first, desktop refined.** Design at 360 px wide first; enhance for tablet and desktop. Every journey works with a thumb.
5. **Two serifs-and-sans rules:** the display serif is for *headlines only* (24 px and up). **Prices, tables, and financial figures always use the sans** with lining, tabular numerals.
6. **One signature moment:** *the Rule*, the hairline from the logo, draws once under the wordmark at the start of a session, then serves quietly as the divider, progress line, and active-state indicator across the product.
7. **Admin shares the brand but optimises for clarity and speed:** same palette and type, denser layout, data first.
8. **Accessibility is a baseline, not a layer:** WCAG 2.2 AA, 44 px targets, visible focus, reduced-motion support.
9. **Never retype the logo.** Use vector exports of the supplied artwork.
10. **No dark patterns.** No fake urgency, no pre-ticked extras, honest stock messages.

---

## 1. Brand Analysis and Design Direction

### 1.1 What the Logo Tells Us
| Logo element | Observation | Design translation |
|---|---|---|
| **"SW" monogram** | Large, heavy, confident sans with soft-cut, slightly hand-drawn terminals | Use as a *quiet hero*: favicon, loading mark, footer sign-off, occasional oversized crop. Keep UI type cleaner than the monogram so the monogram stays special |
| **"Stylish World" wordmark** | Classical serif, mixed case, generous letter-spacing | Display headlines in a refined serif; UI labels use mixed case with slightly open tracking (no all-caps labels) |
| **Fine horizontal rule** | A single hairline under the wordmark | The product's structural device: dividers, underlines, progress lines, the signature animation |
| **Black on white, nothing else** | No colour, no gradient | Monochrome backbone; colour is rationed to a soft sage accent and muted status tones |
| **Generous clear space** | The mark floats in white | White space is a feature: tight layouts would contradict the brand |

### 1.2 Design Principles
1. **Quiet confidence.** Let products carry the colour. The interface is the gallery wall.
2. **Editorial, not promotional.** Few banners, fewer badges, no flashing discounts. Sale pricing is shown with dignity (original price struck through, a single "Save 20%" tag).
3. **Consistent geometry.** One image ratio (4:5), one grid, one spacing scale.
4. **Honest and helpful.** Real stock, clear delivery dates, plain-language errors.
5. **Fast is premium.** Perceived speed (skeletons, correct image sizes, no layout shift) is part of the luxury feel.
6. **Same brand, two densities.** Storefront breathes; admin is compact but never cramped.

### 1.3 Things We Deliberately Avoid (and why)
| Avoided | Reason |
|---|---|
| Warm cream backgrounds with a clay/terracotta accent | Very common default; the logo is cool black-and-white, so we stay neutral with a sage accent |
| One identical rounded card with the same soft shadow for everything | Flattens hierarchy; instead, **radius encodes role** (see §3.5) and structure comes from hairlines and spacing |
| All-caps tracked labels above every heading | Template tell; we use sentence case and tracked mixed case that echoes the wordmark |
| Single-word accent colour/italic in headlines | Generic; headlines are set cleanly |
| Fade-up animation on every section and hover lift on every card | Reads as templated; motion is reserved for meaning (§8) |
| Numbered markers (01/02/03) as decoration | Used only where order is real (checkout steps, order timeline) |
| Gradients, glassmorphism, neon status colours | Contradict the minimalist, muted brief |

---

## 2. Design Tokens: Colour

### 2.1 Core Palette
| Token | Name | Hex | Role |
|---|---|---|---|
| `--color-paper` | **Paper** | `#DCE7E2` | Muted pastel seafoam page background (zero white glare), primary ground |
| `--color-fog` | **Fog** | `#CCDCD5` | Muted eucalyptus mist for cards, header bar, footer, admin workspace |
| `--color-mist` | **Mist** | `#A5BDB3` | Muted jade hairlines, borders, dividers, table rules |
| `--color-stone` | **Stone** | `#7D9B90` | Disabled borders, subtle icons, chart neutrals (non-text only) |
| `--color-pewter` | **Pewter** | `#314A44` | Secondary text, captions, struck-through MRP |
| `--color-graphite` | **Graphite** | `#172B27` | Body text |
| `--color-ink` | **Ink** | `#09201C` | Deep emerald-pine headings, logo, hover CTAs, focus ring |
| `--color-sage` | **Sage** | `#7DA89A` | Muted mineral-jade fills (selected swatch ring, chart highlights). **Never for body text** |
| `--color-sage-deep` | **Sage Deep** | `#135248` | Primary buttons, royal jade text/links, savings tags, active accents, success |
| `--color-sage-tint` | **Sage Tint** | `#C4DBD3` | Rich eucalyptus tint for selected fills, tags, and highlighted surfaces |

### 2.2 Status & Complementary Pastel Colours (muted, always paired with text or icon)
| Status | Text/Icon | Tint background | Use |
|---|---|---|---|
| Success | Sage Deep `#135248` | `#C4DBD3` | Confirmed, paid, published |
| Warning / Editorial Warmth | Ochre `#6E4714` | `#EADBC8` | Low stock, incomplete cost data, warm champagne-peach editorial band |
| Error / Rose Accent | Brick `#7D2B35` | `#E8D0D3` | Failed payment, validation errors, muted dusty rose accent |
| Info / Slate Accent | Slate `#1F4461` | `#CFDCE6` | Announcement bar, commitments strip, powder slate-blue notices |

### 2.3 Contrast (calculated against WCAG formula; re-verify with tooling at build time)
| Pair | Approx. ratio | Verdict |
|---|---|---|
| Ink on Paper / on Fog | ≈ 13.7 : 1 / ≈ 11.9 : 1 | AAA |
| Graphite on Paper / on Fog | ≈ 11.4 : 1 / ≈ 9.9 : 1 | AAA |
| Pewter on Paper / on Fog | ≈ 6.9 : 1 / ≈ 5.9 : 1 | AA (body-size text) |
| Sage Deep on Paper / on Sage Tint | ≈ 6.8 : 1 / ≈ 5.6 : 1 | AA |
| Brick, Ochre, Slate on their Tints | ≈ 6.4 / 5.7 / 6.9 : 1 | AA |
| Sage `#7DA89A` on Paper | < 3 : 1 | **Decoration only, never text** |

**Rules:** text on Fog must be Graphite, Ink, Pewter, or a status colour; never Stone or Sage. Meaning is never conveyed by colour alone (always add text, icon, or sign).

### 2.4 Usage Proportions (storefront)
~80% Paper/Fog · ~15% Ink and Graphite (text, primary actions) · ~5% Sage and status colours combined.

### 2.5 Dark Mode
Out of scope for launch (brand is light). Tokens are semantic so a dark theme can be added later for admin.

---

## 3. Design Tokens: Type, Space, Shape

### 3.1 Typefaces
| Role | Family | Why | Weights |
|---|---|---|---|
| **Display** (headlines ≥ 24 px, editorial moments) | **Cormorant Garamond** | Classical, high-contrast serif that echoes the wordmark | 400, 500; italic 400 for rare editorial lines |
| **Text and UI** (body, nav, buttons, forms, prices, admin) | **Hanken Grotesk** | Clean, warm, highly legible grotesque; calm next to the serif | 400, 500, 600 |

Both are open-licence Google Fonts. Self-host via `next/font` with Latin subset, `font-display: swap`, and size-adjusted fallbacks to prevent layout shift. Fallback stacks: serif → `Georgia, 'Times New Roman', serif`; sans → `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`.

**Rules**
- Cormorant is **never** used below 24 px (it thins out at small sizes) and **never** for prices, table cells, or numbers.
- Numbers in admin and prices use the sans with `font-variant-numeric: lining-nums tabular-nums`. *(At implementation, confirm the chosen sans exposes tabular numerals; if not, use the system UI font for numeric columns.)*
- Indian number grouping everywhere: `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` → ₹1,24,500.
- Nav, buttons, and form labels are mixed-case with **+0.04em tracking** to echo the wordmark. No uppercase transforms.

### 3.2 Type Scale
| Token | Mobile (px / line) | Desktop (px / line) | Family · weight | Use |
|---|---|---|---|---|
| `display` | 44 / 48 | 80 / 84 | Cormorant 400 | Rare: home hero statement only |
| `h1` | 34 / 40 | 56 / 62 | Cormorant 400 | Page titles (category, editorial) |
| `h2` | 28 / 34 | 40 / 46 | Cormorant 400 | Section titles |
| `h3` | 24 / 30 | 28 / 34 | Cormorant 500 | Sub-sections, product name on PDP |
| `h4` | 18 / 26 | 20 / 28 | Hanken 500 | Card and block titles |
| `body-l` | 18 / 28 | 18 / 28 | Hanken 400 | Intro paragraphs |
| `body` | 16 / 26 | 16 / 26 | Hanken 400 | Default text |
| `small` | 14 / 22 | 14 / 22 | Hanken 400 | Meta, helper text |
| `caption` | 12 / 18 | 12 / 18 | Hanken 400 | Legal, timestamps (minimum size) |
| `price` | 16 / 20 | 18 / 24 | Hanken 500, tabular | Prices |
| `button` | 15 / 20 | 15 / 20 | Hanken 500, +0.04em | Buttons, nav |

Measure: body copy 60 to 70 characters per line; serif body (if ever used) gets 1.55 line height.

### 3.3 Spacing (4 px base)
`4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 128`

| Context | Mobile | Desktop |
|---|---|---|
| Page side padding | 16 | 48 (fluid up to container max) |
| Section vertical rhythm | 64 | 112 |
| Grid gutter | 16 | 32 |
| Product-grid gap | 12 horizontal / 28 vertical | 24 / 48 |
| Form field gap | 16 | 20 |

### 3.4 Grid and Breakpoints
| Name | Width | Columns | Notes |
|---|---|---|---|
| `base` | 360 and up (design baseline; support from 320) | 4 | Single column content, 2-up product grid |
| `sm` | ≥ 640 | 8 | 3-up product grid |
| `md` | ≥ 768 | 8 | Tablet; admin icon rail |
| `lg` | ≥ 1024 | 12 | Desktop nav and mega-menu; 4-up grid |
| `xl` | ≥ 1280 | 12 | Container max 1360 |
| `2xl` | ≥ 1536 | 12 | Container max 1440, more air, not more columns |

### 3.5 Shape: Radius Encodes Role
| Element | Radius |
|---|---|
| Product imagery, banners, category panels | **0** (flat, editorial) |
| Buttons, inputs, selects, size boxes | **2 px** |
| Badges and filter chips | **pill (999)** |
| Swatches, avatars | **circle** |
| Bottom sheets and mobile drawers | **16 px top corners only** |
| Toasts, popovers | **4 px** |

### 3.6 Borders, Elevation, Focus
- **Hairlines:** 1 px Mist for dividers, table rules, inputs; Ink 1 px for selected/active outlines.
- **Elevation:** none on content. Overlays only: `0 16px 40px rgba(0,0,0,0.10)` (drawers, popovers, mega-menu).
- **Focus ring:** 2 px Ink outline with 2 px Paper offset (visible on white and on Fog); on Ink surfaces use Paper. Never remove outlines without replacement.

### 3.7 Iconography
Thin-stroke line icons (1.25 to 1.5 px at 24 px) from **Lucide** (or Phosphor Light), Ink or Graphite, round caps. Sizes 20 / 24. No filled or multicolour icons; the wishlist heart fills with Ink when active. Every icon-only button has an accessible name and a 44 × 44 px hit area.

### 3.8 Token Implementation

```css
:root {
  /* colour */
  --color-paper:#FFFFFF; --color-fog:#F4F4F2; --color-mist:#E4E3DF; --color-stone:#B9B6AE;
  --color-pewter:#66645F; --color-graphite:#2A2A2A; --color-ink:#000000;
  --color-sage:#A9B8AC; --color-sage-deep:#4B6053; --color-sage-tint:#EEF2EF;
  --color-brick:#9B4A43; --color-brick-tint:#F6ECEA;
  --color-ochre:#8A6A2F; --color-ochre-tint:#F7F1E4;
  --color-slate:#4F6475; --color-slate-tint:#EAEFF3;

  /* type */
  --font-display:'Cormorant Garamond', Georgia, 'Times New Roman', serif;
  --font-text:'Hanken Grotesk', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;

  /* shape and motion */
  --radius-control:2px; --radius-pill:999px; --radius-sheet:16px;
  --ease-standard:cubic-bezier(0.2,0,0,1); --ease-exit:cubic-bezier(0.4,0,1,1);
  --dur-micro:120ms; --dur-state:200ms; --dur-panel:320ms; --dur-rule:600ms;
  --shadow-overlay:0 16px 40px rgba(0,0,0,0.10);
}
@media (prefers-reduced-motion: reduce) {
  :root { --dur-micro:0ms; --dur-state:0ms; --dur-panel:0ms; --dur-rule:0ms; }
}
```
```ts
// tailwind.config.ts (excerpt): colours map to the CSS variables
theme: { extend: { colors: {
  paper:'var(--color-paper)', fog:'var(--color-fog)', mist:'var(--color-mist)', stone:'var(--color-stone)',
  pewter:'var(--color-pewter)', graphite:'var(--color-graphite)', ink:'var(--color-ink)',
  sage:{ DEFAULT:'var(--color-sage)', deep:'var(--color-sage-deep)', tint:'var(--color-sage-tint)' },
  brick:{ DEFAULT:'var(--color-brick)', tint:'var(--color-brick-tint)' },
  ochre:{ DEFAULT:'var(--color-ochre)', tint:'var(--color-ochre-tint)' },
  slate:{ DEFAULT:'var(--color-slate)', tint:'var(--color-slate-tint)' },
}, fontFamily:{ display:['var(--font-display)'], text:['var(--font-text)'] },
   borderRadius:{ control:'2px', sheet:'16px' } } }
```

---

## 4. Brand Assets and Logo Usage

| Asset | Spec |
|---|---|
| **Source** | Vectorise the supplied PNG (trace or redraw by a designer) into clean SVG. **Do not recreate the wordmark with a web font.** |
| **Exports** | (a) **Stacked lockup**: monogram + wordmark + rule (footer, loading, emails, invoices, OG); (b) **Wordmark + rule** (header); (c) **Monogram only** (favicon, app icon, avatar, mobile header option) |
| **Colours** | Ink on Paper/Fog (default) · Paper on Ink (for the rare dark plate). No other colours, gradients, or outlines |
| **Clear space** | At least ½ the monogram height on all sides |
| **Minimum size** | Monogram 24 px tall · Wordmark 96 px wide |
| **Header** | Wordmark + rule, centered (desktop and mobile). Height 56 px mobile, 72 px desktop, with the Rule as the header's bottom border |
| **Favicon / app icon** | Monogram on Paper; maskable PWA icon with 20% padding; `theme-color` Paper |
| **Social / OG image** | 1200 × 630, stacked lockup centered on Paper |
| **Don't** | Stretch, recolour, add shadows, place on busy photography without a Paper/Ink plate, or set the monogram smaller than its minimum |

---

## 5. Layout System and Responsive Behaviour

| Aspect | Base (mobile) | md (tablet) | lg+ (desktop) |
|---|---|---|---|
| Header | Hamburger · centered wordmark · search · bag | Same | Centered wordmark, nav split left/right, search, account, bag |
| Navigation | Full-height drawer, accordion categories | Same | Mega-menu with image tiles on hover/focus |
| Product grid | 2 columns | 3 | 4 (3 on PLP when filter rail is open) |
| Filters | Bottom sheet | Side sheet | Left rail (240 px), collapsible |
| PDP | Gallery → info stack, sticky add-to-bag bar | Two columns 55/45 | Two columns with sticky info column, thumbnails vertical |
| Bag | Bottom sheet then page | Right drawer | Right drawer (420 px) |
| Checkout | Single column accordion steps | Single column | Two columns: steps left, sticky summary right (360 px) |
| Account | Stacked list pages | Two columns | Left nav + content |
| Admin nav | Bottom tab bar | Icon rail | Full sidebar (240 px) |
| Admin tables | Card list | Table, fewer columns | Full table with column chooser |

**Touch:** minimum 44 × 44 px targets, 8 px spacing between adjacent targets; primary actions in the thumb zone (bottom) on mobile; no hover-only functionality (hover enhancements must have tap/focus equivalents).

---

## 6. Storefront Page Specifications

### 6.1 Home

**Intent:** say "four product families, one calm brand" within the first screen, then invite browsing.

**Hero = category quartet.** Four tall 4:5 panels (Clothing, Shoes, Watches, Perfumes). Each shows one calm photograph with its name in Cormorant 32/40 at bottom-left and a plain text link ("Shop shoes") beneath. No overlays, gradients, or promo text. On hover/focus the image scales to 1.02 over 320 ms; that is all.

```
DESKTOP (≥ 1024)
┌────────────────────────────────────────────────────────────────────────┐
│  Free delivery across India on orders above ₹X            (Fog bar)    │
├────────────────────────────────────────────────────────────────────────┤
│  Women  Men  New         [ Stylish World ]         Search  Account  Bag│
│                          ─────────────────  (the Rule)                 │
├──────────────┬──────────────┬──────────────┬───────────────────────────┤
│              │              │              │                           │
│   image 4:5  │   image 4:5  │   image 4:5  │   image 4:5               │
│              │              │              │                           │
│  Clothing    │  Shoes       │  Watches     │  Perfumes                 │
│  Shop        │  Shop        │  Shop        │  Shop                     │
└──────────────┴──────────────┴──────────────┴───────────────────────────┘
   New arrivals                                         View all
   [card] [card] [card] [card]
   ─────────────────────────────────────────────────────────────────────
   [ Editorial split: large image | headline (h2) + 2 lines + one link ]
   Best sellers
   [card] [card] [card] [card]  /  [card] [card] [card] [card]
   ─────────────────────────────────────────────────────────────────────
   Genuine products · Easy returns · Secure payments · Delivery across India   (quiet icon row)
   Footer (stacked lockup, links, newsletter)

MOBILE (360)
┌───────────────────────┐
│ ☰   Stylish World  ⌕ 👜│  (56 px, Rule beneath)
├───────────┬───────────┤
│ Clothing  │ Shoes     │   2 × 2 quartet fits above the fold
├───────────┼───────────┤
│ Watches   │ Perfumes  │
└───────────┴───────────┘
 New arrivals  (horizontal snap rail, next card peeks)
 Editorial banner (image, then text below)
 Best sellers (2-up grid)
 Trust rows (stacked)
 Footer (accordion)
```
*(The icon glyphs above are wireframe shorthand; use the Lucide icon set in the build.)*

All home content (hero images and links, editorial banner, featured collections, announcement text, trust items) is **admin-editable** (CMS blocks). Trust-strip claims are placeholders until the owner confirms them.

### 6.2 Category / Listing (PLP)

```
┌────────────────────────────────────────────────────────────────┐
│ Home / Shoes                                                   │
│ Shoes                (h1, Cormorant)       248 items           │
│ One sentence of category copy (optional, max 2 lines)          │
├───────────────┬────────────────────────────────────────────────┤
│ Filters       │ [Sort: Newest ▾]            [Grid: 3 | 4]      │
│ ─────         │ ┌────┐ ┌────┐ ┌────┐ ┌────┐                    │
│ Category      │ │img │ │img │ │img │ │img │  4:5 images         │
│ Size          │ │    │ │    │ │    │ │    │                    │
│ Colour        │ └────┘ └────┘ └────┘ └────┘                    │
│ Price         │ Name         Name         Name        Name      │
│ Brand         │ ₹4,299       ₹3,499 ₹̶4̶,̶9̶9̶9̶   ₹5,100    ₹2,999    │
│ Availability  │ ● ● ○ +2     (swatches, max 4)                  │
│ Rating        │                                                 │
│               │            [ Load more ]  (shows "24 of 248")   │
└───────────────┴────────────────────────────────────────────────┘
Mobile: sticky bar "Filter · Sort" at the bottom; filters open as a sheet with "Show 36 results".
```
**Product card:** image (4:5, Fog placeholder, 0 radius) → name (h4, 2 lines max) → price row (price in Graphite 500, MRP struck in Pewter, "Save 20%" tag only when discounted) → up to 4 colour dots with "+n". Top-right wishlist icon (P1). Top-left tag (one only): "New", "Low stock", or "Sold out". Desktop hover swaps to the second image and reveals "Quick add" size row; on touch, tapping the card opens the PDP (no quick-add).
**Filter chips** (active filters) appear above the grid with a single "Clear all". Applied filter count shows on the mobile Filter button.

### 6.3 Product Detail (PDP)

```
DESKTOP
┌──────────────────────────────────────┬─────────────────────────────┐
│ ┌──┐  ┌──────────────────────────┐   │ Brand (Pewter, small)        │
│ │t │  │                          │   │ Product name        (h3)     │
│ │h │  │      main image 4:5      │   │ ★ 4.6  (128)  · reviews link │
│ │u │  │      (zoom on click)     │   │ ₹4,299   ₹̶4̶,̶9̶9̶9̶   Save 14%     │
│ │m │  │                          │   │ Inclusive of all taxes       │
│ │b │  └──────────────────────────┘   │ ──────────────────────────── │
│ │s │                                 │ Colour  ◉ ○ ○                │
│ └──┘                                 │ Size    [6][7][8][9][10]  Size guide │
│                                      │ Only 2 left in size 9        │
│                                      │ [ Add to bag ] (Ink, full width) │
│                                      │ [ ♡ Save ]                   │
│                                      │ Delivery  [ PIN code ] Check │
│                                      │ ──────────────────────────── │
│                                      │ Details  ▸  Care  ▸  Delivery & returns ▸ │
└──────────────────────────────────────┴─────────────────────────────┘
 Reviews · You may also like (4 cards)

MOBILE: gallery (swipe, dots) → name/price → options → details accordion → reviews → related.
Sticky bottom bar: price + [ Add to bag ] appears after the main CTA scrolls out of view.
```
**Option selectors**
- **Size:** 48 × 48 px boxes in a wrapping grid (2 px radius). Selected = Ink fill, Paper text. Unavailable = Pewter text with a diagonal hairline through the box (still focusable, announces "unavailable"). Low stock shows a small Ochre dot and the line "Only 2 left" beneath.
- **Colour:** 32 px circular swatches with a Mist ring; selected = 2 px Ink ring with 2 px Paper gap; choosing a colour switches the gallery.
- **Volume (perfume) / Strap (watch):** same box pattern as size, with the label carrying the full text ("50 ml", "Steel mesh").
- Add to bag stays enabled; if options are missing, pressing it highlights the missing group and says "Choose a size to continue" (clearer than a dead button).

**Category-specific blocks (inside accordions)**
| Family | Blocks |
|---|---|
| Clothing | Fit and fabric · Care · Size guide (table, "How to measure" illustration) |
| Shoes | Materials · Size system toggle (UK/EU/US) · Size guide · Exchange note |
| Watches | Specification table (movement, case, dial, strap, water resistance) · Warranty and authenticity |
| Perfumes | Notes pyramid (top / heart / base, text list, no icons required) · Concentration · Longevity · Return note for opened items |

**Trust cues** (short, factual, near the CTA): delivery estimate for the entered PIN code, return window summary, secure payment line. **No fake urgency** (no countdowns, no "12 people are viewing").

### 6.4 Search
Full-width overlay (full-screen on mobile). Input focused immediately. Empty state shows recent searches and popular categories. Suggestions group: Products (image thumbnail + name + price), Categories, Brands. Results page reuses the PLP layout. Zero-results: "We couldn't find anything for 'xyz'. Try a different word, or browse the collections below."

### 6.5 Bag (Drawer and Page)
Item rows: 72 px image · name · variant ("Size 9, Black") · quantity stepper · line price · remove. Beneath: coupon field (collapsed link "Have a code?"), summary (Subtotal, Discount, Shipping, **Total, inclusive of taxes**), primary button **Checkout** (Ink), secondary text link "Continue shopping". Out-of-stock lines show a Brick-tint notice with a Remove action. Saved-for-later and "Complete the look" are P2.

### 6.6 Checkout
**Layout:** desktop two columns, steps left and a sticky summary right (collapsed "Order summary ₹X ▾" at the top on mobile). **Step indicator** uses the Rule as a progress line with four labelled stops (Address · Delivery · Payment · Review). This is a genuine sequence, so numbers are appropriate.

| Step | Content | UX notes |
|---|---|---|
| Sign-in gate | Single button **Continue with Google** following Google's official button guidelines | Appears only if signed out; returns here after sign-in |
| Address | Saved addresses as selectable list (radio rows) + "Add new address" form | PIN code first → auto-fills city/state; inline serviceability result; phone captured once |
| Delivery | Estimated delivery window, shipping fee or "Free" | Read-only if single option |
| Payment | Online (UPI / cards / netbanking / wallets) · Cash on Delivery (shows fee and eligibility) | Gateway opens in its own sheet; COD ineligible reasons are explained, not hidden |
| Review | Items, address, payment, **tax breakup**, total | Button label states the action and amount: **Pay ₹4,299** or **Place order** |

The place-order button disables with an inline spinner on press; on failure, it re-enables with a specific message and the entered data intact.

### 6.7 Order Confirmation and Tracking
Confirmation: a calm full-width panel with the order number (copy button), summary, delivery estimate, and two actions ("View order", "Continue shopping"). The stacked logo lockup appears once at the bottom as a sign-off. Order detail uses a **vertical timeline** (dots on the Rule): Placed · Confirmed · Packed · Shipped · Delivered, with timestamps; the current step is Ink, completed steps Sage Deep with a check, future steps Stone.

### 6.8 Account
List-based, text-forward pages: Orders (card rows with status chip, thumbnail strip, total), Addresses, Profile (name, phone, Google email read-only, sign-out, sign-out everywhere). Return request: step form (select items → reason → optional photo → refund or exchange → submit) with a plain-language policy summary at the top.

### 6.9 Sign-In Page
Centered, minimal: stacked lockup, one line ("Sign in to save your bag, track orders, and check out faster"), the **Continue with Google** button, and a link to the privacy policy. No other fields.

### 6.10 Static and Policy Pages
Single column, 680 px measure, h1 in Cormorant, body in Hanken, clear anchors, last-updated date. Size guides use responsive tables (horizontal scroll with a visible shadow cue on overflow).

---

## 7. Admin Specification

### 7.1 Principles
Same brand, higher density. **Page background Fog; working surfaces Paper separated by hairlines** (not floating cards). Base text 14 px, table rows 44 px (desktop) / 56 px touch. Sans only (no display serif) except the wordmark. All numbers tabular, Indian grouping, sign and label for negatives.

### 7.2 Shell
```
DESKTOP
┌─────────────────┬──────────────────────────────────────────────────────┐
│ Stylish World   │ Orders                      [Search  ⌘K]  Alerts  VS │
│ ─────────────   ├──────────────────────────────────────────────────────┤
│ Sell            │  (page title, primary action on the right)           │
│   Dashboard     │  (filters / tabs row)                                │
│   Orders     12 │  ┌──────────────────────────────────────────────┐    │
│   Returns     3 │  │ working surface (table / form / chart)       │    │
│ Stock           │  └──────────────────────────────────────────────┘    │
│   Products      │                                                      │
│   Inventory     │                                                      │
│ Money           │                                                      │
│   Finance       │                                                      │
│   Coupons       │                                                      │
│ Content         │                                                      │
│ Admin           │                                                      │
│   Staff · Settings                                                     │
└─────────────────┴──────────────────────────────────────────────────────┘
MOBILE: top bar (title, search) + bottom tabs: Dashboard · Orders · Products · Stock · More
```
Counts beside Orders/Returns are pending-action numbers. The active nav item is marked by an Ink 2 px left line (echoing the Rule), not a filled pill.

### 7.3 Dashboard
```
┌────────────────────────────────────────────────────────────────────────┐
│ Dashboard                               [Today | 7 days | 30 days | …] │
├──────────────┬──────────────┬──────────────┬──────────────┬────────────┤
│ Net revenue  │ Net profit   │ Margin       │ Orders       │ Avg order  │
│ ₹4,82,300    │ ₹71,450      │ 14.8%        │ 126          │ ₹3,828     │
│ +8% vs prev  │ −3% vs prev  │ −1.7 pts     │ +12%         │ +2%        │
├──────────────┴──────────────┴──────────────┴──────────────┴────────────┤
│ Revenue and profit (line, 30 days)             │ Needs your attention   │
│  ───────────────────────────────────────       │  14  orders to pack    │
│                                                │   6  to ship           │
│                                                │   3  returns to review │
├────────────────────────────────────────────────┤   5  low-stock items   │
│ Sales by category (horizontal bars)            │   2  failed payments   │
│ Clothing ████████████ 46%                      │   (each links through) │
│ Shoes    ███████ 27% …                         ├────────────────────────┤
├────────────────────────────────────────────────┤ Top products           │
│ Recent orders (6 rows)                         │ …                      │
└────────────────────────────────────────────────┴────────────────────────┘
```
KPIs sit in one hairline-divided row (not separate cards). Each shows value and comparison with the previous period using a **sign and text** ("+8%", "−3%"). Profit is the second KPI because it is the question the owner asks most. A **data-completeness banner** (Ochre tint) appears above the KPIs when costs are missing: "12 products have no cost price, so profit is understated. Fix now."

### 7.4 Tables (Orders, Products, Inventory, Customers, Expenses)
- Toolbar: search · filter chips (status, payment, channel, date) · column chooser · export · bulk-action bar (appears when rows are selected).
- Sticky header, sortable columns, keyboard-navigable rows, row click opens detail (full page on mobile, side panel optional on desktop).
- **Status chips:** pill, tint background + text (Confirmed = Sage, Packed = Slate, Shipped = Slate, Delivered = Sage, Cancelled/Failed = Brick, Awaiting = Ochre). The text label is always present.
- Pagination: keyset "Newer / Older" for large lists; page numbers for small ones. Row counts always visible.
- Empty state: one sentence and one action ("No orders match these filters. Clear filters").

### 7.5 Order Detail
Two-column on desktop: left = items, totals (with GST breakup), notes, timeline; right = customer, addresses, payment, shipment, internal notes. A sticky action bar shows only the **valid next actions** for the current status (e.g. "Mark packed", "Add shipment", "Cancel order"). Invalid actions are absent rather than disabled-with-mystery. Financial block (visible by permission): item cost snapshot, courier cost, gateway fee, **order profit** with a Brick "Loss" label when negative.

### 7.6 Product Editor
Tabs: **Details · Variants · Media · Pricing and cost · Tax and shipping · SEO**. Variants tab is a spreadsheet-like grid (SKU, option values, MRP, price, cost, stock, threshold) with bulk-fill. A right-hand "Readiness" list ticks off: images added, price set, **cost price set**, HSN/GST set, stock entered. Save as Draft is always possible; Publish is enabled once required items are complete or the owner explicitly accepts warnings.

### 7.7 Inventory
Table of variants with On hand · Reserved · Available · Low-stock flag · Avg cost · Value. Row action opens a side panel: Adjust, Stock-in, View ledger. Adjust requires a reason from a short list plus optional note. Ledger view is read-only, chronological, with who/when/why.

### 7.8 Finance: P&L
```
┌────────────────────────────────────────────────────────────────────────┐
│ Profit and loss          [This month ▾]  Compare to [Previous period ▾]│
│ ┌─ Data completeness ──────────────────────────────────────────────┐   │
│ │ 96% of order lines have a cost price. 14 orders lack courier cost.│   │
│ └──────────────────────────────────────────────────────────────────┘   │
│                                         This month      Previous       │
│ Gross sales (ex-GST)                    ₹6,12,400       ₹5,70,100      │
│  − Discounts                             −₹38,200        −₹31,000      │
│  + Shipping income                        ₹12,600         ₹11,900      │
│  − Refunds and returns                   −₹27,300        −₹19,800      │
│ Net revenue                             ₹5,59,500       ₹5,31,200      │
│  − Cost of goods sold                  −₹3,41,800      −₹3,20,400      │
│ Gross profit                            ₹2,17,700       ₹2,10,800      │
│  − Courier, packaging, COD handling      −₹52,300        −₹47,900      │
│  − Payment gateway fees                  −₹11,900        −₹11,200      │
│  − Write-offs                             −₹4,100         −₹2,600      │
│  − Operating expenses                   −₹96,000        −₹92,500      │
│ Net profit                                 ₹53,400         ₹56,600      │
│ Net margin                                    9.5%           10.7%      │
├────────────────────────────────────────────────────────────────────────┤
│ Waterfall chart: Net revenue → … → Net profit        [Export CSV]      │
└────────────────────────────────────────────────────────────────────────┘
```
*(Illustrative figures only.)* Rows with sub-items expand to drill-downs. Subtotal rows (Net revenue, Gross profit, Net profit) are weight 600 with a Mist top rule; the Net profit row is set larger. **If net profit is negative:** the number is shown with a minus sign in Brick, a "Loss" pill appears beside the label, and the copy reads "Net loss". No alarm styling beyond that.

### 7.9 Expenses
Fast entry form (amount first, then category chips, date defaulting to today, optional vendor/note/attachment, recurring toggle). List groups by month with category totals. On mobile, a floating "Add expense" button opens the form as a bottom sheet.

### 7.10 Charts
- Palette order: Ink, Sage Deep, Slate, Ochre, Stone. **Direct labels** on lines/bars preferred over legends; gridlines Mist; axis text `small` Pewter.
- Revenue vs profit: two lines (Ink, Sage Deep) with a soft 12% area fill under profit only.
- Category mix: horizontal bars (never pie/donut), sorted descending.
- P&L: waterfall; increases Sage Deep, decreases Brick, totals Ink.
- All charts have a data-table alternative (toggle "View as table") and meaningful `aria` summaries.

---

## 8. Motion

**Philosophy:** motion explains change; it never decorates. Nothing animates on scroll.

| Moment | Motion | Duration / easing |
|---|---|---|
| **The Rule (signature)** | On the first page view of a session the header's hairline **draws left to right** beneath the wordmark; afterwards it is static | 600 ms · standard |
| Drawers and sheets (menu, bag, filters) | Slide in from edge; scrim fades | 320 ms · standard / 200 ms exit |
| Add to bag | Bag count ticks up; drawer opens and the new row highlights with a Sage Tint wash that fades | 200 ms |
| Gallery change | Cross-fade | 200 ms |
| Product card hover (desktop) | Second image cross-fades; no lift or shadow | 200 ms |
| Category panel hover (home) | Image scales to 1.02 | 320 ms |
| Accordions | Height transition | 200 ms |
| Buttons and inputs | Colour/border change only | 120 ms |
| Toasts | Fade and 8 px rise; auto-dismiss after 5 s (pausable); never auto-dismiss errors | 200 ms |
| Skeletons | Very subtle shimmer (Fog → Paper) | 1.4 s loop |
| Checkout step change | Content cross-fade; the progress Rule extends to the next stop | 200 ms |

`prefers-reduced-motion: reduce` → durations set to 0, the Rule appears fully drawn, no scaling or shimmer.

---

## 9. Component Library

| Component | Specification |
|---|---|
| **Primary button** | Ink fill, Paper text, 2 px radius, 48 px tall (mobile) / 44 px (desktop), horizontal padding 24, full-width in forms and sticky bars. Hover: Graphite fill. Loading: label replaced by spinner, width fixed. Disabled: Mist fill, Pewter text |
| **Secondary button** | Paper fill, 1 px Ink border, Ink text. Hover: Fog fill |
| **Tertiary / text link** | Ink text, underline drawn as a 1 px Rule that expands from left on hover/focus (120 ms) |
| **Destructive** | Brick text and border, never filled. Confirm step required for irreversible actions |
| **Text input** | 48 px tall, 1 px Mist border, 2 px radius, label **above** (always visible, no floating labels), helper text below in Pewter. Focus: Ink border + focus ring. Error: Brick border, icon, and message ("Enter a 6-digit PIN code") |
| **Select / combobox** | Same as input; custom list with keyboard support |
| **Checkbox / radio** | 20 px, Ink when checked, label clickable, 44 px row hit area |
| **Quantity stepper** | − value + in a 1 px Mist frame; long-press repeats; clamps at stock limit with message |
| **Size / option box** | See §6.3 |
| **Swatch** | See §6.3 |
| **Badge / tag** | Pill, `caption` size, tint background. "New" = Sage Tint with Sage Deep text; "Low stock" = Ochre Tint; "Sold out" = Fog with Pewter text |
| **Filter chip** | Pill, 1 px Mist border; active = Ink border + remove icon |
| **Tabs** | Text tabs with a 2 px Ink underline on the active tab (the Rule), scrollable on mobile |
| **Accordion** | Hairline separators, chevron rotates, 56 px header, content padding 16 |
| **Breadcrumb** | `small`, Pewter, separators are "/" |
| **Drawer / sheet** | Scrim `rgba(0,0,0,0.4)`, 16 px top radius on mobile, focus trapped, Esc closes, returns focus to trigger |
| **Modal** | Rare; max 560 px; title, content, two actions; used only for confirmations |
| **Toast** | 4 px radius, Ink background with Paper text, one-line message ("Added to bag"), optional single action ("Undo") |
| **Banner (inline)** | Tint background by status, 1 px matching border, icon + text + optional action. Used for data-completeness, form errors, policy notes |
| **Skeleton** | Shapes identical to final content; no spinners on pages |
| **Empty state** | Short line + one action; optional monogram watermark in Mist at 96 px |
| **Timeline** | Vertical hairline with 10 px dots (Ink current, Sage Deep done, Stone future) |
| **Stepper (checkout)** | Horizontal Rule with four stops; current stop Ink filled |
| **Table** | See §7.4; header 12/16 Pewter, row hover Fog, selected row Sage Tint |
| **KPI row** | See §7.3 |
| **Date-range picker** | Presets first (Today, 7 days, Month, Quarter, Financial year), custom range second |
| **Command palette (admin)** | `⌘/Ctrl + K`, searches orders (by number, phone, AWB), products (SKU, name), customers |
| **Avatar** | Circle, Google photo or initials on Fog |

---

## 10. Content and Voice

**Voice:** calm, precise, warm. Short sentences. Sentence case everywhere. No exclamation marks, no "Oops", no hype.

| Context | Say | Avoid |
|---|---|---|
| Primary actions | Add to bag · Checkout · Place order · Pay ₹4,299 · Track order · Request return | Submit · Buy now!! · Click here |
| Sign-in | Continue with Google | Login / Register (there is one path) |
| Empty bag | Your bag is empty. Start with what's new. | Nothing here! |
| Sold out | Sold out in this size. Try another size or save it for later. | Sorry, out of stock |
| Low stock | Only 2 left | Hurry! Selling fast! |
| PIN not serviceable | We can't deliver to this PIN code yet. Try another address, or contact us. | Invalid pincode |
| Payment failed | Your payment didn't go through. You haven't been charged. Try again or choose another method. | Payment error 502 |
| Coupon invalid | This code has expired. | Invalid |
| Session expired | Your session ended. Sign in to continue; your bag is saved. | Unauthorized |
| Admin success | Product published · Stock updated · Refund issued | Success! |
| Admin permission | You don't have access to finance. Ask the owner to change your role. | 403 |
| Destructive confirm | Cancel order SW-2026-000123? The customer will be notified and stock released. [Cancel order] [Keep order] | Are you sure? |

**Naming consistency:** "Bag" for the cart (customer-facing); "Checkout" for the flow; "Order" for a placed order. The word on a button is the word in the resulting toast and email ("Publish" → "Published").

---

## 11. Imagery and Photography Direction

| Topic | Guideline |
|---|---|
| Style | Soft natural light, neutral backgrounds (Fog `#F4F4F2` or white), quiet compositions, lightly desaturated and consistently graded |
| Ratio | **4:5 portrait** for all catalogue and category images; 16:9 only for editorial banners (with a 4:5 mobile crop provided) |
| Resolution | Long edge ≥ 1600 px original; the pipeline generates responsive sizes (TRD §9.4) |
| Per product | Minimum 4 images: front, detail, alternate angle, context/on-model (clothing/shoes) or scale shot (watches/perfumes) |
| Clothing | On-model full length + detail of fabric; flat-lay optional |
| Shoes | 3/4 angle, side profile, sole, on-foot |
| Watches | Dial macro, side (crown), wrist shot, clasp |
| Perfumes | Bottle with box, close-up of label, soft shadow on neutral surface |
| Alt text | Describes product and view ("Black leather Derby shoe, side view") |
| Placeholders | Fog block at the final aspect ratio plus low-quality blur; never an empty gap |
| Do not | Overlay text on product photos, use stock imagery with visible third-party logos, mix lighting styles within a category |

---

## 12. Accessibility Requirements (WCAG 2.2 AA)

| Area | Requirement |
|---|---|
| Contrast | Text ≥ 4.5 : 1 (large text ≥ 3 : 1); UI components and focus indicators ≥ 3 : 1 against neighbours |
| Keyboard | Everything operable by keyboard; logical order; no traps (except intentional focus trap in open dialogs, with Esc) |
| Focus | Always visible (§3.6); focus moves into opened drawers/modals and returns to the trigger on close |
| Targets | ≥ 44 × 44 px (the 24 px WCAG minimum is not sufficient for our standard) |
| Forms | Visible labels, `autocomplete` attributes (name, tel, postal-code, address-line1), inline errors linked via `aria-describedby`, error summary at the top on submit, errors never colour-only |
| Structure | Landmarks (header, nav, main, footer), one `h1` per page, skip link to main content |
| Options | Size and colour pickers are radio groups with accessible names ("Size 9, only 2 left", "Colour Black, selected") |
| Live updates | `aria-live="polite"` for bag count, toasts, filter result counts |
| Images | Meaningful alt; decorative images empty alt |
| Zoom and reflow | Usable at 200% zoom and reflows at 320 px (400% zoom) without horizontal scrolling (except data tables with their own scroll region) |
| Motion | Respect `prefers-reduced-motion`; no autoplaying video with sound; carousels pausable and swipe-independent (buttons available) |
| Charts | Table alternative and text summary |
| Language | `lang="en"` set; ready for additional languages |
| Testing | axe in CI, plus manual keyboard and screen-reader pass (VoiceOver iOS, TalkBack, NVDA) on checkout and admin order processing |

---

## 13. Performance-Conscious UX

- Reserve space for every image (aspect ratio) to keep CLS near zero.
- Only the first hero image or first PDP image is `priority`; the rest lazy-load.
- Skeletons for lists, bag, and tables; optimistic updates for bag and wishlist.
- Self-hosted fonts, two families, subset, preloaded critical weight only.
- Defer payment, analytics, and chart scripts until needed (checkout and consent respectively; admin routes only).
- No auto-playing video in v1; no heavy carousels on the home page.

---

## 14. Trust and Conversion Guidelines
- Show total price **inclusive of taxes** from the first price shown; show tax breakup at checkout review.
- Delivery date or window visible before the customer commits (PDP PIN check, checkout).
- Return and exchange summary on PDP and in the footer; clear language, no fine print tricks.
- Payment icons and a plain "Payments are processed securely" line near the pay button.
- Reviews only from verified purchasers; show the real count.
- No pre-selected add-ons, no hidden fees, no forced account detail beyond what delivery needs.
- Contact options visible in the footer and on order pages (email, phone/WhatsApp if offered).

---

## 15. Design QA Checklist (per page before sign-off)

- [ ] Matches tokens (colour, type, spacing, radius); no one-off values
- [ ] Works at 320, 360, 768, 1024, 1440 px; no horizontal scroll (except tables)
- [ ] All states designed: loading, empty, error, success, disabled, long text, zero/one/many items
- [ ] Contrast, focus, keyboard, and screen-reader checks pass
- [ ] Images: correct ratio, alt text, no layout shift
- [ ] Copy follows voice rules and consistent action naming
- [ ] Prices and numbers: sans, tabular, Indian grouping, negatives signed
- [ ] Motion limited to the approved list, with reduced-motion fallback
- [ ] Lighthouse mobile targets met (Performance ≥ 90, Accessibility ≥ 95)
- [ ] No dark patterns

---

## 16. Deliverables and Handoff
1. Vector logo exports (stacked, wordmark + rule, monogram) and favicon set.
2. Figma (or equivalent) library mirroring §2 to §3 tokens and §9 components; pages for §6 and §7 at 360, 768, 1440.
3. Photography shot list per product family (§11).
4. Coded tokens file (`tokens.css`) and Tailwind config from §3.8.
5. Copy deck for static pages, emails, and system messages following §10.

**Open design questions:** (1) Does the owner have brand photography or a shot-list budget? (2) Any existing brand colours beyond black and white? (3) Should the header show the wordmark or the monogram on mobile (default: wordmark)? (4) Which trust claims can truthfully appear in the home trust strip? (5) Preferred languages after English?
