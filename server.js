/**
 * Impact Animator Export Relay
 * Node.js 18+ / 20+ / 22+
 *
 * This tiny service replaces the Roblox Open Cloud API-key setup.
 *
 * Endpoints:
 *   POST /api/impact-animator/export
 *   GET  /api/impact-animator/export/:code
 *   GET  /health
 *
 * Behavior:
 * - Generates short IMPXXXXXXXX codes.
 * - Stores payload in memory.
 * - Expires payload after 10 minutes.
 * - Deletes a code after successful redemption.
 *
 * IMPORTANT:
 * Memory storage is perfect for testing, but restarting the Node process
 * invalidates all outstanding codes. If you want codes to survive process
 * restarts, swap the Map() for Redis / Upstash / a database.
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

function newUniqueCode() {
  for (let i = 0; i < 30; i++) {
    const code = randomCode();

    if (!exportsByCode.has(code)) {
      return code;
    }
  }

  throw new Error("Could not generate a unique export code.");
}

function cleanupExpired() {
  const now = Date.now();

  for (const [code, entry] of exportsByCode) {
    if (entry.expiresAtMs <= now) {
      exportsByCode.delete(code);
    }
  }
}

setInterval(cleanupExpired, 60_000).unref();

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "impact-animator-export",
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

  const code = newUniqueCode();
  const createdAtMs = Date.now();
  const expiresAtMs = createdAtMs + TTL_MS;

  exportsByCode.set(code, {
    payload: {
      ...payload,
      code,
      createdAt: Math.floor(createdAtMs / 1000),
      expiresAt: Math.floor(expiresAtMs / 1000),
    },
    expiresAtMs,
  });

  return res.json({
    ok: true,
    code,
    expiresIn: 600,
    expiresAt: Math.floor(expiresAtMs / 1000),
  });
});

app.get("/api/impact-animator/export/:code", (req, res) => {
  cleanupExpired();

  const code = String(req.params.code || "").trim().toUpperCase();

  if (!/^IMP[A-Z0-9]{8}$/.test(code)) {
    return res.status(400).json({
      ok: false,
      error: "INVALID_CODE",
    });
  }

  const entry = exportsByCode.get(code);

  if (!entry) {
    return res.status(404).json({
      ok: false,
      error: "CODE_NOT_FOUND_OR_EXPIRED",
    });
  }

  // One-time redemption. Remove this line if you want codes reusable
  // during their 10-minute lifetime.
  exportsByCode.delete(code);

  return res.json({
    ok: true,
    export: entry.payload,
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`[Impact Animator Export Relay] listening on port ${PORT}`);
});
