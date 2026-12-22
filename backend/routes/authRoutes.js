
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");
const authMiddleware = require("../middleware/authMiddleware");

const multer = require("multer");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const router = express.Router();

// Profile photo upload folder
const uploadFolder = path.join(__dirname, "../uploads/profiles");

if (!fs.existsSync(uploadFolder)) {
  fs.mkdirSync(uploadFolder, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadFolder);
  },
  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();
    cb(null, crypto.randomUUID() + extension);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPG, PNG, WEBP and GIF images are allowed."));
    }
  }
});

// REGISTER
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const checkUser = "SELECT * FROM users WHERE email = ?";

    db.query(checkUser, [email], async (err, results) => {
      if (err) return res.status(500).json({ message: "Database error" });

      if (results.length > 0) {
        return res.status(409).json({ message: "Email already registered" });
      }

      try {
        const hashedPassword = await bcrypt.hash(password, 10);

        const sql = "INSERT INTO users (name, email, password) VALUES (?, ?, ?)";

        db.query(sql, [name, email, hashedPassword], (err, result) => {
          if (err) return res.status(500).json({ message: "Registration failed" });

          res.status(201).json({
            message: "User registered successfully",
            userId: result.insertId
          });
        });
      } catch (error) {
        res.status(500).json({ message: "Server error" });
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const sql = "SELECT * FROM users WHERE email = ?";

    db.query(sql, [email], async (err, results) => {
      if (err) return res.status(500).json({ message: "Database error" });

      if (results.length === 0) {
        return res.status(401).json({ message: "Invalid email or password" });
      }

      try {
        const user = results[0];
        const passwordMatch = await bcrypt.compare(password, user.password);

        if (!passwordMatch) {
          return res.status(401).json({ message: "Invalid email or password" });
        }

        const token = jwt.sign(
          { id: user.id, email: user.email },
          "threatlens_secret_key",
          { expiresIn: "1h" }
        );

        res.json({
          message: "Login successful",
          token,
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            profile_photo: user.profile_photo
          }
        });
      } catch (error) {
        res.status(500).json({ message: "Server error" });
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// GET PROFILE
router.get("/profile", authMiddleware, (req, res) => {
  const userId = req.user.id;

  db.query(
    "SELECT id, name, email, profile_photo FROM users WHERE id = ?",
    [userId],
    (err, results) => {
      if (err) return res.status(500).json({ message: "Database error" });

      if (results.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      res.json({ user: results[0] });
    }
  );
});

// UPLOAD OR CHANGE PROFILE PHOTO
router.post(
  "/profile/photo",
  authMiddleware,
  (req, res, next) => {
    upload.single("photo")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ message: err.message });
      }
      next();
    });
  },
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: "Please select a photo." });
    }

    const userId = req.user.id;
    const photoPath = "/uploads/profiles/" + req.file.filename;

    db.query(
      "SELECT profile_photo FROM users WHERE id = ?",
      [userId],
      (err, results) => {
        if (err || results.length === 0) {
          fs.unlink(req.file.path, () => {});
          return res.status(500).json({ message: "Unable to find user." });
        }

        const oldPhoto = results[0].profile_photo;

        db.query(
          "UPDATE users SET profile_photo = ? WHERE id = ?",
          [photoPath, userId],
          (updateErr) => {
            if (updateErr) {
              fs.unlink(req.file.path, () => {});
              return res.status(500).json({ message: "Unable to save profile photo." });
            }

            if (oldPhoto) {
              const oldPath = path.join(
                uploadFolder,
                path.basename(oldPhoto)
              );

              fs.unlink(oldPath, () => {});
            }

            res.json({
              message: "Profile photo uploaded successfully!",
              profile_photo: photoPath
            });
          }
        );
      }
    );
  }
);

// DELETE PROFILE PHOTO
router.delete("/profile/photo", authMiddleware, (req, res) => {
  const userId = req.user.id;

  db.query(
    "SELECT profile_photo FROM users WHERE id = ?",
    [userId],
    (err, results) => {
      if (err) return res.status(500).json({ message: "Database error" });

      if (results.length === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      const oldPhoto = results[0].profile_photo;

      db.query(
        "UPDATE users SET profile_photo = NULL WHERE id = ?",
        [userId],
        (updateErr) => {
          if (updateErr) {
            return res.status(500).json({ message: "Unable to delete profile photo." });
          }

          if (oldPhoto) {
            const oldPath = path.join(
              uploadFolder,
              path.basename(oldPhoto)
            );

            fs.unlink(oldPath, () => {});
          }

          res.json({ message: "Profile photo deleted successfully!" });
        }
      );
    }
  );
});

module.exports = router;
