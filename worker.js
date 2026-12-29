
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8"
};

function json(data, status = 200, origin = "") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...JSON_HEADERS,
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (origin !== env.ALLOWED_ORIGIN) {
      return Response.json(
        { success: false, message: "Origin not allowed" },
        { status: 403 }
      );
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          "Vary": "Origin"
        }
      });
    }

    const url = new URL(request.url);

    if (url.pathname === "/api/location" &&
        request.method === "POST") {
      try {
        const body = await request.json();

        if (body.consent !== true) {
          return json({
            success: false,
            message: "Location consent is required."
          }, 400, origin);
        }

        const { latitude, longitude, accuracy } = body;

        if (
          typeof latitude !== "number" ||
          typeof longitude !== "number" ||
          typeof accuracy !== "number" ||
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          !Number.isFinite(accuracy) ||
          latitude < -90 || latitude > 90 ||
          longitude < -180 || longitude > 180 ||
          accuracy < 0
        ) {
          return json({
            success: false,
            message: "Invalid GPS coordinates."
          }, 400, origin);
        }

        await env.DB.prepare(`
          INSERT INTO location_records
          (latitude, longitude, accuracy, consent, source, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(
          latitude,
          longitude,
          accuracy,
          1,
          "website",
          new Date().toISOString()
        ).run();

        return json({
          success: true,
          message: "Location saved successfully."
        }, 200, origin);

      } catch (error) {
        return json({
          success: false,
          message: "Unable to save location."
        }, 500, origin);
      }
    }

    return json({
      success: false,
      message: "API endpoint not found."
    }, 404, origin);
  }
};
