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
