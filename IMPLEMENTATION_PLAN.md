# IMPLEMENTATION_PLAN.md — OpsPatch Complete Build Guide

This document contains every AWS resource definition, IAM policy, API contract, Bedrock system prompt, Lambda source file, broken demo sample, frontend component spec, and verification command required to build and deploy **OpsPatch** end-to-end without guesswork.

---

## 1. AWS Infrastructure & IAM Setup

Deploy all resources in **one single AWS Region** (recommended: **`ap-south-1` Mumbai** for lowest latency in India, or **`us-east-1` N. Virginia**).

### 1.1 Amazon DynamoDB Table Specification
- **Table Name:** `TriageIncidents`
- **Billing Mode:** `PAY_PER_REQUEST` (On-Demand — stays inside Free Tier / pennies)
- **Key Schema:**
  - Partition Key: `incidentId` (`AttributeType: S` — UUID v4 string)
- **Stored Item Attributes:**
  - `incidentId` (String, PK)
  - `timestamp` (String, ISO-8601 UTC, e.g. `"2026-12-19T10:15:30.123Z"`)
  - `filename` (String, e.g. `"deployment.yaml"`)
  - `inputType` (String: `"dockerfile" | "kubernetes-yaml" | "crash-log" | "other"`)
  - `severity` (String: `"critical" | "warning" | "info"`)
  - `summary` (String)
  - `bugs` (List of Maps: `[{ line, issue, fix }]`)
  - `original_config` (String)
  - `patched_config` (String)
  - `cli_verification_command` (String)
  - `s3Key` (String, `"uploads/<incidentId>.txt"`)
  - `modelUsed` (String)

### 1.2 Amazon S3 Bucket Specification
- **Bucket Naming Convention:** `opspatch-uploads-<AWS_ACCOUNT_ID>-<AWS_REGION>` (globally unique, lowercase)
- **Public Access:** Block All Public Access (`BlockPublicAcls: true`, `BlockPublicPolicy: true`, `IgnorePublicAcls: true`, `RestrictPublicBuckets: true`)
- **Encryption:** Default Server-Side Encryption with Amazon S3 managed keys (`AES256` / SSE-S3)
- **Object Key Structure:** `uploads/<incidentId>.txt`
- **Object Content-Type:** `text/plain; charset=utf-8`
- **Object Metadata:** `incidentid`, `originalfilename` (sanitized to alphanumeric, dot, dash, underscore, max 64 chars)

### 1.3 Amazon API Gateway (HTTP API v2) Specification
- **API Name:** `OpsPatchHttpApi`
- **Protocol:** `HTTP` (Payload Format Version `2.0`)
- **Stage:** `$default` with `AutoDeploy: true`
- **CORS Configuration:**
  - `AllowOrigins`: `["*"]`
  - `AllowMethods`: `["GET", "POST", "OPTIONS"]`
  - `AllowHeaders`: `["content-type"]`
  - `MaxAge`: `300`
- **Routes & Integrations:**
  - `POST /analyze` → Lambda `opspatch-triage-handler` (`nodejs22.x`, Timeout `30s`, Memory `512 MB`)
  - `GET /incidents` → Lambda `opspatch-history-handler` (`nodejs22.x`, Timeout `10s`, Memory `256 MB`)

### 1.4 IAM Trust Policy (`backend/iam/lambda-trust-policy.json`)

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowLambdaServiceAssumeRole",
      "Effect": "Allow",
      "Principal": {
        "Service": "lambda.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

### 1.5 Least-Privilege IAM Execution Policy (`backend/iam/lambda-execution-policy.json`)

This policy scopes permissions strictly to the `opspatch-*` CloudWatch Log Groups, the `uploads/*` prefix of your S3 bucket, the `TriageIncidents` DynamoDB table, and Amazon Bedrock inference profiles/foundation models for Nova Lite and Claude Haiku 4.5 (including global cross-region routing). Replace `${AWS_REGION}`, `${AWS_ACCOUNT_ID}`, and `${S3_BUCKET_NAME}` automatically via `deploy.sh` or use `template.yaml` which injects them via CloudFormation intrinsics.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowOpsPatchCloudWatchLogs",
      "Effect": "Allow",
      "Action": [
        "logs:CreateLogGroup",
        "logs:CreateLogStream",
        "logs:PutLogEvents"
      ],
      "Resource": "arn:aws:logs:${AWS_REGION}:${AWS_ACCOUNT_ID}:log-group:/aws/lambda/opspatch-*:*"
    },
    {
      "Sid": "AllowArchiveRawInputsToS3",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject"
      ],
      "Resource": "arn:aws:s3:::${S3_BUCKET_NAME}/uploads/*"
    },
    {
      "Sid": "AllowTriageIncidentsDynamoDBAccess",
      "Effect": "Allow",
      "Action": [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:Scan",
        "dynamodb:Query"
      ],
      "Resource": "arn:aws:dynamodb:${AWS_REGION}:${AWS_ACCOUNT_ID}:table/TriageIncidents"
    },
    {
      "Sid": "AllowBedrockConverseNovaLiteAndHaikuFallback",
      "Effect": "Allow",
      "Action": [
        "bedrock:InvokeModel"
      ],
      "Resource": [
        "arn:aws:bedrock:${AWS_REGION}:${AWS_ACCOUNT_ID}:inference-profile/apac.amazon.nova-lite-v1:0",
        "arn:aws:bedrock:${AWS_REGION}:${AWS_ACCOUNT_ID}:inference-profile/us.amazon.nova-lite-v1:0",
        "arn:aws:bedrock:${AWS_REGION}:${AWS_ACCOUNT_ID}:inference-profile/global.anthropic.claude-haiku-4-5-20251001-v1:0",
        "arn:aws:bedrock:${AWS_REGION}:${AWS_ACCOUNT_ID}:inference-profile/us.anthropic.claude-haiku-4-5-20251001-v1:0",
        "arn:aws:bedrock:${AWS_REGION}::inference-profile/apac.amazon.nova-lite-v1:0",
        "arn:aws:bedrock:${AWS_REGION}::inference-profile/us.amazon.nova-lite-v1:0",
        "arn:aws:bedrock:${AWS_REGION}::inference-profile/global.anthropic.claude-haiku-4-5-20251001-v1:0",
        "arn:aws:bedrock:${AWS_REGION}::inference-profile/us.anthropic.claude-haiku-4-5-20251001-v1:0",
        "arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0",
        "arn:aws:bedrock:*::foundation-model/anthropic.claude-haiku-4-5-20251001-v1:0",
        "arn:aws:bedrock:::foundation-model/anthropic.claude-haiku-4-5-20251001-v1:0"
      ]
    }
  ]
}
```

### 1.6 Infrastructure as Code — AWS SAM Template (`backend/template.yaml`)

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Transform: AWS::Serverless-2016-10-31
Description: OpsPatch — Serverless Log & Config Triage Agent (API Gateway HTTP API, Lambda Node.js 22, S3, DynamoDB, Bedrock)

Parameters:
  BedrockModelId:
    Type: String
    Default: apac.amazon.nova-lite-v1:0
    Description: Primary Bedrock Converse API model or cross-region inference profile ID
  BedrockFallbackModelId:
    Type: String
    Default: global.anthropic.claude-haiku-4-5-20251001-v1:0
    Description: Fallback Bedrock inference profile ID if the primary model fails

Globals:
  Function:
    Runtime: nodejs22.x
    Architectures:
      - x86_64
    Tracing: PassThrough

Resources:
  UploadsBucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketName: !Sub "opspatch-uploads-${AWS::AccountId}-${AWS::Region}"
      BucketEncryption:
        ServerSideEncryptionConfiguration:
          - ServerSideEncryptionByDefault:
              SSEAlgorithm: AES256
      PublicAccessBlockConfiguration:
        BlockPublicAcls: true
        BlockPublicPolicy: true
        IgnorePublicAcls: true
        RestrictPublicBuckets: true

  TriageIncidentsTable:
    Type: AWS::DynamoDB::Table
    Properties:
      TableName: TriageIncidents
      BillingMode: PAY_PER_REQUEST
      AttributeDefinitions:
        - AttributeName: incidentId
          AttributeType: S
      KeySchema:
        - AttributeName: incidentId
          KeyType: HASH

  OpsPatchLambdaRole:
    Type: AWS::IAM::Role
    Properties:
      RoleName: !Sub "opspatch-lambda-role-${AWS::Region}"
      AssumeRolePolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Principal:
              Service: lambda.amazonaws.com
            Action: sts:AssumeRole
      Policies:
        - PolicyName: OpsPatchLeastPrivilegePolicy
          PolicyDocument:
            Version: "2012-10-17"
            Statement:
              - Sid: AllowOpsPatchCloudWatchLogs
                Effect: Allow
                Action:
                  - logs:CreateLogGroup
                  - logs:CreateLogStream
                  - logs:PutLogEvents
                Resource: !Sub "arn:aws:logs:${AWS::Region}:${AWS::AccountId}:log-group:/aws/lambda/opspatch-*:*"
              - Sid: AllowArchiveRawInputsToS3
                Effect: Allow
                Action:
                  - s3:PutObject
                Resource: !Sub "${UploadsBucket.Arn}/uploads/*"
              - Sid: AllowTriageIncidentsDynamoDBAccess
                Effect: Allow
                Action:
                  - dynamodb:PutItem
                  - dynamodb:GetItem
                  - dynamodb:Scan
                  - dynamodb:Query
                Resource: !GetAtt TriageIncidentsTable.Arn
              - Sid: AllowBedrockConverseNovaLiteAndHaikuFallback
                Effect: Allow
                Action:
                  - bedrock:InvokeModel
                Resource:
                  - !Sub "arn:aws:bedrock:${AWS::Region}:${AWS::AccountId}:inference-profile/apac.amazon.nova-lite-v1:0"
                  - !Sub "arn:aws:bedrock:${AWS::Region}:${AWS::AccountId}:inference-profile/us.amazon.nova-lite-v1:0"
                  - !Sub "arn:aws:bedrock:${AWS::Region}:${AWS::AccountId}:inference-profile/global.anthropic.claude-haiku-4-5-20251001-v1:0"
                  - !Sub "arn:aws:bedrock:${AWS::Region}:${AWS::AccountId}:inference-profile/us.anthropic.claude-haiku-4-5-20251001-v1:0"
                  - !Sub "arn:aws:bedrock:${AWS::Region}::inference-profile/apac.amazon.nova-lite-v1:0"
                  - !Sub "arn:aws:bedrock:${AWS::Region}::inference-profile/us.amazon.nova-lite-v1:0"
                  - !Sub "arn:aws:bedrock:${AWS::Region}::inference-profile/global.anthropic.claude-haiku-4-5-20251001-v1:0"
                  - !Sub "arn:aws:bedrock:${AWS::Region}::inference-profile/us.anthropic.claude-haiku-4-5-20251001-v1:0"
                  - "arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0"
                  - "arn:aws:bedrock:*::foundation-model/anthropic.claude-haiku-4-5-20251001-v1:0"
                  - "arn:aws:bedrock:::foundation-model/anthropic.claude-haiku-4-5-20251001-v1:0"

  OpsPatchHttpApi:
    Type: AWS::Serverless::HttpApi
    Properties:
      Name: OpsPatchHttpApi
      CorsConfiguration:
        AllowOrigins:
          - "*"
        AllowMethods:
          - GET
          - POST
          - OPTIONS
        AllowHeaders:
          - content-type
        MaxAge: 300

  TriageHandlerFunction:
    Type: AWS::Serverless::Function
    Properties:
      FunctionName: opspatch-triage-handler
      CodeUri: .
      Handler: triage-handler/index.handler
      Timeout: 30
      MemorySize: 512
      Role: !GetAtt OpsPatchLambdaRole.Arn
      Environment:
        Variables:
          S3_BUCKET_NAME: !Ref UploadsBucket
          DYNAMODB_TABLE_NAME: !Ref TriageIncidentsTable
          BEDROCK_MODEL_ID: !Ref BedrockModelId
          BEDROCK_FALLBACK_MODEL_ID: !Ref BedrockFallbackModelId
      Events:
        AnalyzePost:
          Type: HttpApi
          Properties:
            ApiId: !Ref OpsPatchHttpApi
            Path: /analyze
            Method: POST

  HistoryHandlerFunction:
    Type: AWS::Serverless::Function
    Properties:
      FunctionName: opspatch-history-handler
      CodeUri: .
      Handler: history-handler/index.handler
      Timeout: 10
      MemorySize: 256
      Role: !GetAtt OpsPatchLambdaRole.Arn
      Environment:
        Variables:
          DYNAMODB_TABLE_NAME: !Ref TriageIncidentsTable
      Events:
        IncidentsGet:
          Type: HttpApi
          Properties:
            ApiId: !Ref OpsPatchHttpApi
            Path: /incidents
            Method: GET

Outputs:
  ApiInvokeUrl:
    Description: Base HTTP API Gateway Invoke URL (set as VITE_API_URL in frontend)
    Value: !Sub "https://${OpsPatchHttpApi}.execute-api.${AWS::Region}.amazonaws.com"
  S3BucketName:
    Description: S3 bucket archiving raw uploaded logs and configs
    Value: !Ref UploadsBucket
  DynamoDBTableName:
    Description: DynamoDB table storing triage incident reports
    Value: !Ref TriageIncidentsTable
```

### 1.7 Standalone AWS CLI Deployment Script (`backend/deploy.sh`)

Use this if deploying via AWS CLI instead of `sam deploy`. Run from `backend/` using Git Bash or Linux terminal (`chmod +x deploy.sh && ./deploy.sh ap-south-1`).

```bash
#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${1:-ap-south-1}"
AWS_ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
S3_BUCKET_NAME="opspatch-uploads-${AWS_ACCOUNT_ID}-${AWS_REGION}"
DYNAMODB_TABLE_NAME="TriageIncidents"
ROLE_NAME="opspatch-lambda-role-${AWS_REGION}"
API_NAME="OpsPatchHttpApi"

if [[ "$AWS_REGION" == us-* ]]; then
  BEDROCK_MODEL_ID="us.amazon.nova-lite-v1:0"
  BEDROCK_FALLBACK_MODEL_ID="us.anthropic.claude-haiku-4-5-20251001-v1:0"
else
  BEDROCK_MODEL_ID="apac.amazon.nova-lite-v1:0"
  BEDROCK_FALLBACK_MODEL_ID="global.anthropic.claude-haiku-4-5-20251001-v1:0"
fi

echo "==> Deploying OpsPatch to ${AWS_REGION} (Account: ${AWS_ACCOUNT_ID})"

echo "==> 1. Creating S3 bucket: ${S3_BUCKET_NAME}"
if ! aws s3api head-bucket --bucket "${S3_BUCKET_NAME}" 2>/dev/null; then
  if [[ "$AWS_REGION" == "us-east-1" ]]; then
    aws s3api create-bucket --bucket "${S3_BUCKET_NAME}" --region "${AWS_REGION}"
  else
    aws s3api create-bucket --bucket "${S3_BUCKET_NAME}" --region "${AWS_REGION}" \
      --create-bucket-configuration LocationConstraint="${AWS_REGION}"
  fi
fi
aws s3api put-public-access-block --bucket "${S3_BUCKET_NAME}" \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

echo "==> 2. Creating DynamoDB table: ${DYNAMODB_TABLE_NAME}"
if ! aws dynamodb describe-table --table-name "${DYNAMODB_TABLE_NAME}" --region "${AWS_REGION}" >/dev/null 2>&1; then
  aws dynamodb create-table \
    --table-name "${DYNAMODB_TABLE_NAME}" \
    --attribute-definitions AttributeName=incidentId,AttributeType=S \
    --key-schema AttributeName=incidentId,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST \
    --region "${AWS_REGION}" >/dev/null
  aws dynamodb wait table-exists --table-name "${DYNAMODB_TABLE_NAME}" --region "${AWS_REGION}"
fi

echo "==> 3. Creating IAM role & least-privilege policy: ${ROLE_NAME}"
if ! aws iam get-role --role-name "${ROLE_NAME}" >/dev/null 2>&1; then
  aws iam create-role \
    --role-name "${ROLE_NAME}" \
    --assume-role-policy-document file://iam/lambda-trust-policy.json >/dev/null
  sleep 8
fi

RENDERED_POLICY="$(mktemp)"
sed -e "s|\${AWS_REGION}|${AWS_REGION}|g" \
    -e "s|\${AWS_ACCOUNT_ID}|${AWS_ACCOUNT_ID}|g" \
    -e "s|\${S3_BUCKET_NAME}|${S3_BUCKET_NAME}|g" \
    iam/lambda-execution-policy.json > "${RENDERED_POLICY}"

aws iam put-role-policy \
  --role-name "${ROLE_NAME}" \
  --policy-name OpsPatchLeastPrivilegePolicy \
  --policy-document "file://${RENDERED_POLICY}"
rm -f "${RENDERED_POLICY}"

ROLE_ARN="arn:aws:iam::${AWS_ACCOUNT_ID}:role/${ROLE_NAME}"

echo "==> 4. Packaging Lambda zip bundles"
rm -f triage-handler.zip history-handler.zip
zip -rq triage-handler.zip package.json shared/ triage-handler/
zip -rq history-handler.zip package.json shared/ history-handler/

echo "==> 5. Deploying Lambda: opspatch-triage-handler"
if aws lambda get-function --function-name opspatch-triage-handler --region "${AWS_REGION}" >/dev/null 2>&1; then
  aws lambda update-function-code --function-name opspatch-triage-handler --zip-file fileb://triage-handler.zip --region "${AWS_REGION}" >/dev/null
  aws lambda wait function-updated --function-name opspatch-triage-handler --region "${AWS_REGION}"
  aws lambda update-function-configuration \
    --function-name opspatch-triage-handler \
    --timeout 30 --memory-size 512 \
    --environment "Variables={S3_BUCKET_NAME=${S3_BUCKET_NAME},DYNAMODB_TABLE_NAME=${DYNAMODB_TABLE_NAME},BEDROCK_MODEL_ID=${BEDROCK_MODEL_ID},BEDROCK_FALLBACK_MODEL_ID=${BEDROCK_FALLBACK_MODEL_ID}}" \
    --region "${AWS_REGION}" >/dev/null
else
  aws lambda create-function \
    --function-name opspatch-triage-handler \
    --runtime nodejs22.x \
    --handler triage-handler/index.handler \
    --role "${ROLE_ARN}" \
    --timeout 30 --memory-size 512 \
    --zip-file fileb://triage-handler.zip \
    --environment "Variables={S3_BUCKET_NAME=${S3_BUCKET_NAME},DYNAMODB_TABLE_NAME=${DYNAMODB_TABLE_NAME},BEDROCK_MODEL_ID=${BEDROCK_MODEL_ID},BEDROCK_FALLBACK_MODEL_ID=${BEDROCK_FALLBACK_MODEL_ID}}" \
    --region "${AWS_REGION}" >/dev/null
fi

echo "==> 6. Deploying Lambda: opspatch-history-handler"
if aws lambda get-function --function-name opspatch-history-handler --region "${AWS_REGION}" >/dev/null 2>&1; then
  aws lambda update-function-code --function-name opspatch-history-handler --zip-file fileb://history-handler.zip --region "${AWS_REGION}" >/dev/null
  aws lambda wait function-updated --function-name opspatch-history-handler --region "${AWS_REGION}"
  aws lambda update-function-configuration \
    --function-name opspatch-history-handler \
    --timeout 10 --memory-size 256 \
    --environment "Variables={DYNAMODB_TABLE_NAME=${DYNAMODB_TABLE_NAME}}" \
    --region "${AWS_REGION}" >/dev/null
else
  aws lambda create-function \
    --function-name opspatch-history-handler \
    --runtime nodejs22.x \
    --handler history-handler/index.handler \
    --role "${ROLE_ARN}" \
    --timeout 10 --memory-size 256 \
    --zip-file fileb://history-handler.zip \
    --environment "Variables={DYNAMODB_TABLE_NAME=${DYNAMODB_TABLE_NAME}}" \
    --region "${AWS_REGION}" >/dev/null
fi

rm -f triage-handler.zip history-handler.zip

echo "==> 7. Configuring API Gateway HTTP API: ${API_NAME}"
API_ID="$(aws apigatewayv2 get-apis --region "${AWS_REGION}" --query "Items[?Name=='${API_NAME}'].ApiId | [0]" --output text)"
if [[ "${API_ID}" == "None" || -z "${API_ID}" ]]; then
  API_ID="$(aws apigatewayv2 create-api \
    --name "${API_NAME}" \
    --protocol-type HTTP \
    --cors-configuration AllowOrigins="*",AllowMethods="GET,POST,OPTIONS",AllowHeaders="content-type",MaxAge=300 \
    --region "${AWS_REGION}" \
    --query ApiId --output text)"
  aws apigatewayv2 create-stage --api-id "${API_ID}" --stage-name '$default' --auto-deploy --region "${AWS_REGION}" >/dev/null
fi

TRIAGE_ARN="$(aws lambda get-function --function-name opspatch-triage-handler --region "${AWS_REGION}" --query Configuration.FunctionArn --output text)"
HISTORY_ARN="$(aws lambda get-function --function-name opspatch-history-handler --region "${AWS_REGION}" --query Configuration.FunctionArn --output text)"

TRIAGE_INT_ID="$(aws apigatewayv2 create-integration --api-id "${API_ID}" --integration-type AWS_PROXY --integration-uri "${TRIAGE_ARN}" --payload-format-version 2.0 --region "${AWS_REGION}" --query IntegrationId --output text)"
HISTORY_INT_ID="$(aws apigatewayv2 create-integration --api-id "${API_ID}" --integration-type AWS_PROXY --integration-uri "${HISTORY_ARN}" --payload-format-version 2.0 --region "${AWS_REGION}" --query IntegrationId --output text)"

aws apigatewayv2 create-route --api-id "${API_ID}" --route-key "POST /analyze" --target "integrations/${TRIAGE_INT_ID}" --region "${AWS_REGION}" >/dev/null 2>&1 || true
aws apigatewayv2 create-route --api-id "${API_ID}" --route-key "GET /incidents" --target "integrations/${HISTORY_INT_ID}" --region "${AWS_REGION}" >/dev/null 2>&1 || true

aws lambda add-permission --function-name opspatch-triage-handler --statement-id apigw-analyze --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:${AWS_REGION}:${AWS_ACCOUNT_ID}:${API_ID}/*/*/analyze" --region "${AWS_REGION}" >/dev/null 2>&1 || true
aws lambda add-permission --function-name opspatch-history-handler --statement-id apigw-incidents --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:${AWS_REGION}:${AWS_ACCOUNT_ID}:${API_ID}/*/*/incidents" --region "${AWS_REGION}" >/dev/null 2>&1 || true

INVOKE_URL="https://${API_ID}.execute-api.${AWS_REGION}.amazonaws.com"
echo ""
echo "=========================================="
echo "Deployment complete!"
echo "VITE_API_URL=${INVOKE_URL}"
echo "S3_BUCKET_NAME=${S3_BUCKET_NAME}"
echo "DYNAMODB_TABLE_NAME=${DYNAMODB_TABLE_NAME}"
echo "BEDROCK_MODEL_ID=${BEDROCK_MODEL_ID}"
echo "=========================================="
```

---

## 2. API Contracts & JSON Schema

### 2.1 `POST /analyze`

**Request Headers:**
```http
Content-Type: application/json
```

**Request Body:**
```json
{
  "filename": "deployment.yaml",
  "inputType": "kubernetes-yaml",
  "content": "apiVersion: apps/v1\nkind: Deployment\n..."
}
```
- `content` (string, required): 1 to 50,000 characters.
- `filename` (string, optional): defaults to `"input.txt"`.
- `inputType` (string, optional hint): `"dockerfile" | "kubernetes-yaml" | "crash-log" | "auto"`.

**Success Response (`200 OK`):**
```json
{
  "incidentId": "8f2b8a34-5e41-4a7a-b2d1-98a6f013e221",
  "timestamp": "2026-12-19T10:20:45.812Z",
  "filename": "deployment.yaml",
  "inputType": "kubernetes-yaml",
  "severity": "critical",
  "summary": "Deployment fails admission and readiness checks due to mismatched selector labels, malformed containerPort YAML syntax, and readinessProbe port mismatch.",
  "bugs": [
    {
      "line": "9",
      "issue": "spec.selector.matchLabels.app ('payment-service') does not match spec.template.metadata.labels.app ('payments-api').",
      "fix": "Align both labels to 'payments-api' so the Deployment selector matches its Pod template."
    },
    {
      "line": "21",
      "issue": "containerPort under ports is not formatted as a YAML list item (missing leading '- ').",
      "fix": "Change 'containerPort: 8080' to '- containerPort: 8080'."
    }
  ],
  "original_config": "apiVersion: apps/v1\nkind: Deployment\n...",
  "patched_config": "apiVersion: apps/v1\nkind: Deployment\n...",
  "cli_verification_command": "kubectl apply --dry-run=client --validate=strict -f deployment.yaml",
  "s3Key": "uploads/8f2b8a34-5e41-4a7a-b2d1-98a6f013e221.txt",
  "modelUsed": "apac.amazon.nova-lite-v1:0"
}
```

**Validation Error (`400 Bad Request`):**
```json
{
  "error": "ValidationError",
  "message": "Field 'content' is required and must be a non-empty string under 50,000 characters."
}
```

**Server Error (`500 Internal Server Error`):**
```json
{
  "error": "InternalServerError",
  "message": "Failed to analyze configuration.",
  "details": "Model invocation error details"
}
```

### 2.2 `GET /incidents`

**Query Parameters:**
- `limit` (optional integer, default `25`, min `1`, max `50`)

**Success Response (`200 OK`):**
```json
{
  "count": 2,
  "incidents": [
    {
      "incidentId": "8f2b8a34-5e41-4a7a-b2d1-98a6f013e221",
      "timestamp": "2026-12-19T10:20:45.812Z",
      "filename": "deployment.yaml",
      "inputType": "kubernetes-yaml",
      "severity": "critical",
      "summary": "Deployment fails admission and readiness checks due to mismatched selector labels...",
      "bugs": [
        {
          "line": "9",
          "issue": "spec.selector.matchLabels.app does not match template labels.",
          "fix": "Set both app labels to 'payments-api'."
        }
      ],
      "original_config": "...",
      "patched_config": "...",
      "cli_verification_command": "kubectl apply --dry-run=client --validate=strict -f deployment.yaml",
      "s3Key": "uploads/8f2b8a34-5e41-4a7a-b2d1-98a6f013e221.txt",
      "modelUsed": "apac.amazon.nova-lite-v1:0"
    }
  ]
}
```
Items are always returned sorted newest-first by `timestamp` descending.

---

## 3. Bedrock Converse API System Prompt & Complete Backend Code

### 3.1 `backend/package.json`

```json
{
  "name": "opspatch-backend",
  "version": "1.0.0",
  "private": true,
  "type": "module"
}
```

### 3.2 `backend/shared/cors.mjs`

```javascript
export const CORS_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
};

export function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(payload),
  };
}

export function isPreflightRequest(event) {
  const method = event?.requestContext?.http?.method || event?.httpMethod || "";
  return method.toUpperCase() === "OPTIONS";
}
```

### 3.3 Exact Bedrock System Prompt & Helper (`backend/shared/bedrock.mjs`)

```javascript
import {
  BedrockRuntimeClient,
  ConverseCommand,
} from "@aws-sdk/client-bedrock-runtime";

const REGION = process.env.AWS_REGION || "ap-south-1";
const PRIMARY_MODEL_ID =
  process.env.BEDROCK_MODEL_ID || "apac.amazon.nova-lite-v1:0";
const FALLBACK_MODEL_ID =
  process.env.BEDROCK_FALLBACK_MODEL_ID ||
  "global.anthropic.claude-haiku-4-5-20251001-v1:0";

const bedrockClient = new BedrockRuntimeClient({ region: REGION });

export const OPSPATCH_SYSTEM_PROMPT = `You are OpsPatch, a Principal AWS DevOps & Site Reliability Engineer.
Your job is to inspect a user's Dockerfile, Kubernetes YAML manifest, or application crash log, diagnose every concrete bug or misconfiguration, and produce a production-safe patch.

CRITICAL OUTPUT CONTRACT:
- Return ONLY a single valid JSON object.
- Do NOT wrap the output in markdown code fences (\`\`\`json or \`\`\`).
- Do NOT include any explanatory prose before or after the JSON object.
- Escape all newlines inside JSON string values using \\n and escape double quotes using \\".
- Follow this exact JSON schema and field names:
{
  "inputType": "dockerfile" | "kubernetes-yaml" | "crash-log" | "other",
  "severity": "critical" | "warning" | "info",
  "summary": "One crisp sentence summarizing the primary failure and impact.",
  "bugs": [
    {
      "line": "Exact 1-based line number (e.g., \"14\" or \"8-12\", or \"N/A\" for runtime log root causes)",
      "issue": "Exact technical explanation of what is broken or insecure.",
      "fix": "Concrete action applied in patched_config to resolve the issue."
    }
  ],
  "patched_config": "The COMPLETE, copy-paste-ready corrected Dockerfile or Kubernetes YAML. For crash logs, provide the complete corrected config/env/code remediation snippet needed to resolve the crash.",
  "cli_verification_command": "A single safe local or cluster CLI command to validate the fix (e.g., docker build, kubectl apply --dry-run=client, or curl health check)."
}

SEVERITY RUBRIC:
- "critical": Build failure, invalid YAML syntax, admission rejection, CrashLoopBackOff, port mismatch causing outage, or running production workloads with broken connectivity/root vulnerabilities alongside crashes.
- "warning": Runs today but has security, reliability, or caching flaws (unpinned :latest tags, missing resource limits, root user).
- "info": Minor best-practice improvements only.

PATCH QUALITY RULES:
- For Dockerfiles and Kubernetes YAML, preserve the user's intent and app names while fixing ALL syntax errors, selector/port mismatches, security issues (non-root user, pinned image tags), and missing resource limits.
- Ensure patched_config is strictly valid syntax so it passes docker build or kubectl apply --dry-run=client immediately.`;

function extractJsonString(rawText) {
  let cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

function normalizeSeverity(value) {
  const v = String(value || "").toLowerCase().trim();
  if (v === "critical" || v === "warning" || v === "info") {
    return v;
  }
  return "warning";
}

function normalizeInputType(value, fallbackHint) {
  const allowed = new Set(["dockerfile", "kubernetes-yaml", "crash-log", "other"]);
  const v = String(value || "").toLowerCase().trim();
  if (allowed.has(v)) return v;
  if (allowed.has(fallbackHint)) return fallbackHint;
  return "other";
}

export function parseAndValidateTriageJson(rawText, originalConfig, inputTypeHint) {
  try {
    const jsonText = extractJsonString(rawText);
    const parsed = JSON.parse(jsonText);

    const bugs = Array.isArray(parsed.bugs)
      ? parsed.bugs.map((bug) => ({
          line: String(bug?.line ?? "N/A"),
          issue: String(bug?.issue ?? "Unspecified configuration issue"),
          fix: String(bug?.fix ?? "Apply the patched configuration."),
        }))
      : [];

    return {
      inputType: normalizeInputType(parsed.inputType, inputTypeHint),
      severity: normalizeSeverity(parsed.severity),
      summary: String(
        parsed.summary || "Configuration analyzed and patch generated."
      ).trim(),
      bugs:
        bugs.length > 0
          ? bugs
          : [
              {
                line: "N/A",
                issue: "No individual bugs itemized by model.",
                fix: "Inspect the patched configuration for recommended improvements.",
              },
            ],
      patched_config: String(parsed.patched_config || originalConfig),
      cli_verification_command: String(
        parsed.cli_verification_command || "echo 'Review patched config before deploying'"
      ).trim(),
    };
  } catch (parseErr) {
    console.error("Failed to parse Bedrock JSON output:", parseErr.message);
    return {
      inputType: normalizeInputType(inputTypeHint, "other"),
      severity: "warning",
      summary:
        "AI returned an unstructured response; review raw diagnosis below and retry.",
      bugs: [
        {
          line: "N/A",
          issue: rawText.slice(0, 1200) || "Empty response from model.",
          fix: "Click Analyze again to regenerate a structured JSON report.",
        },
      ],
      patched_config: originalConfig,
      cli_verification_command: "echo 'Retry analysis to generate verification command'",
    };
  }
}

async function invokeConverse(modelId, userPrompt) {
  const response = await bedrockClient.send(
    new ConverseCommand({
      modelId,
      system: [{ text: OPSPATCH_SYSTEM_PROMPT }],
      messages: [
        {
          role: "user",
          content: [{ text: userPrompt }],
        },
      ],
      inferenceConfig: {
        maxTokens: 2048,
        temperature: 0.1,
        topP: 0.9,
      },
    })
  );

  const textBlock = response?.output?.message?.content?.find(
    (block) => typeof block?.text === "string"
  );

  if (!textBlock?.text) {
    throw new Error(`Model ${modelId} returned an empty text payload.`);
  }

  return textBlock.text;
}

export async function analyzeWithBedrock({ filename, content, inputTypeHint = "auto" }) {
  const numberedLines = content
    .split(/\r?\n/)
    .map((line, idx) => `${idx + 1}: ${line}`)
    .join("\n");

  const userPrompt = [
    `Filename: ${filename}`,
    `InputTypeHint: ${inputTypeHint}`,
    "",
    "Analyze the following numbered content and return ONLY the required JSON object:",
    "--- BEGIN INPUT ---",
    numberedLines,
    "--- END INPUT ---",
  ].join("\n");

  let rawModelText = "";
  let modelUsed = PRIMARY_MODEL_ID;

  try {
    rawModelText = await invokeConverse(PRIMARY_MODEL_ID, userPrompt);
  } catch (primaryErr) {
    console.warn(
      `Primary Bedrock model (${PRIMARY_MODEL_ID}) failed: ${primaryErr.message}. Attempting fallback (${FALLBACK_MODEL_ID}).`
    );
    if (!FALLBACK_MODEL_ID || FALLBACK_MODEL_ID === PRIMARY_MODEL_ID) {
      throw primaryErr;
    }
    rawModelText = await invokeConverse(FALLBACK_MODEL_ID, userPrompt);
    modelUsed = FALLBACK_MODEL_ID;
  }

  const triage = parseAndValidateTriageJson(rawModelText, content, inputTypeHint);
  return { triage, modelUsed };
}
```

### 3.4 `POST /analyze` Handler (`backend/triage-handler/index.mjs`)

```javascript
import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { isPreflightRequest, jsonResponse } from "../shared/cors.mjs";
import { analyzeWithBedrock } from "../shared/bedrock.mjs";

const REGION = process.env.AWS_REGION || "ap-south-1";
const S3_BUCKET_NAME = process.env.S3_BUCKET_NAME;
const DYNAMODB_TABLE_NAME = process.env.DYNAMODB_TABLE_NAME || "TriageIncidents";
const MAX_INPUT_CHARS = 50_000;

const s3Client = new S3Client({ region: REGION });
const ddbDocClient = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: REGION })
);

function parseRequestBody(event) {
  if (!event) return {};
  if (typeof event.body === "string") {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, "base64").toString("utf-8")
      : event.body;
    return JSON.parse(raw);
  }
  if (event.body && typeof event.body === "object") {
    return event.body;
  }
  return event;
}

export const handler = async (event) => {
  if (isPreflightRequest(event)) {
    return jsonResponse(200, { ok: true });
  }

  try {
    if (!S3_BUCKET_NAME) {
      throw new Error("Missing required environment variable: S3_BUCKET_NAME");
    }

    let payload;
    try {
      payload = parseRequestBody(event);
    } catch {
      return jsonResponse(400, {
        error: "ValidationError",
        message: "Request body must be valid JSON.",
      });
    }

    const content = typeof payload?.content === "string" ? payload.content : "";
    const filename =
      typeof payload?.filename === "string" && payload.filename.trim()
        ? payload.filename.trim().slice(0, 120)
        : "input.txt";
    const inputTypeHint =
      typeof payload?.inputType === "string" ? payload.inputType.trim() : "auto";

    if (!content.trim()) {
      return jsonResponse(400, {
        error: "ValidationError",
        message:
          "Field 'content' is required and must be a non-empty string under 50,000 characters.",
      });
    }

    if (content.length > MAX_INPUT_CHARS) {
      return jsonResponse(400, {
        error: "ValidationError",
        message: `Input exceeds the ${MAX_INPUT_CHARS} character limit.`,
      });
    }

    const incidentId = randomUUID();
    const timestamp = new Date().toISOString();
    const s3Key = `uploads/${incidentId}.txt`;

    // 1. Archive raw input to Amazon S3
    await s3Client.send(
      new PutObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: s3Key,
        Body: content,
        ContentType: "text/plain; charset=utf-8",
        Metadata: {
          incidentid: incidentId,
          originalfilename: filename.replace(/[^\w.\-]/g, "_").slice(0, 64),
        },
      })
    );

    // 2. Analyze via Amazon Bedrock Converse API (Nova Lite + Haiku 4.5 fallback)
    const { triage, modelUsed } = await analyzeWithBedrock({
      filename,
      content,
      inputTypeHint,
    });

    // 3. Build canonical incident record matching API contract
    const incidentRecord = {
      incidentId,
      timestamp,
      filename,
      inputType: triage.inputType,
      severity: triage.severity,
      summary: triage.summary,
      bugs: triage.bugs,
      original_config: content,
      patched_config: triage.patched_config,
      cli_verification_command: triage.cli_verification_command,
      s3Key,
      modelUsed,
    };

    // 4. Persist structured report in Amazon DynamoDB
    await ddbDocClient.send(
      new PutCommand({
        TableName: DYNAMODB_TABLE_NAME,
        Item: incidentRecord,
      })
    );

    console.log(
      JSON.stringify({
        event: "TRIAGE_COMPLETED",
        incidentId,
        filename,
        severity: incidentRecord.severity,
        s3Key,
        modelUsed,
      })
    );

    return jsonResponse(200, incidentRecord);
  } catch (err) {
    console.error("triage-handler error:", err);
    return jsonResponse(500, {
      error: "InternalServerError",
      message: "Failed to analyze configuration.",
      details: err.message,
    });
  }
};
```

### 3.5 `GET /incidents` Handler (`backend/history-handler/index.mjs`)

```javascript
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { isPreflightRequest, jsonResponse } from "../shared/cors.mjs";

const REGION = process.env.AWS_REGION || "ap-south-1";
const DYNAMODB_TABLE_NAME = process.env.DYNAMODB_TABLE_NAME || "TriageIncidents";

const ddbDocClient = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: REGION })
);

export const handler = async (event) => {
  if (isPreflightRequest(event)) {
    return jsonResponse(200, { ok: true });
  }

  try {
    const rawLimit = Number(event?.queryStringParameters?.limit);
    const limit =
      Number.isFinite(rawLimit) && rawLimit >= 1
        ? Math.min(Math.floor(rawLimit), 50)
        : 25;

    const collected = [];
    let exclusiveStartKey;

    do {
      const result = await ddbDocClient.send(
        new ScanCommand({
          TableName: DYNAMODB_TABLE_NAME,
          ExclusiveStartKey: exclusiveStartKey,
          Limit: 100,
        })
      );
      if (Array.isArray(result.Items)) {
        collected.push(...result.Items);
      }
      exclusiveStartKey = result.LastEvaluatedKey;
    } while (exclusiveStartKey && collected.length < 200);

    const incidents = collected
      .sort((a, b) =>
        String(b.timestamp || "").localeCompare(String(a.timestamp || ""))
      )
      .slice(0, limit);

    return jsonResponse(200, {
      count: incidents.length,
      incidents,
    });
  } catch (err) {
    console.error("history-handler error:", err);
    return jsonResponse(500, {
      error: "InternalServerError",
      message: "Failed to fetch incident history.",
      details: err.message,
    });
  }
};
```

---

## 4. 3 Built-in Broken Samples (`frontend/src/data/brokenSamples.js`)

Drop this exact module into `frontend/src/data/brokenSamples.js`. Each preset triggers rich, verifiable root-cause findings and clean side-by-side diffs during the live demo.

```javascript
export const BROKEN_SAMPLES = [
  {
    id: "broken-dockerfile",
    label: "Broken Dockerfile",
    badge: "Docker",
    filename: "Dockerfile",
    inputType: "dockerfile",
    description: "Invalid CMD JSON quotes, root user, broken cache layer, and port mismatch",
    content: `FROM node:latest

WORKDIR /app

COPY . .
RUN npm install

ENV PORT=3000
EXPOSE 8080

CMD ['node', 'src/server.js']`,
  },
  {
    id: "broken-k8s-yaml",
    label: "Broken K8s YAML",
    badge: "Kubernetes",
    filename: "deployment.yaml",
    inputType: "kubernetes-yaml",
    description: "Selector label mismatch, broken ports YAML syntax, probe port bug, no limits",
    content: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: payments-api
  namespace: production
spec:
  replicas: 3
  selector:
    matchLabels:
      app: payment-service
  template:
    metadata:
      labels:
        app: payments-api
    spec:
      containers:
        - name: payments-api
          image: ghcr.io/opspatch/payments-api:latest
          ports:
            containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 10`,
  },
  {
    id: "broken-crash-log",
    label: "Node.js CrashLoopBackOff",
    badge: "Crash Log",
    filename: "payments-pod-crash.log",
    inputType: "crash-log",
    description: "ECONNREFUSED localhost DB inside pod, missing env var, and EADDRINUSE exit",
    content: `2026-12-19T08:41:12.104Z [INFO]  Starting payments-api v2.4.1 (Node.js v22.11.0)
2026-12-19T08:41:12.118Z [WARN]  Environment variable MONGO_URI is not set; falling back to mongodb://127.0.0.1:27017/payments
2026-12-19T08:41:12.122Z [WARN]  Environment variable JWT_SECRET is undefined
2026-12-19T08:41:15.209Z [ERROR] MongooseServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017
    at _handleConnectionErrors (/app/node_modules/mongoose/lib/connection.js:897:11)
    at NativeConnection.openUri (/app/node_modules/mongoose/lib/connection.js:848:11)
    at async connectDatabase (/app/src/config/db.js:14:5)
2026-12-19T08:41:15.211Z [ERROR] UnhandledPromiseRejection: TypeError: Cannot read properties of undefined (reading 'length')
    at validateAuthConfig (/app/src/middleware/auth.js:22:28)
    at startServer (/app/src/server.js:31:3)
2026-12-19T08:41:15.215Z [FATAL] Error: listen EADDRINUSE: address already in use :::3000
    at Server.setupListenHandle [as _listen2] (node:net:1908:16)
    at listenInCluster (node:net:1965:12)
npm error Lifecycle script 'start' failed with error:
npm error   code 1
npm error   path /app
kubectl describe pod payments-api-7c9f8b6d4-xk2pq -> Last State: Terminated (Reason: Error, Exit Code: 1) | Status: CrashLoopBackOff (Restarts: 6)`,
  },
];
```

---

## 5. Frontend UI, Diff Engine & Past Incidents Specification

### 5.1 Frontend Configuration Files

**`frontend/package.json` dependencies:**
- Dependencies: `react`, `react-dom`, `lucide-react`
- DevDependencies: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`

**`frontend/vite.config.js`:**
```javascript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
```

**`frontend/src/index.css`:**
```css
@import "tailwindcss";

@layer base {
  body {
    background-color: #020617;
    color: #f1f5f9;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, sans-serif;
  }

  code,
  pre,
  textarea {
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco,
      Consolas, monospace;
  }
}
```

**`amplify.yml` (repo root, for AWS Amplify Hosting):**
```yaml
version: 1
applications:
  - appRoot: frontend
    frontend:
      phases:
        preBuild:
          commands:
            - npm ci
        build:
          commands:
            - npm run build
      artifacts:
        baseDirectory: dist
        files:
          - "**/*"
      cache:
        paths:
          - node_modules/**/*
```

### 5.2 API Client (`frontend/src/api/opspatchApi.js`)

```javascript
const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export async function analyzeConfig({ filename, inputType, content }) {
  if (!API_BASE_URL) {
    throw new Error(
      "VITE_API_URL is not configured. Add it to frontend/.env or AWS Amplify environment variables."
    );
  }

  const response = await fetch(`${API_BASE_URL}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, inputType, content }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Request failed with HTTP ${response.status}`
    );
  }
  return data;
}

export async function fetchIncidents(limit = 25) {
  if (!API_BASE_URL) {
    throw new Error("VITE_API_URL is not configured.");
  }

  const response = await fetch(`${API_BASE_URL}/incidents?limit=${limit}`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Failed to load incidents (HTTP ${response.status})`
    );
  }
  return Array.isArray(data.incidents) ? data.incidents : [];
}
```

### 5.3 Side-by-Side Line Diff Utility (`frontend/src/utils/lineDiff.js`)

Computes an aligned side-by-side diff (LCS algorithm) so `SideBySideDiffViewer.jsx` highlights deleted/broken lines in rose on the left and added/patched lines in emerald on the right without external dependencies:

```javascript
export function computeSideBySideDiff(originalText = "", patchedText = "") {
  const leftLines = String(originalText).split(/\r?\n/);
  const rightLines = String(patchedText).split(/\r?\n/);
  const m = leftLines.length;
  const n = rightLines.length;

  // Build LCS DP table
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (leftLines[i] === rightLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const rows = [];
  let i = 0;
  let j = 0;
  let leftNum = 1;
  let rightNum = 1;

  while (i < m && j < n) {
    if (leftLines[i] === rightLines[j]) {
      rows.push({
        type: "equal",
        leftNum: leftNum++,
        leftText: leftLines[i],
        rightNum: rightNum++,
        rightText: rightLines[j],
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({
        type: "removed",
        leftNum: leftNum++,
        leftText: leftLines[i],
        rightNum: null,
        rightText: "",
      });
      i++;
    } else {
      rows.push({
        type: "added",
        leftNum: null,
        leftText: "",
        rightNum: rightNum++,
        rightText: rightLines[j],
      });
      j++;
    }
  }

  while (i < m) {
    rows.push({
      type: "removed",
      leftNum: leftNum++,
      leftText: leftLines[i++],
      rightNum: null,
      rightText: "",
    });
  }

  while (j < n) {
    rows.push({
      type: "added",
      leftNum: null,
      leftText: "",
      rightNum: rightNum++,
      rightText: rightLines[j++],
    });
  }

  return rows;
}
```

### 5.4 Component Layout & Behavior Specifications

1. **`Header.jsx`**
   - Sticky top bar (`border-b border-slate-800 bg-slate-950/90 backdrop-blur`).
   - Left: `Terminal` / `ShieldAlert` Lucide icon inside a cyan glow square + **OpsPatch** title + subtitle `"Serverless DevOps Triage Agent"`.
   - Center (hidden on mobile, visible on `lg:`): Compact AWS pipeline status badges (`S3` · `Lambda` · `Bedrock` · `DynamoDB`).
   - Right: **"Past Incidents"** button with `History` icon and a live count pill showing `incidents.length`. Clicking opens `PastIncidentsDrawer`.

2. **`SampleButtons.jsx`**
   - 3-column responsive grid (`grid-cols-1 md:grid-cols-3 gap-3`) directly above the editor.
   - Renders `BROKEN_SAMPLES`. Each card displays its badge (`Docker`, `Kubernetes`, `Crash Log`), bold label, and 1-line description.
   - Clicking a preset populates `filename`, `inputType`, and `content` immediately, highlights the active preset card with `border-cyan-500/60 bg-cyan-500/10`, and scrolls smoothly to the editor.

3. **`ConfigInputPanel.jsx`**
   - Top toolbar inside the card:
     - Filename text input (`value={filename}`, placeholder `"Dockerfile, deployment.yaml, or crash.log"`).
     - Hidden `<input type="file" accept=".yaml,.yml,.log,.txt,.json,.env,.conf,Dockerfile" />` triggered by an **"Upload File"** button (`Upload` icon) that reads the file via `FileReader` and sets both `filename` and `content`.
     - **"Clear"** button (`Trash2` icon) to reset editor and current report.
   - Monospace `<textarea>` (`min-h-[240px] w-full resize-y bg-[#0B1120] p-4 font-mono text-sm text-slate-100`) with character counter (`content.length / 50,000`).
   - Bottom action bar:
     - Primary button: **"Run AWS Triage"** (`Sparkles` or `Zap` icon). Disabled while `isLoading` or `!content.trim()`.
     - While `isLoading === true`, show a live animated pipeline stepper banner: `Uploading to S3 → Invoking Amazon Bedrock → Saving to DynamoDB...`.

4. **`TriageReportHeader.jsx`**
   - Appears when `activeReport` is non-null.
   - Left: Large uppercase **Severity Badge** (`CRITICAL` in rose, `WARNING` in amber, `INFO` in sky) + `inputType` badge + bold `summary` headline.
   - Bottom metadata strip (monospace `text-xs text-slate-400`, ideal for judge proof):
     - `Incident ID: <incidentId>`
     - `S3 Archive: <s3Key>`
     - `Model: <modelUsed>`
     - `Timestamp: <formatted local time>`

5. **`BugBreakdownList.jsx`**
   - Section title: `"Root-Cause Breakdown"` with bug count badge.
   - Renders `activeReport.bugs` as stacked cards (`bg-slate-900 border border-slate-800 rounded-lg p-4`):
     - Left pill: `Line {bug.line}` in monospace cyan badge.
     - Top line: **Issue** text in `text-slate-100 font-medium`.
     - Bottom callout: `Fix:` prefix in `text-emerald-400 font-semibold` followed by `bug.fix` in `text-slate-300`.

6. **`SideBySideDiffViewer.jsx`**
   - Header bar:
     - Left: `"Side-by-Side Patch Diff"` with stats pill (`-X removed`, `+Y added`).
     - Right: **One-Click Copy Patched Config** button (`Copy` → `Check` icon, toggles label to `"Copied!"` for 2 seconds using `navigator.clipboard.writeText(activeReport.patched_config)`).
   - Two-column synchronized table (`grid-cols-1 lg:grid-cols-2`) on desktop, stacking cleanly on mobile:
     - Left header: `Original ({activeReport.filename})`
     - Right header: `Patched Config (Ready to Deploy)`
     - Renders rows from `computeSideBySideDiff(activeReport.original_config, activeReport.patched_config)` with right-aligned muted line numbers and color-coded backgrounds (`rose` for removed, `emerald` for added).

7. **`VerificationCommandBox.jsx`**
   - Dark terminal card (`bg-[#0B1120] border border-emerald-500/30 rounded-xl p-4`).
   - Header: `"CLI Verification Command"` with `Terminal` icon + **One-Click Copy Command** button (`Copy` → `Check`).
   - Monospace command block prefixed with `$ ` displaying `activeReport.cli_verification_command`.

8. **`PastIncidentsDrawer.jsx`**
   - Fixed right slide-over panel (`fixed inset-y-0 right-0 z-50 w-full max-w-md bg-slate-950 border-l border-slate-800 shadow-2xl`) with a clickable dark backdrop (`bg-black/60 backdrop-blur-xs`).
   - Header: `"Past Incidents (DynamoDB)"` + **Refresh** button (`RefreshCw` icon, spins while fetching) + **Close** button (`X` icon).
   - Loads automatically on `App.jsx` mount via `GET /incidents`, and prepends newly created reports immediately after `POST /analyze` succeeds.
   - Each list item displays:
     - Severity pill (`critical` / `warning` / `info`)
     - `filename` (monospace bold)
     - Relative/formatted `timestamp`
     - 2-line truncated `summary`
     - Subtle `s3Key` tag
   - Clicking any incident sets `activeReport` to that stored record, populates the editor with `incident.original_config` and `incident.filename`, and closes the drawer—zero extra Bedrock calls required.
   - Empty state: `"No incidents recorded yet. Click a sample preset and run your first AWS triage."`

---

## 6. Phased Execution Checklist

Execute these phases strictly in order. Do not advance to the next phase until every checkbox in the current phase passes.

### Phase 1: Repo & Frontend Setup
- [ ] Initialize a brand-new public GitHub repository (`opspatch-aws`) and create `.gitignore` ignoring `node_modules/`, `frontend/dist/`, `frontend/.env`, `.aws-sam/`, and `backend/*.zip`.
- [ ] Add `GEMINI.md`, `IMPLEMENTATION_PLAN.md`, and `amplify.yml` to the repository root.
- [ ] Scaffold Vite + React inside `frontend/` (`npm create vite@latest frontend -- --template react`).
- [ ] Install frontend packages inside `frontend/`: `npm install lucide-react` and `npm install -D tailwindcss @tailwindcss/vite`.
- [ ] Configure `frontend/vite.config.js` with `@tailwindcss/vite` and update `frontend/src/index.css` with `@import "tailwindcss";`.
- [ ] Create `frontend/.env.example` with `VITE_API_URL=https://YOUR_API_ID.execute-api.ap-south-1.amazonaws.com`.
- [ ] Verify `npm run dev` and `npm run build` succeed cleanly inside `frontend/` with zero errors.

### Phase 2: AWS Infrastructure & IAM Policy
- [ ] Confirm AWS CLI identity (`aws sts get-caller-identity`) and select one target region (`ap-south-1` or `us-east-1`).
- [ ] Create a `$5` cost alert in **AWS Billing → Budgets** on the AWS account.
- [ ] Create `backend/package.json`, `backend/iam/lambda-trust-policy.json`, `backend/iam/lambda-execution-policy.json`, `backend/template.yaml`, and `backend/deploy.sh`.
- [ ] Verify Amazon Bedrock access to `apac.amazon.nova-lite-v1:0` (or `us.amazon.nova-lite-v1:0` in `us-east-1`) in the selected region.
- [ ] Provision S3 bucket (`opspatch-uploads-<ACCOUNT_ID>-<REGION>` with Block All Public Access), DynamoDB table (`TriageIncidents` with Partition Key `incidentId`), and least-privilege IAM role (`opspatch-lambda-role-<REGION>`).

### Phase 3: Lambda Handlers & Bedrock Integration
- [ ] Implement `backend/shared/cors.mjs` with standardized CORS headers and `OPTIONS` preflight helper.
- [ ] Implement `backend/shared/bedrock.mjs` with `OPSPATCH_SYSTEM_PROMPT`, Amazon Nova Lite primary invocation, Claude Haiku 4.5 automatic fallback, and safe JSON parsing/normalization.
- [ ] Implement `backend/triage-handler/index.mjs` (`POST /analyze`: validate input → S3 `PutObject` to `uploads/<incidentId>.txt` → Bedrock Converse → DynamoDB `PutCommand` → return canonical JSON).
- [ ] Implement `backend/history-handler/index.mjs` (`GET /incidents`: DynamoDB `ScanCommand` → sort newest-first by `timestamp` → return `{ count, incidents }`).
- [ ] Deploy both `nodejs22.x` Lambdas and API Gateway HTTP API (`POST /analyze`, `GET /incidents`, CORS enabled) via `sam build && sam deploy --guided` or `cd backend && ./deploy.sh ap-south-1`.
- [ ] Copy the outputted `ApiInvokeUrl` into `frontend/.env` as `VITE_API_URL`.

### Phase 4: Frontend UI, Diff View & Incident History
- [ ] Implement `frontend/src/data/brokenSamples.js` with all 3 complete broken samples (Dockerfile, Kubernetes YAML, Node.js CrashLoopBackOff log).
- [ ] Implement `frontend/src/api/opspatchApi.js` (`analyzeConfig` and `fetchIncidents`) and `frontend/src/utils/lineDiff.js` (`computeSideBySideDiff`).
- [ ] Build `Header.jsx`, `SampleButtons.jsx`, and `ConfigInputPanel.jsx` (including file upload and animated AWS pipeline loading state).
- [ ] Build `TriageReportHeader.jsx`, `BugBreakdownList.jsx`, `SideBySideDiffViewer.jsx` (with one-click copy patched config), and `VerificationCommandBox.jsx` (with one-click copy CLI command).
- [ ] Build `PastIncidentsDrawer.jsx` wired to `GET /incidents` with refresh, empty state, and click-to-load historical reports.
- [ ] Wire everything inside `frontend/src/App.jsx`, test all 3 broken presets locally via `npm run dev`, and verify responsive layout with zero console errors or CORS warnings.

### Phase 5: End-to-End `curl` & Live Deployment Verification
- [ ] Test `POST /analyze` directly against live API Gateway using `curl`:
  ```bash
  curl -s -X POST "$VITE_API_URL/analyze" \
    -H "Content-Type: application/json" \
    -d '{"filename":"Dockerfile","inputType":"dockerfile","content":"FROM node:latest\nWORKDIR /app\nCOPY . .\nRUN npm install\nEXPOSE 8080\nCMD [\x27node\x27,\x27server.js\x27]"}' | jq .
  ```
- [ ] Verify the response returns HTTP `200` with `incidentId`, `timestamp`, `severity`, `summary`, `bugs`, `original_config`, `patched_config`, `cli_verification_command`, and `s3Key`.
- [ ] Test `GET /incidents` using `curl` and confirm the newly created incident appears first:
  ```bash
  curl -s "$VITE_API_URL/incidents?limit=5" | jq .
  ```
- [ ] Open the AWS Console and verify all 3 live demo artifacts:
  - Raw text file exists in S3 under `uploads/<incidentId>.txt`.
  - Structured JSON item exists in DynamoDB table `TriageIncidents`.
  - `TRIAGE_COMPLETED` log entry exists in CloudWatch Log Group `/aws/lambda/opspatch-triage-handler`.
- [ ] Push final code to GitHub `main` and connect the repo to **AWS Amplify Hosting** (monorepo app root: `frontend`, environment variable: `VITE_API_URL`).
- [ ] Open the live `https://<branch>.<appId>.amplifyapp.com` URL in an **incognito browser** and run all 3 sample buttons + Past Incidents drawer end-to-end.
- [ ] Update `README.md` with architecture diagram, live URL, setup instructions, and explicit **AI Tools & Open-Source Libraries Used** disclosure.
- [ ] Record the under-3-minute YouTube demo showing the live Amplify app + S3/DynamoDB/CloudWatch AWS Console proof, verify the YouTube URL opens in a signed-out browser, and submit before midnight IST on Sunday, December 20, 2026.
