# Anti-Slop Checklist

Audit a web UI for generic, templated tells in a real browser before calling it done.

![validate](https://github.com/Smaraputra/anti-slop-checklist/actions/workflows/validate.yml/badge.svg)

## Why

Generated interfaces converge on the same defaults: the centered hero with two buttons, the three-card grid, Inter unchanged, one radius on everything. Each choice is defensible and the sum is unmistakably templated. This skill audits the rendered screen, not the code, and makes "it looks generic" a measurable verdict instead of a feeling.

## What it does

- Runs a four-phase audit: a 30-second fingerprint pass of 13 tells, a zero-tolerance Tier 1 defect gate, a per-item Tier 2 craft review, and a written Tier 3 signature check.
- Ships a browser audit script covering the mechanically checkable half: contrast, focus-ring suppression, heading order, alt text, form labels, touch targets, overflow, reduced-motion support, layout shift, plus a read-out of the type, radius, shadow and spacing scales the page actually uses.
- Includes a fixture page that is deliberately wrong in one way per check, so the script itself can be regression-tested.
- Treats Tier 2 as judgment, not binary: every failure is fixed or written down as a deliberate choice, because an unrecorded failure is a defect and a recorded one is a decision.
- Stays aesthetic-agnostic. A loud maximalist screen can pass and a quiet one can fail; what it catches is the unowned default, not ornament itself.

## When it kicks in

- "This landing page feels generic, tell me why."
- "Review the dashboard before we ship it."
- "Polish this component, something is off."
- "It looks like every other AI-built site. Fix it."

## Install

With the skills CLI (sends anonymous telemetry unless `DISABLE_TELEMETRY=1` is set):

```bash
npx skills add Smaraputra/anti-slop-checklist        # this project
npx skills add Smaraputra/anti-slop-checklist -g     # all projects
```

With Claude Code, as a plugin:

```text
/plugin marketplace add Smaraputra/agent-skills
/plugin install anti-slop-checklist@smaraputra-skills
```

Manually, copy `skills/anti-slop-checklist/` into `~/.claude/skills/`, `~/.agents/skills/`, or a project's `.agents/skills/` directory.

## Requirements

An agent that reads Agent Skills, plus a real browser (or a browser automation tool) for `scripts/audit.js`.

## What's inside

```text
skills/anti-slop-checklist/
  SKILL.md                        the four-phase audit and output format
  references/full-checklist.md    the full Tier 1 and Tier 2 item lists
  scripts/audit.js                browser-side audit for the scriptable checks
  scripts/fixture.html            regression fixture, wrong in one way per check
```

## Works well with

- The third-party [antislop](https://github.com/miqdadbadjuber/anti-slop) plugin, if installed: this checklist is its measurement layer and its verdict feeds the Delivery Gate.
- [ui-rework](https://github.com/Smaraputra/ui-rework) and [react-site-stack](https://github.com/Smaraputra/react-site-stack): both hand their final gate to this audit.

## License

MIT
