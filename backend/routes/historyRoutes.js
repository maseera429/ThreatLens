
const express = require("express");
const router = express.Router();

const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

// Get scan history for the logged-in user
router.get("/", authMiddleware, (req, res) => {
  const userId = req.user.id;

  const sql = `
    SELECT id, scanned_url, status, malicious,
           suspicious, harmless, undetected, scanned_at
    FROM scan_history
    WHERE user_id = ?
    ORDER BY scanned_at DESC
  `;

  db.query(sql, [userId], (err, results) => {
    if (err) {
      console.error("History fetch error:", err.message);

      return res.status(500).json({
        message: "Unable to fetch scan history."
      });
    }

    res.json({
      history: results
    });
  });
});

// Delete a scan from the logged-in user's history
router.delete("/:id", authMiddleware, (req, res) => {
  const userId = req.user.id;
  const scanId = req.params.id;

  if (!/^\d+$/.test(scanId)) {
    return res.status(400).json({
      message: "Invalid scan ID."
    });
  }

  const sql = `
    DELETE FROM scan_history
    WHERE id = ? AND user_id = ?
  `;

  db.query(sql, [scanId, userId], (err, result) => {
    if (err) {
      console.error("History delete error:", err.message);

      return res.status(500).json({
        message: "Unable to delete scan."
      });
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Scan not found or already deleted."
      });
    }

    res.json({
      message: "Scan deleted successfully."
    });
  });
});

module.exports = router;
