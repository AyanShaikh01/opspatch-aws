# GEMINI.md — OpsPatch Project Rules & Architecture Context

## 1. Project Overview

**OpsPatch** is a serverless AI-powered DevOps Log & Config Triage Agent built on AWS for the **WeMakeDevs × AWS Builder Center Winter Hacks** hackathon.

### Core Problem & User Flow
When a Docker build fails, a Kubernetes deployment breaks, or a backend service enters `CrashLoopBackOff`, engineers lose time hunting through raw manifests and stack traces. OpsPatch eliminates manual triage:
1. A user pastes a broken `Dockerfile`, Kubernetes YAML manifest, or application crash log—uploads a file—or clicks one of **3 built-in broken demo presets**.
2. The React frontend calls `POST /analyze` on Amazon API Gateway.
3. AWS Lambda archives the untouched raw input to Amazon S3 (`uploads/<incidentId>.txt`), invokes **Amazon Bedrock (Converse API)** using **Amazon Nova Lite** (with automatic fallback to **Claude Haiku 4.5**), and stores the structured JSON triage report in Amazon DynamoDB (`TriageIncidents`).
4. The UI renders a severity badge, root-cause bug breakdown with line numbers and exact fixes, a side-by-side original-vs-patched diff viewer with one-click copy, and a copyable CLI verification command.
5. Past triage reports persist in DynamoDB and load into a **Past Incidents** drawer via `GET /incidents` so users can inspect previous runs instantly without re-invoking Bedrock.

### Hackathon Demo Goal (Under 3 Minutes)
Every feature must serve a crisp, zero-friction live demo where judges immediately see:
- One-click execution using built-in broken DevOps samples (no typing required).
- Clear visual proof of real AWS services working end-to-end: **AWS Amplify → API Gateway → Lambda → S3 → Amazon Bedrock → DynamoDB → CloudWatch Logs**.
- A clean, intuitive dark DevOps UI usable by someone outside the team without instructions.

---

## 2. Locked Tech Stack & Engineering Conventions

Do **not** substitute frameworks, add unnecessary backend dependencies, or introduce EC2/containers. Follow this exact stack:

### Frontend (`frontend/`)
- **Framework:** React 19 + Vite (JavaScript `.jsx`)
- **Styling:** Tailwind CSS v4 via `@tailwindcss/vite` plugin (`@import "tailwindcss";` in `src/index.css`)
- **Icons:** `lucide-react`
- **Hosting:** AWS Amplify Hosting (monorepo root configured to `frontend`)
- **HTTP Client:** Native browser `fetch` API (do not install `axios`)
- **Diff Rendering:** Pure JavaScript line-diff utility (`src/utils/lineDiff.js`)—no heavy Monaco Editor or CodeMirror bundles that bloat build times.

### Backend (`backend/`)
- **API Layer:** Amazon API Gateway **HTTP API** (v2 payload format) with CORS enabled, exposing exactly two routes:
  - `POST /analyze`
  - `GET /incidents`
- **Compute:** Two lightweight AWS Lambda functions on **`nodejs22.x`** runtime using **ES Modules (`.mjs`)**:
  - `backend/triage-handler/index.mjs`
  - `backend/history-handler/index.mjs`
- **AWS SDK:** AWS SDK for JavaScript v3 **modular imports only** (pre-installed in Lambda `nodejs22.x`; never use `aws-sdk` v2):
  - `@aws-sdk/client-bedrock-runtime` (`BedrockRuntimeClient`, `ConverseCommand`)
  - `@aws-sdk/client-s3` (`S3Client`, `PutObjectCommand`)
  - `@aws-sdk/client-dynamodb` (`DynamoDBClient`)
  - `@aws-sdk/lib-dynamodb` (`DynamoDBDocumentClient`, `PutCommand`, `ScanCommand`)
- **Node Built-ins:** Always use `node:` prefix (e.g., `import { randomUUID } from "node:crypto";`).
- **AI Engine:** Amazon Bedrock **Converse API** (`ConverseCommand`):
  - **Primary Model:** Amazon Nova Lite via cross-region inference profile:
    - `apac.amazon.nova-lite-v1:0` (when deployed in `ap-south-1` Mumbai)
    - `us.amazon.nova-lite-v1:0` (when deployed in `us-east-1` N. Virginia)
  - **Automatic Fallback Model:** Anthropic Claude Haiku 4.5 via inference profile:
    - `global.anthropic.claude-haiku-4-5-20251001-v1:0` (or `us.anthropic.claude-haiku-4-5-20251001-v1:0` in `us-east-1`)
    - **Never** pass the bare model ID `anthropic.claude-haiku-4-5-20251001-v1:0`; Bedrock requires an inference profile ID for Haiku 4.5.
- **Storage & Database:**
  - **Amazon S3:** Private bucket (Block All Public Access ON, SSE-S3 AES-256 encryption). Stores raw inputs at `uploads/<incidentId>.txt`.
  - **Amazon DynamoDB:** Table `TriageIncidents`, `PAY_PER_REQUEST` (on-demand), Partition Key `incidentId` (`S`).
- **IaC & Deployment:** AWS SAM template (`backend/template.yaml`) + standalone AWS CLI deployment script (`backend/deploy.sh`) + explicit least-privilege IAM JSON files (`backend/iam/`).

### Tailwind Dark DevOps Styling Standards
Maintain a cohesive terminal/observability aesthetic across all components:
- **Page Canvas:** `bg-slate-950 text-slate-100 antialiased`
- **Primary Cards / Panels:** `bg-slate-900/90 border border-slate-800 rounded-xl`
- **Code / Terminal Surfaces:** `bg-[#0B1120] border border-slate-800 font-mono text-sm leading-6`
- **Primary Action Accent:** Cyan/Indigo (`bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold`)
- **Severity Semantic Tokens:**
  - `critical`: `bg-rose-500/15 text-rose-400 border-rose-500/30`
  - `warning`: `bg-amber-500/15 text-amber-300 border-amber-500/30`
  - `info`: `bg-sky-500/15 text-sky-300 border-sky-500/30`
- **Diff Highlighting Tokens:**
  - Removed / broken line (left pane): `bg-rose-500/15 text-rose-200 border-l-2 border-rose-500`
  - Added / fixed line (right pane): `bg-emerald-500/15 text-emerald-200 border-l-2 border-emerald-500`
  - Unchanged line: `text-slate-300 border-l-2 border-transparent`
- **Typography:** System sans (`Inter`, `ui-sans-serif`) for UI chrome; monospace (`JetBrains Mono`, `ui-monospace`) for editors, diffs, S3 keys, incident IDs, and CLI verification commands.

### Environment Variables Contract

| Variable | Scope | Required | Example / Default | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `VITE_API_URL` | Frontend (`.env` & Amplify) | Yes | `https://abc123xyz.execute-api.ap-south-1.amazonaws.com` | Base HTTP API Gateway Invoke URL (no trailing slash) |
| `S3_BUCKET_NAME` | `triage-handler` Lambda | Yes | `opspatch-uploads-123456789012-ap-south-1` | Target S3 bucket for `uploads/<incidentId>.txt` |
| `DYNAMODB_TABLE_NAME` | Both Lambdas | Yes | `TriageIncidents` | DynamoDB table storing incident reports |
| `BEDROCK_MODEL_ID` | `triage-handler` Lambda | Yes | `apac.amazon.nova-lite-v1:0` | Primary Amazon Bedrock Converse API model/inference profile ID |
| `BEDROCK_FALLBACK_MODEL_ID` | `triage-handler` Lambda | No | `global.anthropic.claude-haiku-4-5-20251001-v1:0` | Automatic fallback inference profile ID if primary fails |
| `AWS_REGION` | Both Lambdas | Auto-set | `ap-south-1` | Injected automatically by AWS Lambda runtime |

---

## 3. Complete Monorepo Directory Structure

Create and maintain this exact folder layout:

```text
opspatch-aws/
├── GEMINI.md                                # Project rules, locked stack, and constraints (this file)
├── IMPLEMENTATION_PLAN.md                   # Complete architecture, IAM, code specs, and phased checklist
├── README.md                                # Public hackathon docs, architecture diagram, AI tools disclosure
├── .gitignore                               # Ignores node_modules, dist, .env, .aws-sam, *.zip
├── amplify.yml                              # AWS Amplify Hosting build specification for frontend/ monorepo
├── frontend/
│   ├── index.html                           # Page title "OpsPatch — Serverless Log & Config Triage Agent"
│   ├── package.json                         # react, react-dom, lucide-react, vite, tailwindcss, @tailwindcss/vite
│   ├── vite.config.js                       # Registers @vitejs/plugin-react and @tailwindcss/vite
│   ├── .env.example                         # Template containing VITE_API_URL=
│   └── src/
│       ├── main.jsx                         # React root mount
│       ├── index.css                        # @import "tailwindcss"; plus custom thin dark scrollbar styles
│       ├── App.jsx                          # Top-level state, layout, API orchestration, drawer control
│       ├── api/
│       │   └── opspatchApi.js               # analyzeConfig() and fetchIncidents() using VITE_API_URL
│       ├── data/
│       │   └── brokenSamples.js             # 3 complete one-click broken demo presets
│       ├── utils/
│       │   └── lineDiff.js                  # Pure JS LCS side-by-side line diff engine
│       └── components/
│           ├── Header.jsx                   # Top bar: OpsPatch logo, AWS service pills, Past Incidents button
│           ├── SampleButtons.jsx            # 3 preset cards/buttons (Dockerfile, K8s YAML, Node Crash Log)
│           ├── ConfigInputPanel.jsx         # Filename input, file upload dropzone, monospace editor, Analyze CTA
│           ├── TriageReportHeader.jsx       # Severity badge, summary, incidentId, s3Key, modelUsed metadata
│           ├── BugBreakdownList.jsx         # Ranked list of bugs with line numbers, issue, and fix
│           ├── SideBySideDiffViewer.jsx     # Split original_config vs patched_config view + Copy Patched button
│           ├── VerificationCommandBox.jsx   # Terminal box for cli_verification_command + Copy Command button
│           └── PastIncidentsDrawer.jsx      # Slide-over history panel populated by GET /incidents
└── backend/
    ├── package.json                         # { "name": "opspatch-backend", "type": "module" }
    ├── template.yaml                        # Complete AWS SAM IaC template (S3, DDB, Lambdas, HTTP API, IAM)
    ├── deploy.sh                            # Executable AWS CLI zip + deploy helper script
    ├── iam/
    │   ├── lambda-trust-policy.json         # sts:AssumeRole trust policy for lambda.amazonaws.com
    │   └── lambda-execution-policy.json     # Least-privilege S3, DynamoDB, Bedrock, and CloudWatch Logs policy
    ├── shared/
    │   ├── cors.mjs                         # Standardized CORS headers and jsonResponse() helper
    │   └── bedrock.mjs                      # System prompt, ConverseCommand call, fallback, safe JSON parser
    ├── triage-handler/
    │   └── index.mjs                        # POST /analyze Lambda handler
    └── history-handler/
        └── index.mjs                        # GET /incidents Lambda handler
```

---

## 4. Strict Engineering Constraints

Every generated file and modification **must** obey these rules without exception:

1. **Zero Hardcoded Secrets or Endpoints:**
   - Never hardcode AWS access keys, secret keys, account IDs, bucket names, or API Gateway URLs in source files.
   - Frontend must read `import.meta.env.VITE_API_URL` (trimming any trailing `/`) and show a clear configuration banner if missing.
   - Backend Lambdas must read `process.env.S3_BUCKET_NAME`, `process.env.DYNAMODB_TABLE_NAME`, `process.env.BEDROCK_MODEL_ID`, and `process.env.BEDROCK_FALLBACK_MODEL_ID`, using the Lambda IAM execution role for all AWS authentication.
2. **ES Modules & Warm Client Reuse in Lambda:**
   - All Lambda source files use `.mjs` extension and `export const handler = async (event) => { ... };`.
   - Instantiate `S3Client`, `BedrockRuntimeClient`, and `DynamoDBDocumentClient` at **module top level** (outside `handler`) to reuse TCP/TLS connections across warm invocations.
3. **Bulletproof Bedrock JSON Parsing:**
   - Never assume raw model output is pure JSON. Always strip optional markdown fences (` ```json ` / ` ``` `), locate the outermost JSON object `{ ... }`, parse inside `try/catch`, normalize every required field (`severity`, `summary`, `bugs`, `patched_config`, `cli_verification_command`), and fall back to a valid structured warning object if parsing still fails.
   - Enforce a 50,000-character input limit and non-empty check before calling S3 or Bedrock.
4. **Strict CORS Enforcement:**
   - Configure CORS at the API Gateway HTTP API level (`AllowOrigins: ["*"]`, `AllowMethods: ["GET", "POST", "OPTIONS"]`, `AllowHeaders: ["content-type"]`).
   - Also return `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: Content-Type`, and `Access-Control-Allow-Methods: GET,POST,OPTIONS` from every Lambda response (including `400` and `500` errors) and explicitly return `200` on `OPTIONS` preflight requests.
5. **No Placeholders or Dead Buttons:**
   - Every UI control (3 sample buttons, file upload, Analyze button, Copy Patched Config, Copy CLI Command, Past Incidents drawer open/refresh/select, Clear Editor) must be fully wired and functional.
6. **Responsive, Judge-Ready Layout:**
   - Must look sharp on a 1280×720 or 1920×1080 laptop screen (for screen-recorded YouTube demo) AND stack gracefully on smaller viewports without horizontal page overflow.
   - Display explicit loading states ("Archiving to S3 → Analyzing with Bedrock → Saving to DynamoDB...") and friendly error banners with retry capability.
7. **Hackathon Rules Compliance:**
   - Keep the GitHub repository **public** with clean commits during the Dec 17–20, 2026 event window.
   - Include an explicit **AI Tools & Open-Source Libraries Used** section in `README.md`.
