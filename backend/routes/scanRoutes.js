
const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const db = require("../config/db");

const delay = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

router.post("/", async (req, res) => {

  // Identify logged-in user
  let loggedInUserId = null;

  const authHeader = req.headers.authorization;

  console.log("Authorization header received:", !!authHeader);

  if (authHeader && authHeader.startsWith("Bearer ")) {
    try {
      const token = authHeader.split(" ")[1];

      const decoded = jwt.verify(
        token,
        "threatlens_secret_key"
      );

      loggedInUserId = decoded.id;

      console.log("Logged-in scan user ID:", loggedInUserId);

    } catch (error) {
      console.error("Token verification error:", error.message);

      return res.status(401).json({
        status: "Authentication Error",
        message: "Your login session has expired. Please log in again."
      });
    }
  }

  if (!loggedInUserId) {
    console.log("Guest scan: No login token received.");
  }

  const { url } = req.body || {};

  if (typeof url !== "string" || !url.trim()) {
    return res.status(400).json({
      status: "Invalid URL",
      message: "Please enter a website URL.",
      findings: []
    });
  }

  // Validate and normalize URL
  let parsedUrl;

  try {
    const input = url.trim();

    const normalizedUrl = /^https?:\/\//i.test(input)
      ? input
      : `https://${input}`;

    parsedUrl = new URL(normalizedUrl);

    if (
      !["http:", "https:"].includes(parsedUrl.protocol) ||
      !parsedUrl.hostname.includes(".") ||
      parsedUrl.hostname.includes(" ") ||
      parsedUrl.username ||
      parsedUrl.password
    ) {
      throw new Error("Invalid URL");
    }

  } catch {
    return res.status(400).json({
      status: "Invalid URL",
      message: "Please enter a valid website URL, such as https://www.google.com/",
      findings: []
    });
  }

  const fullUrl = parsedUrl.href;
  const apiKey = process.env.VIRUSTOTAL_API_KEY;
  const findings = [];
  const checksPerformed = ["URL validation"];

  if (!apiKey) {
    return res.status(500).json({
      scannedUrl: fullUrl,
      status: "Scanner Configuration Error",
      message: "VirusTotal API key is missing from backend configuration.",
      findings,
      checksPerformed,
      scanType: "Fresh URL analysis"
    });
  }

  const headers = {
    "x-apikey": apiKey
  };

  try {

    // Submit URL to VirusTotal
    const submitResponse = await fetch(
      "https://www.virustotal.com/api/v3/urls",
      {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          url: fullUrl
        }),
        signal: AbortSignal.timeout(15000)
      }
    );

    if (
      submitResponse.status === 401 ||
      submitResponse.status === 403
    ) {
      return res.status(502).json({
        scannedUrl: fullUrl,
        status: "Reputation Check Unavailable",
        message: "VirusTotal rejected the API request. Check your API key and API permissions.",
        findings,
        checksPerformed,
        scanType: "Fresh URL analysis"
      });
    }

    if (submitResponse.status === 429) {
      return res.status(503).json({
        scannedUrl: fullUrl,
        status: "Rate Limit Reached",
        message: "VirusTotal's API rate limit was reached. Try again later.",
        findings,
        checksPerformed,
        scanType: "Fresh URL analysis"
      });
    }

    if (!submitResponse.ok) {
      throw new Error(
        `URL submission failed with HTTP ${submitResponse.status}`
      );
    }

    const submitData = await submitResponse.json();
    const analysisId = submitData.data?.id;

    if (!analysisId) {
      throw new Error("VirusTotal did not return an analysis ID.");
    }

    checksPerformed.push("URL submitted to VirusTotal");

    // Wait for analysis to complete
    let stats = null;
    let completed = false;

    for (let attempt = 0; attempt < 10; attempt++) {

      await delay(3000);

      const analysisResponse = await fetch(
        `https://www.virustotal.com/api/v3/analyses/${encodeURIComponent(analysisId)}`,
        {
          headers,
          signal: AbortSignal.timeout(10000)
        }
      );

      if (analysisResponse.status === 429) {
        return res.status(503).json({
          scannedUrl: fullUrl,
          status: "Rate Limit Reached",
          message: "VirusTotal limited analysis requests. Please try again later.",
          findings,
          checksPerformed,
          scanType: "Fresh URL analysis"
        });
      }

      if (!analysisResponse.ok) {
        throw new Error(
          `Analysis request failed with HTTP ${analysisResponse.status}`
        );
      }

      const analysisData = await analysisResponse.json();
      const attributes = analysisData.data?.attributes;

      if (attributes?.status === "completed" && attributes.stats) {
        stats = attributes.stats;
        completed = true;
        break;
      }
    }

    checksPerformed.push("Security-engine analysis checked");

    if (!completed || !stats) {
      return res.status(202).json({
        scannedUrl: fullUrl,
        status: "Analysis In Progress",
        message: "VirusTotal accepted the URL, but the analysis has not completed yet. Please try again later.",
        findings,
        checksPerformed,
        scanType: "Fresh URL analysis"
      });
    }

    // Read scan results
    const malicious = Number(stats.malicious) || 0;
    const suspicious = Number(stats.suspicious) || 0;
    const harmless = Number(stats.harmless) || 0;
    const undetected = Number(stats.undetected) || 0;

    if (malicious > 0) {
      findings.push(
        `${malicious} security engine(s) flagged this URL as malicious.`
      );
    }

    if (suspicious > 0) {
      findings.push(
        `${suspicious} security engine(s) flagged this URL as suspicious.`
      );
    }

    let status;
    let message;

    if (malicious > 0) {
      status = "Malicious";
      message =
        "Security engines reported malicious detections. Avoid visiting this URL.";
    } else if (suspicious > 0) {
      status = "Suspicious";
      message =
        "Security engines reported suspicious detections. Verify this URL before visiting.";
    } else {
      status = "No Malicious Detections";
      message =
        "No malicious detections were reported in this analysis. This does not guarantee the website is safe.";
    }

    // Save completed scan for logged-in users
    if (loggedInUserId) {

      console.log("Attempting to save scan history...");

      try {
        const [insertResult] = await db.promise().query(
          `INSERT INTO scan_history
          (user_id, scanned_url, status, malicious, suspicious, harmless, undetected)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            loggedInUserId,
            fullUrl,
            status,
            malicious,
            suspicious,
            harmless,
            undetected
          ]
        );

        console.log(
          "Scan history saved successfully! Record ID:",
          insertResult.insertId
        );

      } catch (dbError) {
        console.error(
          "Scan history save error:",
          dbError.message
        );
      }

    } else {
      console.log("Scan not saved because user is not logged in.");
    }

    // Return scan results
    return res.json({
      scannedUrl: fullUrl,
      status,
      message,
      findings,
      checksPerformed,
      scanType: "Fresh URL analysis",
      reputation: {
        malicious,
        suspicious,
        harmless,
        undetected
      }
    });

  } catch (error) {

    console.error("ThreatLens scan error:", error.message);

    return res.status(502).json({
      scannedUrl: fullUrl,
      status: "Analysis Unavailable",
      message:
        "ThreatLens could not complete the VirusTotal analysis. The website's safety has not been confirmed.",
      findings,
      checksPerformed,
      scanType: "Fresh URL analysis"
    });
  }
});

module.exports = router;
