# OpsPatch — Serverless Log & Config Triage Agent

OpsPatch is a serverless AI-powered DevOps Log & Config Triage Agent built on AWS for the **WeMakeDevs × AWS Builder Center Winter Hacks** hackathon.

Paste a broken `Dockerfile`, Kubernetes YAML manifest, or application crash log—upload a file—or click one of three built-in broken demo presets to get a structured root-cause breakdown, side-by-side patch diff, and copyable CLI verification command in seconds.

---

## Architecture

```mermaid
flowchart LR
    User["Engineer / Browser"] --> Amplify["AWS Amplify Hosting (React + Vite + Tailwind)"]
    Amplify -->|"POST /analyze & GET /incidents"| APIGW["Amazon API Gateway (HTTP API v2)"]
    APIGW -->|"POST /analyze"| TriageFn["AWS Lambda (opspatch-triage-handler, Node.js 22)"]
    APIGW -->|"GET /incidents"| HistoryFn["AWS Lambda (opspatch-history-handler, Node.js 22)"]
    TriageFn -->|"Archive raw input (uploads/id.txt)"| S3["Amazon S3 (Private, SSE-S3)"]
    TriageFn -->|"Converse API (Nova Lite -> Claude Haiku 4.5 fallback)"| Bedrock["Amazon Bedrock"]
    TriageFn -->|"Save structured report"| DDB["Amazon DynamoDB (TriageIncidents)"]
    HistoryFn -->|"Scan & sort newest-first"| DDB
    TriageFn --> CW["Amazon CloudWatch Logs"]
    HistoryFn --> CW
```

### Live Demo URL
- Pending deployment (`VITE_API_URL` and AWS Amplify Hosting URL will be added after Phase 5 deployment).

---

## Monorepo Structure

```text
opspatch-aws/
├── amplify.yml                              # AWS Amplify Hosting build spec (appRoot: frontend)
├── backend/
│   ├── package.json                         # ES module config for Lambda bundles
│   ├── template.yaml                        # AWS SAM IaC template
│   ├── deploy.sh                            # Standalone AWS CLI deployment script
│   ├── iam/
│   │   ├── lambda-trust-policy.json         # sts:AssumeRole trust policy
│   │   └── lambda-execution-policy.json     # Least-privilege S3, DDB, Bedrock, CloudWatch policy
│   ├── shared/
│   │   ├── cors.mjs                         # Standardized CORS headers and preflight helper
│   │   └── bedrock.mjs                      # Converse API client, fallback, and safe JSON parser
│   ├── triage-handler/index.mjs             # POST /analyze Lambda handler
│   └── history-handler/index.mjs            # GET /incidents Lambda handler
└── frontend/                                # React 19 + Vite + Tailwind CSS v4 app
```

---

## Local Development

### Frontend
```bash
cd frontend
cp .env.example .env
# Set VITE_API_URL to your deployed HTTP API Gateway invoke URL (no trailing slash)
npm install
npm run dev
```

To build for production:
```bash
npm run build
```

### Backend Deployment (when ready)
Deploy with AWS SAM:
```bash
cd backend
sam build && sam deploy --guided
```

Or deploy with the standalone AWS CLI script:
```bash
cd backend
chmod +x deploy.sh
./deploy.sh ap-south-1
```

Copy the outputted `VITE_API_URL` into `frontend/.env` and AWS Amplify Hosting environment variables.

---

## API Contract

### `POST /analyze`
- **Body:** `{ "filename": "deployment.yaml", "inputType": "kubernetes-yaml", "content": "..." }`
- **Response (`200 OK`):** Returns `incidentId`, `timestamp`, `filename`, `inputType`, `severity`, `summary`, `bugs[]`, `original_config`, `patched_config`, `cli_verification_command`, `s3Key`, and `modelUsed`.

### `GET /incidents?limit=25`
- **Response (`200 OK`):** Returns `{ count, incidents }` sorted newest-first by `timestamp`.

---

## AI Tools & Open-Source Libraries Used

### AWS AI Services
- **Amazon Bedrock (Converse API)**
  - Primary model: Amazon Nova Lite (`apac.amazon.nova-lite-v1:0` / `us.amazon.nova-lite-v1:0`)
  - Automatic fallback: Anthropic Claude Haiku 4.5 (`global.anthropic.claude-haiku-4-5-20251001-v1:0` / `us.anthropic.claude-haiku-4-5-20251001-v1:0`)

### Development AI Assistants
- Built with assistance from Google Antigravity for scaffolding, code generation, and build verification.

### Open-Source Libraries
- **Frontend:** `react`, `react-dom`, `lucide-react`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`
- **Backend (AWS Lambda `nodejs22.x` built-in SDK v3):** `@aws-sdk/client-bedrock-runtime`, `@aws-sdk/client-s3`, `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`
- **Side-by-side Diff Engine:** Custom zero-dependency LCS diff implemented in `frontend/src/utils/lineDiff.js`
