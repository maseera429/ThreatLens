
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const db = require("./config/db");

const scanRoutes = require("./routes/scanRoutes");
const authRoutes = require("./routes/authRoutes");
const historyRoutes = require("./routes/historyRoutes");

const app = express();

app.use(cors());
app.use(express.json());

// Serve uploaded profile photos
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/api/auth", authRoutes);
app.use("/api/scan", scanRoutes);
app.use("/api/history", historyRoutes);

app.get("/", (req, res) => {
  res.json({
    message: "ThreatLens Backend is running 🚀"
  });
});

const PORT = 5000;

db.getConnection((err, connection) => {
  if (err) {
    console.error("❌ Unable to connect to MySQL:", err.message);
    return;
  }

  connection.release();

  app.listen(PORT, () => {
    console.log(`🚀 ThreatLens server running on http://localhost:${PORT}`);
    console.log("✅ MySQL database is ready!");
  });
});
