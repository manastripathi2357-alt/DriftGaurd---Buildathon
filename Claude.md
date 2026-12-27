# DriftGuard — Cloud Cost & IAM Drift Auditor

## Project Context & Hard Constraints
- Standalone buildathon submission for **Ghanex End-of-Year Buildathon 2026** (Track: Software Development & Business Automation).
- **Strict isolation:** Do NOT access, modify, reference, or call any external AWS endpoints or any files outside this directory. Everything must run locally and deploy as a zero-backend static web app.
- **No Git actions:** Do NOT run `git init`, `git add`, `git commit`, `git push`, or create branches/PRs. The user handles all Git operations manually. Never add `Co-Authored-By`, Claude, or AI attribution trailers to any file, comment, or message.

## Tech Stack
- React 18 + TypeScript + Vite
- Tailwind CSS + `lucide-react` icons + `recharts` for visualizations
- Pure client-side TypeScript rule engine + deterministic synthetic AWS snapshots (zero API keys, zero login, zero backend required)

## Core Features to Build
1. **Zero-Auth Instant Load + Environment Switcher**
   - Load directly into a populated dashboard with a switcher for 3 realistic synthetic AWS environments:
     1. `FinTech Prod (ap-south-1)` — high compliance risk, IAM over-permissioning, expensive Multi-AZ RDS drift.
     2. `Early-Stage SaaS (us-east-1)` — idle EC2/NAT gateways, unattached EBS volumes, public S3 bucket exposure.
     3. `Over-Provisioned Staging (ap-southeast-2)` — oversized GPU/compute instances running 24/7, stale snapshots, wildcard `*` IAM policies.

2. **Above-the-Fold Executive KPI Strip**
   - Monthly Wasted Spend ($)
   - Potential Annual Savings ($)
   - Critical IAM Drifts (count)
   - Posture Health Score (0–100, dynamically updated when user marks issues as "Simulated Fix Applied")

3. **Interactive Findings Table & Severity Filters**
   - Tabs/filters: `All`, `Critical`, `High`, `Medium`, `IAM Drift`, `Cost Waste`.
   - Search bar by resource ID, service (EC2, RDS, S3, IAM, EBS, NAT), or finding title.
   - Clean, scannable rows with concrete monthly dollar impact, resource ARN/ID, and status badge (`Open` / `Simulated Fix Applied`).

4. **Slide-Over Remediation Diff Drawer (Primary Differentiator)**
   - Clicking any finding opens a right-side drawer containing:
     - Root cause & deterministic cost math breakdown (e.g., `m5.2xlarge` $280/mo → `m5.large` $70/mo = `$210/mo saved`).
     - Side-by-side (or tabbed) **Vulnerable vs. Least-Privilege / Right-Sized Patch** viewer for JSON IAM policies or Terraform snippets.
     - One-click **Copy Patch** button.
     - **Simulate Fix** toggle that immediately recalculates the dashboard KPIs, health score, and charts.

5. **Visual Analytics**
   - Recharts bar chart: Monthly Spend Waste by AWS Service.
   - Recharts horizontal/donut breakdown: Risk Severity Distribution.

6. **Executive Audit Report Export**
   - One-click **Export Markdown Report** (downloads `.md` file summarizing environment, KPIs, prioritized findings, and remediation steps).
   - One-click **Print / Save PDF** view styled cleanly via `@media print`.

## UI/UX & Design Standards
- High-contrast **light-mode enterprise SaaS console** (crisp white cards, `#F8FAFC` app canvas, `#0F172A` slate typography, subtle `#E2E8F0` borders).
- Semantic severity colors only: crimson (`#DC2626`) for Critical, amber (`#D97706`) for High, blue (`#2563EB`) for Medium, emerald (`#059669`) for fixed/healthy states.
- Clear spacing, crisp typography (`Inter` + monospace for ARNs/JSON/Terraform), visible hover states, zero walls of text, and full desktop + laptop responsiveness.

## Quality & Documentation Requirements
- Include a clean `README.md` covering:
  - Problem statement & target audience
  - Key features & architecture overview
  - Local setup commands (`npm install`, `npm run dev`, `npm run build`)
  - Explicit disclosure that synthetic AWS snapshots are used, no credentials are required, open-source libraries are acknowledged, and AI coding assistance (Claude Code) was used during development, adapting deterministic cloud-audit concepts from an earlier prototype with a newly built frontend and remediation engine.
- Run `npm run build` at the end and fix any TypeScript or bundling errors before finishing.
