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
aws s3api put-bucket-encryption --bucket "${S3_BUCKET_NAME}" \
  --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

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
