/**
 * Impact Animator Export Relay v2.0.0
 *
 * GitHub + Render deployment target.
 *
 * Stores short-lived canonical ImpactAnimatorExport payloads in memory.
 * Codes expire after 10 minutes.
 *
 * NOTE:
 * In-memory codes disappear if the Render process restarts/redeploys.
 * This is intentional for the first stable relay pass.
 */

const express = require("express");
const crypto = require("crypto");

const app = express();

const PORT = Number(process.env.PORT || 3000);
const SERVICE_VERSION = "2.0.0";
const TTL_MS = 10 * 60 * 1000;
const MAX_JSON_BYTES = 4 * 1024 * 1024;
const MAX_ACTIVE_CODES = 5000;
const MIN_SCHEMA_VERSION = 7;

app.disable("x-powered-by");
app.use(express.json({ limit: MAX_JSON_BYTES }));

const exportsByCode = new Map();

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";

  for (let index = 0; index < 8; index += 1) {
    suffix += alphabet[crypto.randomInt(0, alphabet.length)];
  }

  return `IMP${suffix}`;
}

function uniqueCode() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const code = randomCode();

    if (!exportsByCode.has(code)) {
      return code;
    }
  }

  throw new Error("Unable to allocate a unique IMP code.");
}

function cleanupExpired() {
  const now = Date.now();

  for (const [code, entry] of exportsByCode) {
    if (entry.expiresAtMs <= now) {
      exportsByCode.delete(code);
    }
  }
}

function evictOldestIfNeeded() {
  cleanupExpired();

  while (exportsByCode.size >= MAX_ACTIVE_CODES) {
    const first = exportsByCode.keys().next();

    if (first.done) {
      break;
    }

    exportsByCode.delete(first.value);
  }
}

function validPayload(payload) {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "PAYLOAD_REQUIRED" };
  }

  if (payload.schema !== "ImpactAnimatorExport") {
    return { ok: false, error: "INVALID_EXPORT_SCHEMA" };
  }

  const schemaVersion = Number(payload.schemaVersion || 0);

  if (!Number.isFinite(schemaVersion) || schemaVersion < MIN_SCHEMA_VERSION) {
    return {
      ok: false,
      error: "EXPORT_SCHEMA_TOO_OLD",
      minimumSchemaVersion: MIN_SCHEMA_VERSION,
    };
  }

  if (
    !payload.keyframeSequences ||
    typeof payload.keyframeSequences !== "object"
  ) {
    return { ok: false, error: "KEYFRAMESEQUENCES_REQUIRED" };
  }

  const sequences = Object.values(payload.keyframeSequences);
  const keyframeCount = sequences.reduce((total, sequence) => {
    if (!sequence || !Array.isArray(sequence.keyframes)) {
      return total;
    }

    return total + sequence.keyframes.length;
  }, 0);

  if (sequences.length === 0 || keyframeCount === 0) {
    return { ok: false, error: "ZERO_KEYFRAMES" };
  }

  return {
    ok: true,
    schemaVersion,
    sequenceCount: sequences.length,
    keyframeCount,
  };
}

setInterval(cleanupExpired, 30_000).unref();

app.use((req, res, next) => {
  res.setHeader("X-Impact-Animator-Relay-Version", SERVICE_VERSION);
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.get("/", (_req, res) => {
  res
    .status(200)
    .type("text/plain")
    .send(
      [
        `Impact Animator Export Relay v${SERVICE_VERSION}`,
        "Status: online",
        "Health: /health",
        "Export POST: /api/impact-animator/export",
        "Export GET: /api/impact-animator/export/:code",
      ].join("\n")
    );
});

app.get("/health", (_req, res) => {
  cleanupExpired();

  res.json({
    ok: true,
    service: "impact-animator-export",
    version: SERVICE_VERSION,
    minimumSchemaVersion: MIN_SCHEMA_VERSION,
    ttlSeconds: TTL_MS / 1000,
    activeCodes: exportsByCode.size,
    now: Math.floor(Date.now() / 1000),
  });
});

app.post("/api/impact-animator/export", (req, res) => {
  const validation = validPayload(req.body);

  if (!validation.ok) {
    return res.status(400).json(validation);
  }

  evictOldestIfNeeded();

  let code;

  try {
    code = uniqueCode();
  } catch (error) {
    return res.status(503).json({
      ok: false,
      error: "CODE_ALLOCATION_FAILED",
      message: String(error?.message || error),
    });
  }

  const createdAtMs = Date.now();
  const expiresAtMs = createdAtMs + TTL_MS;

  const storedPayload = {
    ...req.body,
    code,
    relayVersion: SERVICE_VERSION,
    createdAt: Math.floor(createdAtMs / 1000),
    expiresAt: Math.floor(expiresAtMs / 1000),
  };

  exportsByCode.set(code, {
    payload: storedPayload,
    createdAtMs,
    expiresAtMs,
  });

  console.log(
    `[Impact Animator] created ${code} ` +
      `(schema=${validation.schemaVersion}, ` +
      `sequences=${validation.sequenceCount}, ` +
      `keyframes=${validation.keyframeCount}, ` +
      `active=${exportsByCode.size})`
  );

  return res.status(201).json({
    ok: true,
    code,
    relayVersion: SERVICE_VERSION,
    expiresIn: TTL_MS / 1000,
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
        "This IMP code is not active on this relay. It may have expired, " +
        "or the Render service may have restarted/redeployed.",
    });
  }

  return res.json({
    ok: true,
    relayVersion: SERVICE_VERSION,
    expiresAt: Math.floor(entry.expiresAtMs / 1000),
    export: entry.payload,
  });
});

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      ok: false,
      error: "EXPORT_TOO_LARGE",
      maxBytes: MAX_JSON_BYTES,
    });
  }

  console.error("[Impact Animator relay error]", err);

  return res.status(500).json({
    ok: false,
    error: "INTERNAL_SERVER_ERROR",
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `[Impact Animator Export Relay v${SERVICE_VERSION}] listening on ${PORT}`
  );
});
