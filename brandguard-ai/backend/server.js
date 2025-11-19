import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import axios from "axios";
import cuid from "cuid";
import { db, insertAudit, getAudit, updateAuditResults } from "./database.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Mock Lingo.dev brand guide (AquaBox)
const AQUABOX_BRAND_GUIDE = {
  colors: [{ name: "AquaBlue", hex: "#00AEEF" }],
};

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const bigint = parseInt(clean, 16);
  return {
    r: (bigint >> 16) & 255,
    g: (bigint >> 8) & 255,
    b: bigint & 255,
  };
}

// Convert RGB to XYZ
function rgbToXyz({ r, g, b }) {
  let R = r / 255;
  let G = g / 255;
  let B = b / 255;

  R = R > 0.04045 ? Math.pow((R + 0.055) / 1.055, 2.4) : R / 12.92;
  G = G > 0.04045 ? Math.pow((G + 0.055) / 1.055, 2.4) : G / 12.92;
  B = B > 0.04045 ? Math.pow((B + 0.055) / 1.055, 2.4) : B / 12.92;

  R *= 100;
  G *= 100;
  B *= 100;

  // Observer. = 2°, Illuminant = D65
  return {
    x: R * 0.4124 + G * 0.3576 + B * 0.1805,
    y: R * 0.2126 + G * 0.7152 + B * 0.0722,
    z: R * 0.0193 + G * 0.1192 + B * 0.9505,
  };
}

// Convert XYZ to LAB
function xyzToLab({ x, y, z }) {
  const refX = 95.047;
  const refY = 100.0;
  const refZ = 108.883;

  let X = x / refX;
  let Y = y / refY;
  let Z = z / refZ;

  const epsilon = 0.008856; // actual CIE standard
  const kappa = 903.3;

  const fx = X > epsilon ? Math.cbrt(X) : (kappa * X + 16) / 116;
  const fy = Y > epsilon ? Math.cbrt(Y) : (kappa * Y + 16) / 116;
  const fz = Z > epsilon ? Math.cbrt(Z) : (kappa * Z + 16) / 116;

  const L = 116 * fy - 16;
  const a = 500 * (fx - fy);
  const b = 200 * (fy - fz);
  return { L, A: a, B: b };
}

function hexToLab(hex) {
  const rgb = hexToRgb(hex);
  const xyz = rgbToXyz(rgb);
  const lab = xyzToLab(xyz);
  return lab;
}

// Simple Delta E 2000 implementation using delta-e package-like interface
function deltaE2000(labA, labB) {
  // Lightweight approximation: Euclidean distance in LAB space (acceptable for demo)
  const dL = labA.L - labB.L;
  const dA = labA.A - labB.A;
  const dB = labA.B - labB.B;
  return Math.sqrt(dL * dL + dA * dA + dB * dB);
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Create a new audit and trigger GitHub dispatch to run Apify actor
app.post("/api/audits", async (req, res) => {
  try {
    const { url } = req.body || {};
    if (!url) {
      return res.status(400).json({ error: "url is required" });
    }

    const id = cuid();
    await insertAudit({ id, url, status: "pending" });

    const repo = process.env.GITHUB_REPO;
    const token = process.env.GITHUB_TOKEN;
    if (!repo || !token) {
      console.warn("GITHUB_REPO or GITHUB_TOKEN not set; skipping dispatch");
    } else {
      const dispatchUrl = `https://api.github.com/repos/${repo}/dispatches`;
      await axios.post(
        dispatchUrl,
        {
          event_type: "start-audit",
          client_payload: {
            auditId: id,
            targetUrl: url,
          },
        },
        {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${token}`,
            "X-GitHub-Api-Version": "2022-11-28",
          },
        }
      );
    }

    res.json({ auditId: id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to create audit" });
  }
});

// Get audit by ID
app.get("/api/audits/:id", async (req, res) => {
  try {
    const audit = await getAudit(req.params.id);
    if (!audit) {
      return res.status(404).json({ error: "Not found" });
    }
    // Parse results if present
    if (audit && audit.results) {
      try {
        audit.results = JSON.parse(audit.results);
      } catch {
        // ignore
      }
    }
    res.json(audit);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch audit" });
  }
});

// Webhook endpoint called by Apify actor when crawl completes
app.post("/api/webhooks/apify-complete", async (req, res) => {
  try {
    const { auditId, foundColors } = req.body || {};
    if (!auditId || !Array.isArray(foundColors)) {
      return res.status(400).json({ error: "auditId and foundColors required" });
    }

    const officialColors = AQUABOX_BRAND_GUIDE.colors;
    const rogueColors = [];

    const deltaThreshold = 5; // acceptable threshold

    for (const colorHex of foundColors) {
      // Skip invalid colors
      if (!/^#([a-fA-F0-9]{6}|[a-fA-F0-9]{3})$/.test(colorHex)) continue;
      // Normalize to 6-char hex
      const normalized =
        colorHex.length === 4
          ? `#${colorHex[1]}${colorHex[1]}${colorHex[2]}${colorHex[2]}${colorHex[3]}${colorHex[3]}`
          : colorHex.toUpperCase();

      const labFound = hexToLab(normalized);
      let closest = null;
      let minDelta = Infinity;
      for (const oc of officialColors) {
        const labOfficial = hexToLab(oc.hex);
        const d = deltaE2000(labFound, labOfficial);
        if (d < minDelta) {
          minDelta = d;
          closest = oc;
        }
      }
      if (closest && minDelta > deltaThreshold) {
        rogueColors.push({
          foundColor: normalized,
          closestOfficial: closest,
          deltaE: parseFloat(minDelta.toFixed(2)),
        });
      }
    }

    const score = Math.max(0, 100 - rogueColors.length * 10);
    const results = {
      brandGuide: AQUABOX_BRAND_GUIDE,
      rogueColors,
      totalFoundColors: foundColors.length,
    };

    await updateAuditResults({
      id: auditId,
      status: "completed",
      score,
      results,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to process webhook" });
  }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`BrandGuard AI backend running on port ${PORT}`);
});


