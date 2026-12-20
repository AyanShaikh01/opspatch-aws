# OpsPatch — Serverless Log & Config Triage Agent

OpsPatch is a serverless AI-powered DevOps Log & Config Triage Agent built on AWS for the **WeMakeDevs × AWS Builder Center Winter Hacks** hackathon.

Paste a broken Dockerfile, Kubernetes YAML manifest, or application crash log—upload a file—or click one of three built-in broken presets to get a structured root-cause breakdown, side-by-side patch diff, and copyable CLI verification command in seconds.

## Links

- **Live App (AWS Amplify):** `https://opspatch-aws.amplify.app/`
- **Demo Video (YouTube):** `https://youtube.com/watch?v=g2Kz-y3KNFs&feature=shared`

## AWS Architecture & Services Used

```mermaid
flowchart LR
    User["Engineer / Browser"] --> Amplify["AWS Amplify Hosting (React + Vite + Tailwind)"]
    Amplify -->|"POST /analyze & GET /incidents"| APIGW["Amazon API Gateway (HTTP API v2)"]
    APIGW -->|"POST /analyze"| TriageFn["AWS Lambda (opspatch-triage-handler, Node.js 22)"]
    APIGW -->|"GET /incidents"| HistoryFn["AWS Lambda (opspatch-history-handler, Node.js 22)"]
    TriageFn -->|"Archive raw input (uploads/id.txt)"| S3["Amazon S3 (Private, SSE-S3)"]
    TriageFn -->|"Converse API (Nova Lite)"| Bedrock["Amazon Bedrock"]
    Bedrock -.->|"Fallback on error"| FallbackAI["Groq (openai/gpt-oss-120b) / Gemini"]
    TriageFn -->|"Save structured report"| DDB["Amazon DynamoDB (TriageIncidents)"]
    HistoryFn -->|"Scan & sort newest-first"| DDB
    TriageFn --> CW["Amazon CloudWatch Logs"]
    HistoryFn --> CW
```

- **AWS Amplify Hosting:** Builds and serves the React 19 + Vite + Tailwind CSS v4 monorepo (`frontend/`).
- **Amazon API Gateway (HTTP API):** Exposes CORS-enabled `POST /analyze` and `GET /incidents` routes.
- **AWS Lambda (Node.js 22):** Runs `opspatch-triage-handler` and `opspatch-history-handler` with least-privilege IAM roles.
- **Amazon S3:** Archives raw uploaded logs and configs under `uploads/{incidentId}.txt`.
- **Amazon DynamoDB:** Persists structured triage reports and powers the **Past Incidents** history drawer.
- **Amazon Bedrock (Converse API) + Resilient Fallback:** Uses Amazon Nova Lite as the primary model, with automatic fallback to Groq (`openai/gpt-oss-120b`) / Gemini if Bedrock inference is unavailable on a new account.
- **Amazon CloudWatch Logs:** Captures structured execution and `TRIAGE_COMPLETED` telemetry.

## Key Features

- **3-Way Input:** Drag-and-drop file upload, direct paste, or one-click broken Dockerfile, Kubernetes YAML, and Node.js `CrashLoopBackOff` presets.
- **Deterministic Structured Diagnosis:** Extracts severity (`critical` / `warning` / `info`), line-level root causes, complete patched configs, and a safe CLI verification command.
- **Zero-Dependency Side-by-Side Diff:** Custom LCS line-diff engine (`frontend/src/utils/lineDiff.js`) with one-click copy for both patches and CLI commands.
- **Dual-Theme UI:** Distinct Dark ("Midnight Slate") and Light ("Swiss Coral") palettes with a View Transitions API circular-reveal toggle.

## API Contract

| Endpoint                  | Request                                                                               | Response (`200 OK`)                                                                                                                                      |
| :------------------------ | :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /analyze`           | `{ "filename": "deployment.yaml", "inputType": "kubernetes-yaml", "content": "..." }` | `{ incidentId, timestamp, filename, inputType, severity, summary, bugs[], original_config, patched_config, cli_verification_command, s3Key, modelUsed }` |
| `GET /incidents?limit=25` | Query param `limit` (optional)                                                        | `{ count, incidents[] }` sorted newest-first by `timestamp`                                                                                              |

## Monorepo Structure

```text
opspatch-aws/
├── amplify.yml                          # AWS Amplify Hosting build spec (appRoot: frontend)
├── backend/
│   ├── package.json                     # ES module config for Lambda bundles
│   ├── iam/
│   │   ├── lambda-trust-policy.json     # sts:AssumeRole trust policy
│   │   └── lambda-execution-policy.json # Least-privilege S3, DynamoDB, Bedrock, CloudWatch policy
│   ├── shared/
│   │   ├── cors.mjs                     # Standardized CORS headers and preflight helper
│   │   └── bedrock.mjs                  # Bedrock Converse client, automatic fallback, safe JSON parser
│   ├── triage-handler/index.mjs         # POST /analyze Lambda handler
│   └── history-handler/index.mjs        # GET /incidents Lambda handler
└── frontend/                            # React 19 + Vite + Tailwind CSS v4 app
```

