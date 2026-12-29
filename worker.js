
function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    }
  });
}

function getDeviceInfo(userAgent) {
  const ua = userAgent.toLowerCase();

  let device = "Desktop";
  let os = "Unknown";
  let browser = "Unknown";

  if (ua.includes("android")) {
    device = ua.includes("mobile")
      ? "Android Mobile"
      : "Android Tablet";
    os = "Android";
  } else if (/iphone|ipad|ipod/.test(ua)) {
    device = ua.includes("ipad") ? "iPad" : "iPhone";
    os = "iOS";
  } else if (ua.includes("windows")) {
    os = "Windows";
  } else if (/macintosh|mac os/.test(ua)) {
    os = "macOS";
  } else if (ua.includes("linux")) {
    os = "Linux";
  }

  if (ua.includes("edg/")) {
    browser = "Edge";
  } else if (/opr\/|opera/.test(ua)) {
    browser = "Opera";
  } else if (ua.includes("firefox/")) {
    browser = "Firefox";
  } else if (/chrome\/|crios\//.test(ua)) {
    browser = "Chrome";
  } else if (ua.includes("safari/")) {
    browser = "Safari";
  }

  return { device, os, browser };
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

    if (
      url.pathname === "/api/location" &&
      request.method === "POST"
    ) {
      try {
        const body = await request.json();

        if (body.consent !== true) {
          return json({
            success: false,
            message: "Consent required."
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
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180 ||
          accuracy < 0
        ) {
          return json({
            success: false,
            message: "Invalid GPS coordinates."
          }, 400, origin);
        }

        const userAgent =
          String(body.userAgent || "").slice(0, 1000);

        const device = getDeviceInfo(userAgent);
        const cf = request.cf || {};

        const ipAddress =
          request.headers.get("CF-Connecting-IP") || null;

        await env.DB.prepare(`
          INSERT INTO location_records (
            latitude,
            longitude,
            accuracy,
            consent,
            source,
            created_at,
            ip_address,
            ip_country,
            ip_region,
            ip_city,
            device_type,
            operating_system,
            browser
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          latitude,
          longitude,
          accuracy,
          1,
          "image-download",
          new Date().toISOString(),
          ipAddress,
          cf.country || null,
          cf.region || null,
          cf.city || null,
          device.device,
          device.os,
          device.browser
        ).run();

        return json({
          success: true,
          message: "Information saved."
        }, 200, origin);

      } catch (error) {
        console.error(error);

        return json({
          success: false,
          message: "Database error."
        }, 500, origin);
      }
    }

    return json({
      success: false,
      message: "Endpoint not found."
    }, 404, origin);
  }
};
