# DriftGuard

**Cloud cost and IAM drift auditor that runs entirely in your browser.**

DriftGuard scans an AWS environment snapshot, finds wasted spend and risky access, shows the math behind each finding, and gives you the exact patch to fix it.

**[Live demo](https://drift-gaurd-buildathon.vercel.app)**

Built for the Ghanex End-of-Year Buildathon 2026, in the Software Development & Business Automation track.

## The problem

Cloud accounts drift. Someone turns on Multi-AZ in the console, a test server is never switched off, or a `"*"` policy written for a deadline stays for years. The cost shows up on the bill and the risk shows up in an audit, usually months later.

Most tools stop at a list of warnings. The engineer still has to work out what each one costs and write the fix.

**Who it is for**

- Startup founders and CTOs who own the AWS bill without a FinOps team
- DevOps and platform engineers who need a reviewable fix, not only an alert
- Security and compliance leads who need evidence for an audit

## Features

- **Instant demo.** Opens on a populated dashboard, with no login, API key or setup.
- **Three environments.** FinTech Prod (`ap-south-1`), Early-Stage SaaS (`us-east-1`) and Over-Provisioned Staging (`ap-southeast-2`).
- **Executive KPIs.** Monthly waste, annual savings, critical IAM drifts and a 0–100 posture score.
- **Drift topology.** A service map colored by the worst open finding. Click a service to filter the queue.
- **Findings queue.** Filter by critical, cost or IAM, and search by resource ID, service or title.
- **Remediation workbench.** Root cause, cost math and a side-by-side diff, as Terraform or as configuration JSON. Copy the patch, or download a shell script.
- **Simulated fixes.** Toggle a fix and the KPIs, topology, chart and queue update at once. Your browser remembers them after a refresh.
- **Reports.** Download a Markdown report, or print a clean PDF.

## Architecture

There is no backend. The build is a folder of static files.

```
Synthetic snapshot  →  Rule engine  →  Findings  →  Metrics  →  Dashboard, reports
   src/data            src/engine      + patches    + fixes      src/components
```

| Path | Purpose |
| --- | --- |
| `src/data/` | Three synthetic AWS snapshots: raw resources, not pre-written findings |
| `src/engine/rules.ts` | Audit rules, thresholds and patch generation |
| `src/engine/pricing.ts` | Bundled rate card and right-sizing logic |
| `src/engine/audit.ts` | Runs the rules, orders findings, computes KPIs |
| `src/engine/hcl.ts` | Turns policy JSON into Terraform |
| `src/lib/` | Line diff, report and script export, animation helpers |
| `src/components/` | React interface |

**How the engine decides**

- The same snapshot always gives the same findings. There is no randomness and no AI model at runtime.
- Right-sizing picks the smallest size in the same family that keeps projected peak CPU at or under 70%.
- Each resource gets at most one cost finding, so savings are never counted twice.
- Least-privilege policies are generated from the calls recorded in each resource's 90-day access history.
- The posture score starts at 100 and loses 8 points per open critical finding, 4 per high and 1.5 per medium.

## Run it locally

Requires Node.js 20.19 or later.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run the rule engine and patch tests |

To deploy, upload `dist/` to any static host. Asset paths are relative, so it also works from a sub-path.

## Disclosures

- **Synthetic data.** Every account, resource, ARN and usage figure is made up. DriftGuard does not connect to AWS and never asks for credentials.
- **Approximate prices.** Costs use a fixed table of approximate on-demand rates. They are not live quotes and leave out discounts, taxes and one-off migration fees.
- **Simulated fixes.** Simulate Fix changes the dashboard only. Review and test any patch before using it on real infrastructure.
- **Remediation scripts.** Downloaded scripts call the AWS CLI. They stop unless you are signed in to the audited account, which is made up, and they ask before changing anything.
- **Trend figure.** The 30-day change in waste compares against a made-up earlier value.
- **AI assistance.** Claude Code, an AI coding assistant, was used during development.
- **Earlier work.** The deterministic cloud-audit concepts are adapted from an earlier prototype. The frontend and remediation engine were newly built for this project.

## Open-source credits

[React](https://react.dev), [TypeScript](https://www.typescriptlang.org), [Vite](https://vite.dev), [Vitest](https://vitest.dev), [Tailwind CSS](https://tailwindcss.com), [Recharts](https://recharts.org), [Lucide](https://lucide.dev) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/), with the font packaged by [Fontsource](https://fontsource.org).
