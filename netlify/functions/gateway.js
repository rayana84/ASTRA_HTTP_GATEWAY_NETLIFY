import { timingSafeEqual } from "node:crypto";

const CLOUD_API_URL =
  "https://astra-iot-api-g601.onrender.com/api/telemetry";

export default async (request) => {

  // Gateway health check
  if (request.method === "GET") {
    return new Response(
      "ASTRA HTTP Gateway is running.",
      { status: 200 }
    );
  }

  // Only POST is allowed for telemetry
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", {
      status: 405
    });
  }

  // Read gateway key from Netlify environment
  const expectedKey = process.env.ASTRA_GATEWAY_KEY;

  if (!expectedKey) {
    return new Response("Gateway configuration missing.", {
      status: 500
    });
  }

  // Verify API key
  const suppliedKey =
    request.headers.get("X-ASTRA-KEY") || "";

  const expectedBytes = Buffer.from(expectedKey);
  const suppliedBytes = Buffer.from(suppliedKey);

  if (
    suppliedBytes.length !== expectedBytes.length ||
    !timingSafeEqual(suppliedBytes, expectedBytes)
  ) {
    return new Response("Unauthorized", {
      status: 401
    });
  }

  // Read original telemetry JSON
  const json = await request.text();

  if (!json.trim()) {
    return new Response("Empty telemetry request.", {
      status: 400
    });
  }

  // Validate JSON without changing it
  try {
    JSON.parse(json);
  } catch {
    return new Response("Invalid JSON.", {
      status: 400
    });
  }

  // Forward telemetry to existing ASTRA Cloud API
  try {
    const response = await fetch(CLOUD_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: json,
      signal: AbortSignal.timeout(15000)
    });

    const responseBody = await response.text();

    return new Response(responseBody, {
      status: response.status,
      headers: {
        "Content-Type":
          response.headers.get("Content-Type") ||
          "application/json",
        "Cache-Control": "no-store"
      }
    });

  } catch (error) {
    return new Response(
      "Could not connect to ASTRA Cloud API.",
      { status: 502 }
    );
  }
};