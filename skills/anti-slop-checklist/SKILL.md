---
name: anti-slop-checklist
description: "Audit a web UI for generic, templated, AI-generated tells before calling it done. Use whenever finishing, reviewing, or polishing any screen (landing page, dashboard, component, marketing site, app view), and whenever someone says a design looks generic, templated, soulless, \"AI-generated,\" \"like a template,\" or \"like every other site.\" Also use when a design is finished but something feels off and the reason is not obvious. Runs a tiered audit across accessibility, typography, color, layout, motion, states, and copy. Aesthetic-agnostic: it audits craft and intentionality, not a particular look."
license: MIT
metadata:
  author: "Smaraputra"
  version: "1.0.0"
---

# Anti-Slop Checklist

An audit you run against a screen that already exists, in a real browser, at a real viewport, before shipping it.

This tests for craft and intentionality, not for a particular look. A loud, maximalist design can pass every item, and so can a quiet one. The failure mode it catches is the unowned default, never the presence of color, motion, or ornament.

What this is not: design direction (it audits a result, it does not generate a look, and for that you want a design-direction skill such as `frontend-design` if available), a code linter (it judges the rendered screen, not source style), or a brand strategy review.

Do not wire a fixed design system into every build. A single spec applied everywhere homogenizes output, which is the exact slop this exists to prevent. Pull a specific system deliberately, per screen, only where that system is what you actually want.

## How to run it

Four phases, in order. Stop and fix between phases, because later phases are wasted on a screen that fails Phase 1.

| Phase | What | Gate |
| --- | --- | --- |
| 0 | Fingerprint pass (30 seconds, by eye) | Any hit is a flag, not a fail |
| 1 | Tier 1 defects (measured, partly scriptable) | **Zero allowed** |
| 2 | Tier 2 craft (judged, per item) | Each failure fixed **or** written down with a reason |
| 3 | Tier 3 signature (defended in writing) | No pass/fail, but the answers must exist |

The full item lists for Tiers 1 and 2 are in `references/full-checklist.md`. Read that file when you reach Phase 1. This file holds the process and the parts you need every time.

The checklist is not binary. Tier 1 is, and it gates at zero. Tier 2 and Tier 3 are judgment, and what keeps them honest is the write-down requirement: an unrecorded failure is a defect, a recorded one is a decision.

## Phase 0: Fingerprint pass

Look at the screen cold, for thirty seconds, and count how many of these 13 tells are present. They are not wrong individually, but each one is a place where something got chosen for you.

**Layout and component tells**

- Centered hero: tiny uppercase eyebrow, oversized headline, one-line subhead, two buttons
- The button pair "Get Started" plus "Learn More" (or "Start free" plus "Book a demo")
- Three-card feature grid, each card an outline icon at low opacity above a bold noun above two lines of gray text
- Alternating white and `#F9FAFB`-ish section backgrounds down the whole page
- A logo cloud of five grayscale logos labeled "Trusted by teams at"
- Numbered markers (01 / 02 / 03) on content that is not actually a sequence
- Testimonial grid of three to six identical cards with generated avatars

**Surface tells**

- Inter, or the system sans, unchanged
- Violet-to-blue gradient reused across hero, primary button, and background blobs
- One border radius on every surface (the `rounded-2xl`-on-everything look)
- The same drop shadow under every card, at rest
- Emoji used as bullets or section markers
- Icon set left entirely as one library's defaults, all at the same size and weight

**Current AI-design clusters.** Count these separately from the 13. Each is legitimate for some briefs, but they show up regardless of subject:

1. Warm cream ground (near `#F4F1EA`), high-contrast serif display, terracotta or warm-clay accent (near `#D97757`)
2. Near-black ground with a single acid-green or vermilion accent
3. Broadsheet layout: hairline rules, zero radius, dense newspaper columns

**Reading the count.** Zero to two of 13 is normal. Three to five means the screen is assembled from defaults and Phase 3 will be hard to answer. Six or more means stop auditing and go back to design direction, because the checklist cannot fix this. Landing on a cluster is not itself a failure, but it raises the bar for Phase 3, question 5.

These tells rotate. If more than a year has passed since this list was written (mid-2026), refresh it against what current generators actually produce before trusting it.

## Phase 1: Tier 1 defects

Objective, measurable, and **zero are allowed to ship**. These have right answers and are not matters of taste.

Run `scripts/audit.js` first. It reports contrast, focus-ring suppression, heading order, image alt, form labels, accessible names, non-native interactive elements, positive tabindex, focusable content inside `aria-hidden`, horizontal overflow, touch targets, reduced-motion support, and cumulative layout shift. It also reads out the type, radius, shadow, spacing, and motion scales the page actually uses, which Tier 2 asks you to judge.

Do not claim a contrast ratio you did not compute. "Verified, not eyeballed" means a number came from somewhere.

### Running the script

The file assigns `antiSlopAudit` to `globalThis` and does not auto-run. The return value carries the verdict on its own, which matters because browser automation tools cannot see console output.

Browser console: paste the file, then call it.

```js
antiSlopAudit()
antiSlopAudit({ root: '#app' })
```

Browser automation tools (for example a Playwright `browser_evaluate`-style call) typically take a function expression, so read the file and wrap its contents:

```js
() => { /* contents of scripts/audit.js */ ; return antiSlopAudit({ silent: true }); }
```

If the page can reach the file over HTTP, injecting it is cheaper than pasting it:

```js
async () => {
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '<url to audit.js>';
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return antiSlopAudit({ silent: true });
}
```

Read `verdict` and `summary` first, then open the individual checks. Every check reports its tier, so Tier 1 failures are the gate and the Tier 2 entries are input to Phase 2.

Re-run at 375px. Overflow, touch targets, and layout shift are viewport-bound and a pass at desktop width says nothing about mobile.

### What the script cannot do

Roughly half of Tier 1 is keyboard and state behavior, which has to be done by hand. Tab through the screen, open and close every overlay, and trigger every error path. See `references/full-checklist.md`, Tier 1.

Known limits, so you do not over-trust a clean result:

- Focus detection is static stylesheet analysis. It catches an author rule that removes the ring without replacing it. Focus rings applied by JavaScript, or from a cross-origin stylesheet, are invisible to it, and it reports which sheets it could not read.
- Non-native interactive detection catches inline `onclick` attributes and explicit roles only. A `div` wired up with `addEventListener` does not appear.
- Contrast over a gradient or background image is approximate and is flagged as such.
- Reduced-motion is a presence check. That a `@media (prefers-reduced-motion)` block exists does not prove it covers the motion that matters.

## Phase 2: Tier 2 craft

Judgment calls about defaults. Go item by item through `references/full-checklist.md`, Tier 2. For each failure, either fix it or record it as a deliberate choice with a one-line reason. An unrecorded failure is a defect, a recorded one is a decision.

Several Tier 2 items are written conditionally, because they encode a preference rather than a rule. Density, border-forward separation, and 16px body text are all legitimate to violate on purpose. The conditional phrasing is there so the item still catches the accidental version. Honor it, and do not silently harden a preference into a rule.

The script's scale read-out feeds this phase directly. A page with 13 distinct font sizes, 6 radius values, or three easing curves is not automatically wrong, but each of those numbers is a claim you should be able to defend.

## Phase 3: Signature

Intent is not visible in pixels. Inter chosen deliberately and Inter left as a default render identically, so an item that asks "was this chosen?" can always be answered yes and therefore checks nothing.

Instead, answer these in writing. A missing or circular answer ("it looked good," "it's clean," "it's what the framework uses") is the failure.

1. **Type.** Name every family on the screen and give one sentence on why it fits *this* product. "It's the default" is a fail.
2. **Accent.** Name the accent color and what it means here. Then count how many distinct things wear it. If the count and the meaning do not match, the accent is decoration.
3. **Signature element.** What is the one thing someone would remember about this screen? Point at it. If nothing qualifies, the screen has no signature, and say so rather than inventing one.
4. **Ornament.** For each gradient, glass panel, glow, blur, texture, and background effect: what would break if it were deleted? "It would look emptier" is a fail. If it came from a library, say what was changed from the preset, because recoloring is not changing.
5. **The cold test.** Strip the logo and the product name. Would this read as made for this product, or as a screen that could carry any name? Answer honestly, because this is the item the whole checklist exists to serve.
6. **Copy.** Take the boldest claim on the page and swap in a competitor's name. If it still reads as true, it is not a claim.

## With antislop

This section applies only when the third-party `antislop` plugin (github miqdadbadjuber/anti-slop) is installed. Without it, this checklist's own verdict stands.

antislop owns the final verdict, and this checklist is its measurement and craft layer. Load its `antislop` and `antislop-ui` skills, run Phases 0 to 3 as written, then close with antislop's Delivery Gate. Fill these Delivery Gate lines from this audit:

| Delivery Gate line | Evidence from this audit |
| --- | --- |
| R-03 mobile | `horizontalOverflow` and `touchTargets` from the 375px run |
| R-25 contrast | `contrast` ratios from the script |
| R-27 states | Tier 1 States, checked by hand |
| R-32 keyboard and focus | `focusVisible` plus the by-hand tab-through |
| R-20 and R-31 | Phase 3 answers |

The report is this audit without its Verdict section, followed by the Delivery Gate. One screen gets one verdict, and it is the gate's.

## Output format

Report results as a filled audit, not prose. Use this shape:

```markdown
## Anti-slop audit: [screen name] at [viewport]

**Fingerprint:** N of 13 tells present ([list them]). Clusters: [none, or which].

### Tier 1: defects (must be zero)

- [FAIL] [item]: [location]: [measured value vs. required]
- [PASS] [count] checks passed

### Tier 2: craft

- [FAIL] [item]: [location]: [what is wrong]
- [NOTED] [item]: deliberate: [one-line reason]
- [PASS] [count] items passed

### Tier 3: signature

1. Type: [answer]
2. Accent: [answer]

### Verdict

[Ships / Blocked on N Tier 1 defects / Needs design direction, not polish]
```

Every failure needs a **location** (selector, component name, or region) and, where measurable, a **number**. A failure without a location is not actionable and will not get fixed.

Report at most the ten highest-impact Tier 2 failures. A list of forty is a list nobody reads.

## Known biases in this checklist

Stated so they can be argued with rather than absorbed.

- It assumes a reading-oriented interface. Dense operational tools (trading terminals, admin consoles, IDEs) legitimately break the whitespace, body-size, and nesting items. The conditionals cover this, but read them carefully.
- It favors whitespace over borders for separation. Border-forward directions are valid, and the item is written to catch the accidental version.
- It has more to say about restraint than about maximalism. A maximalist screen needs elaborate execution, and this checklist is thinner on judging that well.
- The scriptable half of Tier 1 is accessibility-heavy, simply because that is what is mechanically checkable. Do not read a clean script run as a clean screen.

## Files

- `references/full-checklist.md`: the full Tier 1 and Tier 2 item lists, grouped by category. Read at Phase 1.
- `scripts/audit.js`: browser audit for the mechanically checkable Tier 1 items, plus the Tier 2 scale read-out.
- `scripts/fixture.html`: a page that is deliberately wrong in one specific way per check, with the expected counts in its header comment. Run the audit against it after changing the script.
