/**
 * Impact Animator Export Relay v1.1.0
 *
 * Changes from the first relay:
 * - Adds a homepage so opening the Render URL looks intentional.
 * - Codes remain reusable UNTIL their 10-minute expiration.
 *   This makes Studio testing much less frustrating.
 * - More descriptive 404 response.
 * - /health still shows activeCodes.
 *
 * Replace your old server.js with this file and redeploy Render.
 */

const express = require("express");
const crypto = require("crypto");

const app = express();

const PORT = Number(process.env.PORT || 3000);
const TTL_MS = 10 * 60 * 1000;
const MAX_JSON_BYTES = 2 * 1024 * 1024;

app.use(express.json({ limit: MAX_JSON_BYTES }));

const exportsByCode = new Map();

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";

  for (let i = 0; i < 8; i++) {
    suffix += alphabet[crypto.randomInt(0, alphabet.length)];
  }

  return `IMP${suffix}`;
}

function uniqueCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const code = randomCode();

    if (!exportsByCode.has(code)) {
      return code;
    }
  }

  throw new Error("Unable to create a unique IMP code.");
}

function cleanupExpired() {
  const now = Date.now();

  for (const [code, entry] of exportsByCode) {
    if (entry.expiresAtMs <= now) {
      exportsByCode.delete(code);
    }
  }
}

setInterval(cleanupExpired, 30_000).unref();

app.get("/", (_req, res) => {
  res
    .status(200)
    .type("text/plain")
    .send(
      "Impact Animator Export Relay is online.\n" +
      "Use /health to view relay status."
    );
});

app.get("/health", (_req, res) => {
  cleanupExpired();

  res.json({
    ok: true,
    service: "impact-animator-export",
    version: "1.1.0",
    activeCodes: exportsByCode.size,
  });
});

app.post("/api/impact-animator/export", (req, res) => {
  cleanupExpired();

  const payload = req.body;

  if (!payload || payload.schema !== "ImpactAnimatorExport") {
    return res.status(400).json({
      ok: false,
      error: "INVALID_EXPORT_PAYLOAD",
    });
  }

  const code = uniqueCode();
  const createdAtMs = Date.now();
  const expiresAtMs = createdAtMs + TTL_MS;

  const storedPayload = {
    ...payload,
    code,
    createdAt: Math.floor(createdAtMs / 1000),
    expiresAt: Math.floor(expiresAtMs / 1000),
  };

  exportsByCode.set(code, {
    payload: storedPayload,
    expiresAtMs,
  });

  console.log(
    `[Impact Animator] Created ${code} ` +
    `(active=${exportsByCode.size})`
  );

  return res.json({
    ok: true,
    code,
    expiresIn: 600,
    expiresAt: Math.floor(expiresAtMs / 1000),
  });
});

app.get("/api/impact-animator/export/:code", (req, res) => {
  cleanupExpired();

  const code = String(req.params.code || "")
    .trim()
    .toUpperCase();

  if (!/^IMP[A-Z0-9]{8}$/.test(code)) {
    return res.status(400).json({
      ok: false,
      error: "INVALID_CODE_FORMAT",
      message: "Impact Animator codes use IMP followed by 8 characters.",
    });
  }

  const entry = exportsByCode.get(code);

  if (!entry) {
    return res.status(404).json({
      ok: false,
      error: "CODE_NOT_FOUND_OR_EXPIRED",
      message:
        "This code is not on this relay. It may have expired, " +
        "the relay may have restarted, or the game may have generated " +
        "the code using an older exporter.",
    });
  }

  return res.json({
    ok: true,
    expiresAt: Math.floor(entry.expiresAtMs / 1000),
    export: entry.payload,
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `[Impact Animator Export Relay v1.1.0] listening on port ${PORT}`
  );
});
