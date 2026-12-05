# Full Checklist

Item lists for Phases 1 and 2 of the anti-slop audit. Read `../SKILL.md` first for the process, gates, and output format.

Every item is phrased so it can be answered by looking at, measuring, or operating the rendered screen. Nothing here asks about intent, because intent questions live in Phase 3.

**Contents**

- Tier 1, defects (zero allowed): accessibility, keyboard, states, responsive, stability
- Tier 2, craft (fix or defend): typography, color, layout, motion, detail, copy, content, ornament

# Tier 1: Defects

Objective failures. Each has a right answer that does not depend on the design direction. `scripts/audit.js` covers the items marked **[script]**, and the rest are done by hand.

## Accessibility

- [ ] **[script]** Body text meets 4.5:1 contrast against its actual rendered background, with element and ancestor opacity folded in.
- [ ] **[script]** Large text (at least 24px, or at least 19px bold) and meaningful UI boundaries meet 3:1.
- [ ] **[script]** No focusable element has its focus ring removed without a replacement. `outline: none` with nothing in its place is a defect, not a style choice.
- [ ] **[script]** Every icon-only control has an accessible name (`aria-label`, `aria-labelledby`, or visually hidden text).
- [ ] **[script]** Every form input has a programmatically associated label. A placeholder is not a label.
- [ ] **[script]** Heading levels descend without skipping, and there is exactly one `h1`.
- [ ] **[script]** Images carry an alt attribute. Decorative images carry `alt=""`, which is correct and is not a failure.
- [ ] **[script]** Interactive controls are native elements or accessible primitives. A `div` with an `onclick` and no role, tabindex, or key handler is a defect. The script catches inline handlers and explicit roles only, so confirm the rest by tabbing.
- [ ] **[script]** No positive `tabindex` values.
- [ ] **[script]** Nothing focusable sits inside an `aria-hidden="true"` container.
- [ ] **[script]** `prefers-reduced-motion` is honored: large movement is removed or shortened, essential feedback remains. The script only confirms that a block exists, so read it and check it covers the motion that matters.
- [ ] No state is conveyed by color alone. Errors, status dots, chart series, and required fields all carry a second signal (icon, text, shape, pattern).

## Keyboard

- [ ] Tab order follows visual order. No focus jumps backward or into off-screen elements.
- [ ] Nothing traps focus except a modal, which traps it deliberately.
- [ ] Modals, drawers, popovers, and menus close on Escape.
- [ ] Opening an overlay moves focus into it, and closing returns focus to the trigger.
- [ ] No element is reachable by tab while hidden or visually off-canvas.
- [ ] Every hover-only affordance has a keyboard or focus equivalent. Content that only appears on hover is unreachable for a large fraction of users.

## States

- [ ] Every interactive element has visible hover, active or pressed, and focus-visible states, all three, distinguishable from each other.
- [ ] Async content has a loading state that reserves its final layout. A spinner that collapses to zero height and then expands is a defect.
- [ ] Every list, table, and container has an empty state that says what will appear and offers the action to create the first item.
- [ ] Every error state names what happened and gives a recovery path. A bare red border is a defect, and so is "Something went wrong."
- [ ] Disabled states are visually distinct from enabled and from loading, and communicate why where possible.
- [ ] Destructive actions are distinguishable from primary actions before the click, not only in the confirmation.

## Responsive and touch

- [ ] **[script]** No horizontal overflow at 375px. Nothing requires sideways scrolling except deliberate carousels and wide tables in their own scroll container.
- [ ] **[script]** Touch targets clear the WCAG 2.2 minimum of 24px, and reach 44px where the design allows. Inline links inside a sentence are exempt.
- [ ] Text does not overlap, clip, or truncate mid-word at any viewport between 320px and 2560px.
- [ ] Fixed and sticky elements do not cover content or each other on short viewports (a 375x667 phone in landscape is the stress case).
- [ ] Mobile inputs use the right `type` and `inputmode`, so the correct keyboard appears.
- [ ] Hover-dependent interactions have a tap equivalent on touch devices.

## Stability and loading

- [ ] **[script]** No visible layout shift after first paint. Cumulative layout shift stays under 0.1. Images, embeds, and ad slots have reserved dimensions.
- [ ] Web fonts do not cause a flash of invisible text. Use `font-display: swap` or equivalent, with a metric-compatible fallback so the swap does not reflow.
- [ ] Images are served at a sensible size for their rendered box. A 3000px-wide hero image in a 600px slot is a defect.
- [ ] The screen is usable before all assets load.

# Tier 2: Craft

Judgment calls. Each failure is fixed or recorded as a deliberate choice with a reason. Items marked *(conditional)* encode a preference that is legitimate to violate on purpose, and the conditional is there to catch the accidental version.

The script's scale read-out (`scales` and the `spacingScale` and `radiusScale` checks) gives you the numbers for several of these. A number is not a verdict, but it is the start of one.

## Typography

- [ ] There is clear size contrast between heading and body, distinct steps on a scale rather than a two-pixel difference.
- [ ] Hierarchy uses weight and color, not size alone, to separate primary from secondary text.
- [ ] *(conditional)* Primary reading content is around 16px. Below 14px is a defect regardless. 14px to 15px is acceptable only for deliberately dense operational UI, where it must be applied consistently rather than in one stray component.
- [ ] Body line height is around 1.5, and large headings are tighter (roughly 1.0 to 1.2).
- [ ] Reading measure is capped around 60 to 75 characters, not the full container width.
- [ ] Paragraphs are separated by real space (at least 1em), not single line breaks.
- [ ] Large display headings have tightened letterspacing, small uppercase labels have slightly opened letterspacing, and body is left at default.
- [ ] No heading drops a single orphan word onto its own line.
- [ ] Numbers that align in a column or change in place use tabular figures.
- [ ] Real typographic characters are used: curly quotes, true apostrophes, en dashes for ranges, and a real multiplication sign rather than the letter x. Agent-written copy uses no em dashes. An em dash in copy the user supplied is named and asked about, never silently kept or removed.
- [ ] The type scale has a countable number of steps and every size on the screen is one of them. The script reports the distinct sizes in use.

## Color and contrast

- [ ] Color roles are defined and consistent: it is possible to say which values are surface, which are text, and which are accent, and each one is used for its role.
- [ ] Accent color is rationed to what it means. However many accents the design uses, each one appears on a nameable class of thing rather than on everything interactive.
- [ ] Any gradient is used consistently as part of the palette rather than reached for whenever a surface felt empty. The default violet-to-blue across hero, button, and background is the specific thing to catch.
- [ ] There is a committed contrast spine. The interface does not sit in a band of mid-tone grays with nothing anchoring either end.
- [ ] There are no thick colored borders standing in for real separation.
- [ ] *(conditional)* Separation is achieved with whitespace and background steps before reaching for a border. Border-forward and rule-forward directions are valid, but then borders are systematic, on a consistent weight and color scale, rather than scattered.
- [ ] Hover, active, and focus colors are steps on the accent or neutral scale, not one-off values.
- [ ] Dark mode, if present, is its own surface and text scale. A naive inversion is the failure.
- [ ] Any blur or translucency communicates real layering and keeps foreground text legible at every background it can sit over.

## Layout and spacing

- [ ] All spacing sits on a consistent scale (4px or 8px base). The script reports what share of spacing declarations fall off it, which is the number to read rather than the length of the list.
- [ ] Space is uneven in the right direction: more between sections than within groups, so structure reads by proximity before it reads by borders.
- [ ] Padding is differentiated by component and density, not identical everywhere.
- [ ] The radius set is constrained to two or three values, assigned by component scale. One radius on everything and a random radius everywhere are both failures. Pills and circles are shapes rather than steps, and do not count against the budget.
- [ ] Nested elements use concentric radii (inner equals outer minus padding).
- [ ] *(conditional)* Cards are not nested inside cards, and internal grouping uses space and subtle background steps. Nesting is acceptable where the inner element is genuinely a separate object the user acts on.
- [ ] Card and grid heights are content-driven rather than force-equalized into a rigid grid, unless equal heights are doing real work, like a comparison.
- [ ] Text width is constrained even inside wide containers.
- [ ] Buttons, pills, and icons are optically centered, not merely box-centered.
- [ ] Icons align to their visual edge, not their bounding box.
- [ ] *(conditional)* Whitespace is generous relative to the density the product needs. Dense tools legitimately compress this, but then the density is uniform and deliberate, not compressed in some regions and airy in others.

## Motion

- [ ] State transitions are eased rather than snapping, wherever continuity helps comprehension.
- [ ] UI state changes are fast (roughly 120ms to 200ms), entering and leaving elements are 150ms to 250ms, and large surfaces stay under about 400ms.
- [ ] Easing is mostly ease-out, ease-in is used for leaving, and linear is not used for movement.
- [ ] Bounce, elastic, and spring overshoot are reserved for a few moments, not applied globally.
- [ ] Scale-on-hover and shadow-lift are not applied indiscriminately to every card and button.
- [ ] Animations use `transform` and `opacity`, not width, height, top, or margin.
- [ ] The same kind of change uses the same duration and curve everywhere, and the values live in tokens rather than inline per component. The script reports the distinct durations and easing curves in use.
- [ ] Pressed feedback is small and fast, not a wobble.
- [ ] Scroll-triggered animation, if present, does not delay content the user came for.

## Detail

- [ ] Elevation follows a small, consistent shadow scale with one implied light source. The script reports the distinct shadow values in use.
- [ ] Long strings, zero-item, one-item, and very large counts all render without breaking layout. Test with a 60-character name and a count of 1,000,000.
- [ ] Truncation is deliberate. It happens at a defined width with a way to see the full value, not by accident.
- [ ] Dates, currencies, and numbers are formatted consistently and locale-appropriately.
- [ ] A final optical pass has been done for one-pixel misalignments, off-center glyphs, and off-scale gaps.

## Copy

- [ ] The competitor test: swap in a rival's name on the boldest claim. If it still reads as true, the claim is empty.
- [ ] No category-neutral buzzwords, such as "build the future," "scale without limits," "streamline," "empower," "seamless," or "unlock." Watch for synonym-swapped versions of the same emptiness.
- [ ] Buttons are labeled by outcome, not mechanism: "Send invite," not "Submit."
- [ ] An action keeps its name through the whole flow. The button that says "Publish" produces a toast that says "Published."
- [ ] System messages name what happened and what to do next, in the interface's voice.
- [ ] Things are named by what the user controls, not by how the system is built. A person manages notifications, not webhook config.
- [ ] Sentence case is used consistently, and Title Case Is Not Applied To Everything.
- [ ] Each element does one job: a label labels, an example demonstrates, and nothing quietly does double duty.

**Worked example.** "Empower your team to scale collaboration without limits" becomes "Invite three teammates and they are editing your board in under a minute." The second is falsifiable, which is what makes it a claim.

## Content and imagery

- [ ] No lorem ipsum, no "John Doe," no `$1,234.56` repeated down a column, no six identical testimonials.
- [ ] Sample data has realistic variance: different name lengths, some empty fields, at least one edge case visible.
- [ ] Imagery is specific to the product: real screenshots, real data, purposeful illustration.
- [ ] No abstract 3D blobs, hyper-symmetrical generated illustration, or generic stock standing in for real content.
- [ ] Avatars are not all the same generated style at the same angle.
- [ ] Charts show plausible data, not a smooth ascending line.

## Ornament

- [ ] No library's hallmark piece survives unmodified. Preset WebGL backgrounds, aurora gradients, spotlight cards, marquees, and similar signature effects are rebuilt on this project's tokens or cut. Recoloring is not rebuilding.
- [ ] Decorative elements do not compete with the content for attention at first glance.
- [ ] Structural devices (eyebrows, numbering, dividers, rules) encode something true about the content. Numbered markers appear only where the content is genuinely a sequence.
- [ ] Effects are consistent. If glass appears on one surface, the rule for where glass appears is nameable.
