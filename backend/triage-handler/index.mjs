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
