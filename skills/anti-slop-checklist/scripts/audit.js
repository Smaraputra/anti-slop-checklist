/*
 * anti-slop audit: mechanical checks against a rendered page.
 *
 * Covers the Tier 1 items marked [script] in references/full-checklist.md, plus a
 * read-out of the scales the page actually uses (type, radius, shadow, motion) that
 * Tier 2 asks you to judge. It does not cover keyboard flow, empty and error states,
 * copy, or anything requiring intent. Those stay by hand.
 *
 * Defining this file assigns `antiSlopAudit` to globalThis; it does not auto-run.
 *
 * HOW TO RUN
 *
 *   Browser console:
 *     paste this file, then call        antiSlopAudit()
 *                                       antiSlopAudit({ root: '#app' })
 *
 *   Browser automation tools that evaluate a function expression in the page
 *   (a Playwright-style browser_evaluate call, CDP evaluate, and similar): wrap the file contents:
 *     () => { <paste this whole file here>; return antiSlopAudit(); }
 *
 * The return value is JSON-serializable and carries the verdict on its own, so the
 * automation callers do not depend on console output (which they cannot see).
 *
 * Re-run after resizing. Overflow, touch targets, and layout shift are viewport-bound.
 */

globalThis.antiSlopAudit = function antiSlopAudit(options) {
  const opts = Object.assign(
    {
      root: null,
      craftTargetPx: 44, // the checklist's bar, and Apple HIG / WCAG 2.5.5 AAA
      wcagTargetPx: 24, // WCAG 2.2 SC 2.5.8 AA
      spacingBase: 4,
      maxRadii: 3,
      maxItems: 25, // per check, to keep the payload readable through an automation tool
    },
    options || {}
  );

  const root = opts.root ? document.querySelector(opts.root) : document.body;
  if (!root) throw new Error('anti-slop: root not found: ' + opts.root);

  const caveats = [];
  const checks = {};

  /* ------------------------------------------------------------------ *
   * Color parsing
   *
   * getComputedStyle().color is NOT always rgb()/rgba(). Chrome returns the
   * authored color space verbatim, so a Tailwind v4 page yields "oklch(...)".
   * A regex over rgb() silently skips those elements. Canvas parses anything
   * the browser accepts and clamps to sRGB, which is what contrast math wants.
   * ------------------------------------------------------------------ */

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const parseColor = (str) => {
    if (!str) return null;
    const s = String(str).trim();
    if (!s || s === 'none' || s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

    // Fast path: rgb()/rgba(), which is still what most pages compute to.
    const m = s.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      if (p.length >= 3 && p.slice(0, 3).every((n) => Number.isFinite(n))) {
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 && Number.isFinite(p[3]) ? p[3] : 1 };
      }
    }

    // Validity probe: an unparseable value leaves fillStyle at whatever it was,
    // so two different sentinels must converge for the value to be real.
    ctx.fillStyle = '#000000';
    ctx.fillStyle = s;
    const first = ctx.fillStyle;
    ctx.fillStyle = '#ffffff';
    ctx.fillStyle = s;
    if (first !== ctx.fillStyle) return null;

    ctx.globalCompositeOperation = 'copy';
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
  };

  const luminance = ({ r, g, b }) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };

  const contrastRatio = (c1, c2) => {
    const l1 = luminance(c1);
    const l2 = luminance(c2);
    const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
    return (hi + 0.05) / (lo + 0.05);
  };

  const composite = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });

  /* ------------------------------------------------------------------ *
   * DOM helpers
   * ------------------------------------------------------------------ */

  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TITLE', 'META', 'LINK', 'HEAD', 'OPTION', 'TEMPLATE']);

  const visible = (el) => {
    if (SKIP_TAGS.has(el.tagName)) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  // Every opacity between el and the root multiplies into what you actually see.
  const inheritedOpacity = (el) => {
    let o = 1;
    let node = el;
    while (node && node.nodeType === 1) {
      const v = parseFloat(getComputedStyle(node).opacity);
      if (Number.isFinite(v)) o *= v;
      node = node.parentElement;
    }
    return o;
  };

  const label = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls =
      typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
        : '';
    return el.tagName.toLowerCase() + id + cls;
  };

  const snippet = (el) => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 48);

  const NATIVE_INTERACTIVE = 'a[href], button, input, select, textarea, summary, [contenteditable="true"]';
  const FOCUSABLE = NATIVE_INTERACTIVE + ', [tabindex]:not([tabindex="-1"])';

  const all = [root, ...root.querySelectorAll('*')];
  const visibleEls = all.filter(visible);

  const finish = (arr) => ({
    count: arr.length,
    items: arr.slice(0, opts.maxItems),
    truncated: Math.max(0, arr.length - opts.maxItems),
  });

  const record = (key, tier, failures, passNote, extra) =>
    (checks[key] = Object.assign(
      { tier, status: failures.length ? 'fail' : 'pass', note: failures.length ? undefined : passNote },
      finish(failures),
      extra || {}
    ));

  /* ------------------------------------------------------------------ *
   * Accessible name (pragmatic subset of accname, not the full algorithm)
   * ------------------------------------------------------------------ */

  const fromLabelledby = (el) => {
    const ref = el.getAttribute('aria-labelledby');
    if (!ref) return '';
    return ref
      .split(/\s+/)
      .map((id) => {
        const target = document.getElementById(id);
        return target ? (target.textContent || '').trim() : '';
      })
      .join(' ')
      .trim();
  };

  const accessibleName = (el) => {
    const aria = (el.getAttribute('aria-label') || '').trim();
    if (aria) return aria;
    const byRef = fromLabelledby(el);
    if (byRef) return byRef;
    if (el.tagName === 'INPUT' && /^(submit|reset|button)$/i.test(el.type) && el.value.trim()) return el.value.trim();
    const text = (el.textContent || '').trim();
    if (text) return text;
    const img = el.querySelector('img[alt]');
    if (img && img.alt.trim()) return img.alt.trim();
    const svgTitle = el.querySelector('svg title, svg > desc');
    if (svgTitle && (svgTitle.textContent || '').trim()) return svgTitle.textContent.trim();
    const title = (el.getAttribute('title') || '').trim();
    if (title) return title;
    return '';
  };

  // Form controls: textContent is meaningless (or, for <select>, actively misleading).
  const formControlName = (el) => {
    const aria = (el.getAttribute('aria-label') || '').trim();
    if (aria) return aria;
    const byRef = fromLabelledby(el);
    if (byRef) return byRef;
    if (el.id) {
      const escaped = window.CSS && CSS.escape ? CSS.escape(el.id) : el.id;
      const forLabel = document.querySelector('label[for="' + escaped + '"]');
      if (forLabel && (forLabel.textContent || '').trim()) return forLabel.textContent.trim();
    }
    const wrapping = el.closest('label');
    if (wrapping && (wrapping.textContent || '').trim()) return wrapping.textContent.trim();
    const title = (el.getAttribute('title') || '').trim();
    if (title) return title;
    return '';
  };

  /* ------------------------------------------------------------------ *
   * Stylesheet scan: read once, reuse
   * ------------------------------------------------------------------ */

  const styleRules = [];
  const unreadableSheets = [];
  let sawReducedMotionQuery = false;

  const walkRules = (list) => {
    for (const rule of list) {
      const condition = rule.conditionText || (rule.media && rule.media.mediaText) || '';
      if (/prefers-reduced-motion/.test(condition)) sawReducedMotionQuery = true;
      // Collect before recursing. A CSSStyleRule also exposes an (often empty)
      // cssRules list now that CSS nesting is supported, so an else-if here
      // would drop every plain style rule on the floor.
      if (rule.selectorText) styleRules.push(rule);
      if (rule.cssRules && rule.cssRules.length) walkRules(rule.cssRules);
    }
  };

  for (const sheet of document.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch (err) {
      unreadableSheets.push(sheet.href || '(inline)');
      continue;
    }
    if (rules) walkRules(rules);
  }

  if (unreadableSheets.length) {
    caveats.push(
      unreadableSheets.length +
        ' stylesheet(s) are cross-origin and unreadable, so focus-style detection may under-report: ' +
        unreadableSheets.slice(0, 3).join(', ')
    );
  }

  /* ------------------------------------------------------------------ *
   * 1. Contrast (Tier 1)
   * ------------------------------------------------------------------ */

  const hasOwnText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);

  // Composite background layers down to the first opaque ancestor.
  const effectiveBackground = (el) => {
    const layers = [];
    let approximate = false;
    let node = el;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') approximate = true;
      const c = parseColor(cs.backgroundColor);
      if (c && c.a > 0) {
        layers.unshift(c);
        if (c.a >= 1) return { color: layers.reduce((acc, l) => composite(l, acc)), approximate };
      }
      node = node.parentElement;
    }
    const white = { r: 255, g: 255, b: 255, a: 1 };
    return { color: layers.reduce((acc, l) => composite(l, acc), white), approximate };
  };

  const contrastFailures = [];
  const contrastUnparsed = [];
  const unrevealed = [];

  visibleEls.filter(hasOwnText).forEach((el) => {
    const cs = getComputedStyle(el);
    const fg = parseColor(cs.color);
    if (!fg) {
      contrastUnparsed.push({ el: label(el), color: cs.color });
      return;
    }
    const opacity = inheritedOpacity(el);
    if (opacity < 0.02) {
      // Almost always a scroll-reveal that has not fired yet. It is not a contrast
      // question, but it does mean this run did not see the whole page.
      unrevealed.push({ el: label(el), text: snippet(el) });
      return;
    }

    const bg = effectiveBackground(el);
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const required = large ? 3 : 4.5;

    const fgEffective = { r: fg.r, g: fg.g, b: fg.b, a: fg.a * opacity };
    const ratio = contrastRatio(composite(fgEffective, bg.color), bg.color);

    if (ratio < required) {
      contrastFailures.push({
        el: label(el),
        text: snippet(el),
        ratio: +ratio.toFixed(2),
        required,
        font: size + 'px/' + weight,
        opacity: opacity < 1 ? +opacity.toFixed(2) : undefined,
        approximate: bg.approximate || undefined,
      });
    }
  });

  record('contrast', 1, contrastFailures, 'all text meets its threshold', {
    unparsedColors: contrastUnparsed.length ? finish(contrastUnparsed) : undefined,
    textElementsChecked: visibleEls.filter(hasOwnText).length - unrevealed.length - contrastUnparsed.length,
  });
  if (contrastFailures.some((f) => f.approximate)) {
    caveats.push('Some contrast results sit over a background-image or gradient and are approximate, so confirm those by eye.');
  }

  // A scroll-reveal page audits incomplete: whatever has not been revealed was not
  // measured, so a clean result covers only the part of the page that was visible.
  checks.contentCoverage = Object.assign(
    {
      tier: 1,
      status: unrevealed.length ? 'warn' : 'pass',
      note: unrevealed.length
        ? 'Text sitting at near-zero opacity was not measured. Scroll the page to reveal it and re-run, or the contrast result covers only part of the screen.'
        : 'all text on the page was measurable',
    },
    finish(unrevealed)
  );
  if (unrevealed.length) {
    caveats.push(
      unrevealed.length +
        ' text elements were invisible at audit time (scroll-reveal or similar), so contrast coverage is partial. Scroll through the page and re-run.'
    );
  }

  /* ------------------------------------------------------------------ *
   * 2. Focus-visible styling (Tier 1)
   *
   * Static, because programmatic focus is modality-dependent: after any real
   * mouse click, el.focus() no longer matches :focus-visible on buttons and
   * links, so probing by focusing reports a false failure for every one of
   * them. A synthetic keydown does not restore keyboard modality (untrusted).
   * ------------------------------------------------------------------ */

  // The UA focus ring lives in the user-agent stylesheet, which is not exposed
  // through document.styleSheets, and the resting computed outline is `none` on
  // nearly everything. So the question is not "is there an outline right now" but
  // "did the author remove the UA ring without replacing it".
  const value = (style, prop) => (style.getPropertyValue(prop) || '').trim().toLowerCase();
  const isNothing = (v) => v === 'none' || v === '0' || v === '0px';

  const suppressesOutline = (style) => {
    const shorthand = value(style, 'outline');
    if (isNothing(shorthand)) return true;
    if (value(style, 'outline-style') === 'none') return true;
    return isNothing(value(style, 'outline-width'));
  };

  const INDICATOR_PROPS = [
    'outline', 'outline-color', 'outline-width', 'outline-style',
    'box-shadow', 'border', 'border-color', 'border-width',
    'background', 'background-color', 'color',
    'text-decoration', 'text-decoration-color',
  ];

  // `outline: none` expands to `outline-color: initial` and `outline-width: initial`
  // in the CSSOM, so a rule that only suppresses the ring still reports outline
  // longhands. Keywords that reset a property are never an indicator.
  const RESET_KEYWORDS = new Set(['initial', 'unset', 'revert', 'revert-layer', 'inherit']);

  const providesIndicator = (style) => {
    const outlineKilled = suppressesOutline(style);
    for (const prop of INDICATOR_PROPS) {
      const v = value(style, prop);
      if (!v || RESET_KEYWORDS.has(v)) continue;
      if (prop.startsWith('outline') && outlineKilled) continue; // no ring is drawn
      if (prop.startsWith('outline') || prop === 'box-shadow') {
        if (isNothing(v)) continue; // a suppression is not an indicator
      }
      return true;
    }
    return false;
  };

  const stripFocusPseudo = (part) =>
    part
      .replace(/:focus-visible|:focus-within|:focus/g, '')
      .replace(/::[a-z-]+/gi, '')
      .trim();

  const focusableEls = [...root.querySelectorAll(FOCUSABLE)].filter(visible);
  const focusableSet = new Set(focusableEls);
  const focusCovered = new Set();
  const outlineSuppressed = new Set();

  // The focus pseudo may sit on an ancestor (`.card:focus-within .title`), so match
  // the full selector and also its leading compound.
  const focusableMatching = (selectorPart) => {
    const bare = stripFocusPseudo(selectorPart);
    if (!bare) return focusableEls; // e.g. `:focus-visible {}` on its own
    const found = [];
    for (const selector of [bare, bare.split(/\s+/)[0]]) {
      if (!selector) continue;
      try {
        for (const el of document.querySelectorAll(selector)) {
          if (focusableSet.has(el)) found.push(el);
        }
      } catch (err) {
        /* selector we cannot reconstruct; skip rather than guess */
      }
    }
    return found;
  };

  let focusRuleCount = 0;
  for (const rule of styleRules) {
    const isFocusRule = /:focus(-visible|-within)?\b/.test(rule.selectorText);
    if (isFocusRule) focusRuleCount += 1;
    const kills = suppressesOutline(rule.style);
    const covers = isFocusRule && providesIndicator(rule.style);
    if (!kills && !covers) continue;
    for (const part of rule.selectorText.split(',')) {
      if (isFocusRule && !/:focus/.test(part)) continue; // `.a:focus, .b`: only the focus half
      const targets = focusableMatching(part);
      if (kills) targets.forEach((el) => outlineSuppressed.add(el));
      if (covers) targets.forEach((el) => focusCovered.add(el));
    }
  }

  // Inline `style="outline:none"` never appears in a stylesheet.
  focusableEls.forEach((el) => {
    if (el.style && el.style.length && suppressesOutline(el.style)) outlineSuppressed.add(el);
  });

  const focusFailures = focusableEls
    .filter((el) => outlineSuppressed.has(el) && !focusCovered.has(el))
    .map((el) => ({
      el: label(el),
      text: snippet(el),
      issue: 'author CSS removes the focus outline and no :focus rule replaces it',
    }));

  record('focusVisible', 1, focusFailures, 'no focusable element has its focus ring removed without a replacement', {
    focusRulesFound: focusRuleCount,
    focusableCount: focusableEls.length,
    outlineSuppressedCount: outlineSuppressed.size,
    note: 'Static stylesheet analysis, so it is modality-independent. JS-applied focus rings and cross-origin sheets are invisible here, so confirm by tabbing.',
  });

  /* ------------------------------------------------------------------ *
   * 3. Accessible names on icon-only controls (Tier 1)
   * ------------------------------------------------------------------ */

  const iconOnly = [...root.querySelectorAll('a[href], button, [role="button"], [role="link"], summary')]
    .filter(visible)
    .filter((el) => !(el.textContent || '').trim())
    .filter((el) => !accessibleName(el))
    .map((el) => ({ el: label(el), html: el.outerHTML.slice(0, 80) }));

  record('iconOnlyNames', 1, iconOnly, 'icon-only controls all have accessible names');

  /* ------------------------------------------------------------------ *
   * 4. Form labels (Tier 1)
   * ------------------------------------------------------------------ */

  const formSelector =
    'input:not([type="hidden"]):not([type="submit"]):not([type="reset"]):not([type="button"]), select, textarea';
  const formFailures = [...root.querySelectorAll(formSelector)]
    .filter(visible)
    .filter((el) => !formControlName(el))
    .map((el) => ({
      el: label(el),
      type: el.type || el.tagName.toLowerCase(),
      placeholderOnly: el.placeholder ? true : undefined,
    }));

  record('formLabels', 1, formFailures, 'every form control has an associated label', {
    note: 'A placeholder is not a label and is not accepted here.',
  });

  /* ------------------------------------------------------------------ *
   * 5. Heading structure (Tier 1)
   * ------------------------------------------------------------------ */

  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter(visible);
  const headingProblems = [];
  const h1s = headings.filter((h) => h.tagName === 'H1');
  if (h1s.length === 0) headingProblems.push({ issue: 'no h1 on the page' });
  if (h1s.length > 1) headingProblems.push({ issue: h1s.length + ' h1 elements', text: h1s.map(snippet).slice(0, 5).join(' | ') });

  let previousLevel = 0;
  headings.forEach((h) => {
    const level = +h.tagName[1];
    if (previousLevel && level > previousLevel + 1) {
      headingProblems.push({
        issue: 'h' + previousLevel + ' jumps to h' + level,
        el: label(h),
        text: snippet(h),
      });
    }
    previousLevel = level;
  });

  record('headings', 1, headingProblems, 'one h1, no skipped levels', { headingCount: headings.length });

  /* ------------------------------------------------------------------ *
   * 6. Image alt (Tier 1)
   * ------------------------------------------------------------------ */

  const altFailures = [...root.querySelectorAll('img')]
    .filter((el) => !el.hasAttribute('alt'))
    .map((el) => ({ el: label(el), src: (el.currentSrc || el.src || '').split('/').pop().slice(0, 60) }));

  record('imageAlt', 1, altFailures, 'every img carries an alt attribute', {
    note: 'A missing alt attribute is the defect. alt="" on a decorative image is correct and is not counted.',
  });

  /* ------------------------------------------------------------------ *
   * 7. Non-native interactive elements (Tier 1)
   * ------------------------------------------------------------------ */

  const nonNative = [...root.querySelectorAll('[onclick], [role="button"], [role="link"], [role="tab"], [role="menuitem"]')]
    .filter(visible)
    .filter((el) => !el.matches(NATIVE_INTERACTIVE))
    .filter((el) => !el.hasAttribute('tabindex'))
    .map((el) => ({ el: label(el), exposedAs: el.getAttribute('role') || 'onclick attribute', text: snippet(el) }));

  record('nonNativeInteractive', 1, nonNative, 'interactive elements are native or correctly exposed', {
    note: 'Catches inline onclick attributes and explicit roles only. A div wired up with addEventListener is invisible here, so confirm by tabbing.',
  });

  /* ------------------------------------------------------------------ *
   * 8. Positive tabindex (Tier 1)
   * ------------------------------------------------------------------ */

  const positiveTabindex = [...root.querySelectorAll('[tabindex]')]
    .filter((el) => (parseInt(el.getAttribute('tabindex'), 10) || 0) > 0)
    .map((el) => ({ el: label(el), tabindex: el.getAttribute('tabindex') }));

  record('positiveTabindex', 1, positiveTabindex, 'no positive tabindex values');

  /* ------------------------------------------------------------------ *
   * 9. Focusable content inside aria-hidden (Tier 1)
   * ------------------------------------------------------------------ */

  const hiddenFocusable = [...root.querySelectorAll('[aria-hidden="true"]')]
    .filter((container) => !container.closest('[inert]'))
    .flatMap((container) => [...container.querySelectorAll(FOCUSABLE)])
    .filter((el) => !el.closest('[inert]'))
    .map((el) => ({ el: label(el), text: snippet(el), issue: 'tab-reachable inside aria-hidden="true"' }));

  record('focusableInAriaHidden', 1, hiddenFocusable, 'nothing focusable is hidden from assistive tech');

  /* ------------------------------------------------------------------ *
   * 10. Horizontal overflow (Tier 1, viewport-bound)
   * ------------------------------------------------------------------ */

  const docWidth = document.documentElement.clientWidth;
  const overflowing = [];
  if (document.documentElement.scrollWidth > docWidth + 1) {
    const offenders = visibleEls.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.right > docWidth + 1 || r.left < -1;
    });
    // Report outermost only; a wide parent drags every descendant into the list.
    const offenderSet = new Set(offenders);
    offenders
      .filter((el) => !offenderSet.has(el.parentElement))
      .forEach((el) => {
        const r = el.getBoundingClientRect();
        overflowing.push({ el: label(el), left: Math.round(r.left), right: Math.round(r.right), viewport: docWidth });
      });
  }

  record('horizontalOverflow', 1, overflowing, 'no overflow at this width', { viewport: docWidth });

  /* ------------------------------------------------------------------ *
   * 11. Touch targets (Tier 1 on touch viewports)
   *
   * WCAG 2.2 SC 2.5.8 exempts targets whose size is constrained by the
   * line-height of surrounding text, so inline links are not counted.
   * ------------------------------------------------------------------ */

  const belowWcag = [];
  const belowCraft = [];

  [...root.querySelectorAll('a[href], button, input:not([type="hidden"]), select, [role="button"], [onclick]')]
    .filter(visible)
    .filter((el) => !el.disabled)
    .filter((el) => getComputedStyle(el).display !== 'inline') // inline exception
    .forEach((el) => {
      const r = el.getBoundingClientRect();
      const min = Math.min(r.width, r.height);
      const entry = { el: label(el), text: snippet(el), size: Math.round(r.width) + '×' + Math.round(r.height) };
      if (min < opts.wcagTargetPx) belowWcag.push(entry);
      else if (min < opts.craftTargetPx) belowCraft.push(entry);
    });

  checks.touchTargets = Object.assign(
    {
      tier: 1,
      status: belowWcag.length ? 'fail' : belowCraft.length ? 'warn' : 'pass',
      note:
        'Failures are below the WCAG 2.2 minimum of ' +
        opts.wcagTargetPx +
        'px. belowCraftTarget lists those that clear it but miss the ' +
        opts.craftTargetPx +
        'px bar. Inline links are exempt and are not counted.',
      belowCraftTarget: finish(belowCraft),
      craftTargetPx: opts.craftTargetPx,
      wcagTargetPx: opts.wcagTargetPx,
    },
    finish(belowWcag)
  );

  /* ------------------------------------------------------------------ *
   * 12. Reduced motion (Tier 1)
   * ------------------------------------------------------------------ */

  const animatedCount = visibleEls.filter((el) => {
    const cs = getComputedStyle(el);
    return (cs.animationName && cs.animationName !== 'none') || parseFloat(cs.transitionDuration) > 0;
  }).length;

  const reducedMotionMissing =
    animatedCount > 0 && !sawReducedMotionQuery
      ? [
          {
            issue:
              'no @media (prefers-reduced-motion) block found, but ' +
              animatedCount +
              ' visible elements declare a transition or animation',
          },
        ]
      : [];

  record('reducedMotion', 1, reducedMotionMissing, 'a prefers-reduced-motion block exists', {
    animatedElements: animatedCount,
    note: 'Presence check only. That a block exists does not prove it covers the motion that matters.',
  });

  /* ------------------------------------------------------------------ *
   * 13. Layout shift (Tier 1)
   * ------------------------------------------------------------------ */

  let cls = null;
  let clsNote;
  try {
    let sum = 0;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) sum += entry.value;
    });
    observer.observe({ type: 'layout-shift', buffered: true });
    observer.takeRecords().forEach((entry) => {
      if (!entry.hadRecentInput) sum += entry.value;
    });
    observer.disconnect();
    cls = +sum.toFixed(4);
  } catch (err) {
    clsNote = 'layout-shift entries unavailable in this browser: ' + err.message;
  }

  checks.layoutShift = {
    tier: 1,
    status: cls === null ? 'unknown' : cls > 0.1 ? 'fail' : cls > 0.05 ? 'warn' : 'pass',
    cls,
    threshold: 0.1,
    note: clsNote || 'Buffered entries only, so this covers shifts since page load. Reload before trusting it.',
    count: cls !== null && cls > 0.1 ? 1 : 0,
    items: [],
  };

  /* ------------------------------------------------------------------ *
   * Scales: Tier 2 read-out. Reported, never gated.
   * ------------------------------------------------------------------ */

  const tally = (map) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, opts.maxItems)
      .map(([value, count]) => ({ value, count }));

  const fontFamilies = new Map();
  const fontSizes = new Map();
  const shadows = new Map();
  const durations = new Map();
  const easings = new Map();
  const radiiLengths = new Map();
  const radiiShapes = new Map();
  const spacing = new Map();
  let spacingTotal = 0;

  const SPACING_PROPS = [
    'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
    'rowGap', 'columnGap',
  ];
  const CORNERS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'];

  visibleEls.forEach((el) => {
    const cs = getComputedStyle(el);

    if (hasOwnText(el)) {
      fontFamilies.set(cs.fontFamily, (fontFamilies.get(cs.fontFamily) || 0) + 1);
      fontSizes.set(cs.fontSize, (fontSizes.get(cs.fontSize) || 0) + 1);
    }

    if (cs.boxShadow && cs.boxShadow !== 'none') shadows.set(cs.boxShadow, (shadows.get(cs.boxShadow) || 0) + 1);

    if (parseFloat(cs.transitionDuration) > 0) {
      cs.transitionDuration.split(',').forEach((d) => {
        const v = d.trim();
        if (parseFloat(v) > 0) durations.set(v, (durations.get(v) || 0) + 1);
      });
      cs.transitionTimingFunction.split(/,(?![^(]*\))/).forEach((e) => {
        const v = e.trim();
        if (v) easings.set(v, (easings.get(v) || 0) + 1);
      });
    }

    // Corner longhands, not the shorthand string: "8px 8px 0px 0px" serializes as
    // one value but is two scale steps, which inflates any distinct-value count.
    CORNERS.forEach((prop) => {
      const v = cs[prop];
      if (!v || v === '0px') return;
      // A pill or circle is a shape, not a step on the radius scale, so neither
      // counts against it. Tailwind v4's rounded-full computes to
      // calc(infinity * 1px), which Chrome clamps to 16777216px.
      if (v.includes('%')) radiiShapes.set(v + ' (circular)', (radiiShapes.get(v + ' (circular)') || 0) + 1);
      else if (parseFloat(v) >= 500) radiiShapes.set('pill', (radiiShapes.get('pill') || 0) + 1);
      else radiiLengths.set(v, (radiiLengths.get(v) || 0) + 1);
    });

    SPACING_PROPS.forEach((prop) => {
      const v = parseFloat(cs[prop]);
      if (!Number.isFinite(v) || v <= 0 || v > 400) return;
      spacingTotal += 1;
      if (Math.abs(v % opts.spacingBase) > 0.01) spacing.set(v, (spacing.get(v) || 0) + 1);
    });
  });

  const offScaleCount = [...spacing.values()].reduce((a, b) => a + b, 0);

  checks.spacingScale = {
    tier: 2,
    status: spacingTotal === 0 ? 'unknown' : offScaleCount / spacingTotal > 0.1 ? 'warn' : 'pass',
    base: opts.spacingBase + 'px',
    offScaleDeclarations: offScaleCount,
    totalDeclarations: spacingTotal,
    share: spacingTotal ? +((offScaleCount / spacingTotal) * 100).toFixed(1) + '%' : null,
    values: tally(spacing).map((v) => ({ value: v.value + 'px', count: v.count })),
    note: 'Computed values include em- and percentage-derived spacing, which is often legitimate. Read the share, not the list length.',
    count: 0,
    items: [],
  };

  checks.radiusScale = {
    tier: 2,
    status: radiiLengths.size > opts.maxRadii ? 'warn' : 'pass',
    distinctLengthValues: radiiLengths.size,
    max: opts.maxRadii,
    values: tally(radiiLengths),
    shapes: tally(radiiShapes),
    note: 'Counted per corner. Pills and circles are shapes rather than steps on the scale, so they are listed under shapes and do not count against it.',
    count: 0,
    items: [],
  };

  const scales = {
    fontFamilies: tally(fontFamilies),
    fontSizes: tally(fontSizes),
    shadows: tally(shadows),
    transitionDurations: tally(durations),
    transitionEasings: tally(easings),
  };

  /* ------------------------------------------------------------------ *
   * Verdict
   * ------------------------------------------------------------------ */

  const mark = { pass: '[PASS]', fail: '[FAIL]', warn: '[WARN]', unknown: '[?]' };
  const tier1Failures = Object.entries(checks).filter(([, c]) => c.tier === 1 && c.status === 'fail');

  const summary = Object.entries(checks).map(([key, c]) => {
    const detail =
      key === 'layoutShift'
        ? 'CLS ' + (c.cls === null ? 'unavailable' : c.cls)
        : key === 'spacingScale'
        ? c.share + ' off the ' + c.base + ' scale'
        : key === 'radiusScale'
        ? c.distinctLengthValues + ' distinct corner values'
        : c.count + (c.count === 1 ? ' issue' : ' issues');
    return mark[c.status] + ' ' + key + ' (tier ' + c.tier + '): ' + detail;
  });

  const mq = (q) => (window.matchMedia ? window.matchMedia(q).matches : null);

  caveats.push('Keyboard flow, empty and error states, copy, and every Tier 2 judgment call are not covered here. See references/full-checklist.md.');
  caveats.push('Overflow, touch targets and layout shift are viewport-bound. Re-run at 375px before trusting them.');

  const report = {
    meta: {
      url: location.href,
      root: opts.root || 'body',
      viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio },
      prefersReducedMotion: mq('(prefers-reduced-motion: reduce)'),
      colorScheme: mq('(prefers-color-scheme: dark)') ? 'dark' : 'light',
      elementsScanned: visibleEls.length,
      ranAt: new Date().toISOString(),
    },
    verdict: tier1Failures.length
      ? 'BLOCKED: ' + tier1Failures.length + ' Tier 1 check(s) failing: ' + tier1Failures.map(([k]) => k).join(', ')
      : 'Tier 1 clear',
    tier1Failures: tier1Failures.length,
    summary,
    checks,
    scales,
    caveats,
  };

  /* ------------------------------------------------------------------ *
   * Console print: only where a human is reading the console. Automation callers
   * see the return value, which carries the verdict on its own.
   * ------------------------------------------------------------------ */

  if (!opts.silent && typeof console !== 'undefined' && console.groupCollapsed) {
    console.group('%canti-slop audit: ' + location.pathname + ' @ ' + window.innerWidth + 'px', 'font-weight:bold');
    console.log(report.verdict);
    Object.entries(checks).forEach(([key, c]) => {
      console.groupCollapsed(mark[c.status] + ' ' + key + ' (tier ' + c.tier + ')');
      if (c.items && c.items.length) console.table(c.items);
      else console.log(c.note || 'pass');
      if (c.truncated) console.log('+' + c.truncated + ' more not shown');
      console.groupEnd();
    });
    console.groupCollapsed('Scales in use');
    Object.entries(scales).forEach(([name, rows]) => {
      console.log(name);
      console.table(rows);
    });
    console.groupEnd();
    caveats.forEach((c) => console.log('%c' + c, 'color:#888'));
    console.groupEnd();
  }

  return report;
};
