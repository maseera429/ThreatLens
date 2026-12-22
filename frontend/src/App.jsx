
import { useState, useEffect } from "react";
import "./App.css";
import Login from "./Login";
import jsPDF from "jspdf";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";

const CHART_COLORS = ["#ff4d4f", "#faad14", "#36cfc9", "#8c8c8c"];

function App() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [showPhotoPreview, setShowPhotoPreview] = useState(false);

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user")) || null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Fetch latest logged-in user profile
  useEffect(() => {
    const fetchProfile = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;

      try {
        const response = await fetch(
          "http://localhost:5000/api/auth/profile",
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        const data = await response.json();

        if (response.ok && data.user) {
          setCurrentUser(data.user);
          localStorage.setItem("user", JSON.stringify(data.user));
        }
      } catch (err) {
        console.error("Unable to load profile:", err);
      }
    };

    fetchProfile();
  }, []);

  // Logout
  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setCurrentUser(null);
    setResult(null);
    setUrl("");
    setError("");
    setHistory([]);
    setShowHistory(false);
    setHistoryError("");
    setShowProfileMenu(false);
    setShowPhotoPreview(false);
  };

  // Upload or change profile photo
  const handlePhotoUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select an image file.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert("Photo must be smaller than 5 MB.");
      event.target.value = "";
      return;
    }

    const token = localStorage.getItem("token");

    if (!token) {
      alert("Please log in first.");
      return;
    }

    const formData = new FormData();
    formData.append("photo", file);

    setPhotoLoading(true);

    try {
      const response = await fetch(
        "http://localhost:5000/api/auth/profile/photo",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: formData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Photo upload failed.");
      }

      const updatedUser = {
        ...currentUser,
        profile_photo: data.profile_photo
      };

      setCurrentUser(updatedUser);
      localStorage.setItem("user", JSON.stringify(updatedUser));
      setShowProfileMenu(false);

      alert("Profile photo uploaded successfully!");
    } catch (err) {
      alert(err.message);
    } finally {
      setPhotoLoading(false);
      event.target.value = "";
    }
  };

  // Delete profile photo
  const handleDeletePhoto = async () => {
    if (!currentUser?.profile_photo) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete your profile photo?"
    );

    if (!confirmed) return;

    const token = localStorage.getItem("token");

    try {
      const response = await fetch(
        "http://localhost:5000/api/auth/profile/photo",
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to delete photo.");
      }

      const updatedUser = {
        ...currentUser,
        profile_photo: null
      };

      setCurrentUser(updatedUser);
      localStorage.setItem("user", JSON.stringify(updatedUser));
      setShowPhotoPreview(false);
      setShowProfileMenu(false);

      alert("Profile photo deleted successfully!");
    } catch (err) {
      alert(err.message);
    }
  };

  // Fetch Scan History
  const handleHistory = async () => {
    const token = localStorage.getItem("token");

    if (!token) {
      setShowLogin(true);
      return;
    }

    setHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await fetch(
        "http://localhost:5000/api/history",
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load scan history.");
      }

      setHistory(data.history || []);
      setShowHistory(true);
      setShowLogin(false);
      setShowProfileMenu(false);
      setShowPhotoPreview(false);
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Delete Scan from History
  const handleDeleteScan = async (scanId) => {
    const confirmed = window.confirm(
      "Are you sure you want to permanently delete this scan?"
    );

    if (!confirmed) return;

    const token = localStorage.getItem("token");

    try {
      const response = await fetch(
        `http://localhost:5000/api/history/${scanId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to delete scan.");
      }

      setHistory((previousHistory) =>
        previousHistory.filter(
          (item) => String(item.id) !== String(scanId)
        )
      );

      alert("Scan deleted successfully!");
    } catch (err) {
      alert(err.message);
    }
  };

  // Scan URL
  const handleScan = async () => {
    if (!url.trim()) {
      setError("Please enter a URL");
      setResult(null);
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        "http://localhost:5000/api/scan",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            url: url.trim()
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to scan URL");
      }

      setResult(data);
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Cannot connect to the backend. Make sure it is running on port 5000."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  // Download PDF Report
  const downloadPDFReport = () => {
    if (!result || !result.reputation) return;

    const pdf = new jsPDF();
    const reputation = result.reputation;

    pdf.setFontSize(20);
    pdf.text("ThreatLens - Scan Report", 20, 20);

    pdf.setFontSize(12);
    pdf.text(`Scanned URL: ${result.scannedUrl || url}`, 20, 40);
    pdf.text(`Verdict: ${result.status || "Unknown"}`, 20, 50);

    pdf.text("VirusTotal Results:", 20, 70);
    pdf.text(`Malicious: ${reputation.malicious || 0}`, 20, 85);
    pdf.text(`Suspicious: ${reputation.suspicious || 0}`, 20, 95);
    pdf.text(`Harmless: ${reputation.harmless || 0}`, 20, 105);
    pdf.text(`Undetected: ${reputation.undetected || 0}`, 20, 115);

    pdf.text("Analysis Summary:", 20, 140);

    const summary = pdf.splitTextToSize(
      result.message || "No additional summary available.",
      170
    );

    pdf.text(summary, 20, 150);
    pdf.save("ThreatLens_Scan_Report.pdf");
  };

  const reputation = result?.reputation;

  const chartData = reputation
    ? [
        { name: "Malicious", value: reputation.malicious || 0 },
        { name: "Suspicious", value: reputation.suspicious || 0 },
        { name: "Harmless", value: reputation.harmless || 0 },
        { name: "Undetected", value: reputation.undetected || 0 }
      ].filter((item) => item.value > 0)
    : [];

  const statusIcon = {
    Malicious: "🛑",
    Suspicious: "⚠️",
    Unknown: "❔",
    "No Malicious Detections": "🛡️",
    "Reputation Check Unavailable": "⚠️"
  };

  // Profile menu
  const profileMenu = currentUser && (
    <div className="profile-container">
      <button
        className="profile-avatar"
        type="button"
        onClick={() => setShowProfileMenu(!showProfileMenu)}
        title="My Profile"
      >
        {currentUser.profile_photo ? (
          <img
            src={`http://localhost:5000${currentUser.profile_photo}`}
            alt="Profile"
          />
        ) : (
          (currentUser.name || "U").charAt(0).toUpperCase()
        )}
      </button>

      {showProfileMenu && (
        <div className="profile-dropdown">
          <div className="profile-info">
            <strong>{currentUser.name}</strong>
            <small>{currentUser.email}</small>
          </div>

          <div className="profile-divider"></div>

          <label className="profile-menu-item">
            📷 {photoLoading ? "Uploading..." : "Upload / Change Photo"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handlePhotoUpload}
              disabled={photoLoading}
              hidden
            />
          </label>

          {currentUser.profile_photo && (
            <>
              <button
                type="button"
                className="profile-menu-item"
                onClick={() => {
                  setShowPhotoPreview(true);
                  setShowProfileMenu(false);
                }}
              >
                👁️ View Photo
              </button>

              <button
                type="button"
                className="profile-menu-item"
                onClick={handleDeletePhoto}
              >
                🗑️ Delete Photo
              </button>
            </>
          )}

          <button
            type="button"
            className="profile-menu-item"
            onClick={handleHistory}
          >
            📜 My Scan History
          </button>

          <button
            type="button"
            className="profile-menu-item logout-item"
            onClick={handleLogout}
          >
            🚪 Logout
          </button>
        </div>
      )}
    </div>
  );

  // Photo preview popup
  const photoPreview = showPhotoPreview && currentUser?.profile_photo && (
    <div
      className="photo-preview-overlay"
      onClick={() => setShowPhotoPreview(false)}
    >
      <div
        className="photo-preview-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="photo-preview-close"
          onClick={() => setShowPhotoPreview(false)}
          aria-label="Close photo preview"
        >
          ✕
        </button>

        <h3>My Profile Photo</h3>

        <img
          src={`http://localhost:5000${currentUser.profile_photo}`}
          alt="My Profile"
        />

        <p>{currentUser.name}</p>
      </div>
    </div>
  );

  // Scan History Page
  if (showHistory) {
    return (
      <div className="app">
        {photoPreview}

        <nav className="navbar">
          <div className="logo">
            🛡️ <span>ThreatLens</span>
          </div>

          <div className="nav-links">
            <button
              className="login-nav-button"
              onClick={() => {
                setShowHistory(false);
                setHistoryError("");
                setShowProfileMenu(false);
              }}
            >
              ← Back to Home
            </button>

            {profileMenu}
          </div>
        </nav>

        <section className="history-section">
          <div className="history-header">
            <div className="badge">YOUR SECURITY ACTIVITY</div>

            <h1>📜 Scan History</h1>

            <p>
              Review your previous website security scans
              and their VirusTotal security verdicts.
            </p>

            <div className="history-count">
              📊 {history.length} Total Scan
              {history.length !== 1 ? "s" : ""}
            </div>
          </div>

          {historyLoading && (
            <div className="history-empty">
              <div>⏳</div>
              <h3>Loading Scan History</h3>
              <p>Please wait while we retrieve your scans.</p>
            </div>
          )}

          {historyError && (
            <div className="history-message">
              ⚠️ {historyError}
            </div>
          )}

          {!historyLoading && !historyError && history.length === 0 && (
            <div className="history-empty">
              <div>🔍</div>
              <h3>No Scan History Yet</h3>
              <p>
                Your completed website security scans will appear here.
              </p>
            </div>
          )}

          {!historyLoading && !historyError && history.length > 0 && (
            <div className="history-list">
              {history.map((item) => {
                const statusClass =
                  item.status === "Malicious"
                    ? "malicious"
                    : item.status === "Suspicious"
                    ? "suspicious"
                    : "safe";

                const icon =
                  item.status === "Malicious"
                    ? "🛑"
                    : item.status === "Suspicious"
                    ? "⚠️"
                    : "🛡️";

                return (
                  <div className="history-card" key={item.id}>
                    <div className="history-card-top">
                      <div className="history-url">
                        <span>🌐 </span>
                        {item.scanned_url}
                      </div>

                      <span className={`history-status ${statusClass}`}>
                        {icon} {item.status}
                      </span>
                    </div>

                    <div className="history-stats">
                      <div className="history-stat malicious">
                        <span>🛑 Malicious</span>
                        <strong>{item.malicious ?? 0}</strong>
                      </div>

                      <div className="history-stat suspicious">
                        <span>⚠️ Suspicious</span>
                        <strong>{item.suspicious ?? 0}</strong>
                      </div>

                      <div className="history-stat harmless">
                        <span>🛡️ Harmless</span>
                        <strong>{item.harmless ?? 0}</strong>
                      </div>

                      <div className="history-stat undetected">
                        <span>❔ Undetected</span>
                        <strong>{item.undetected ?? 0}</strong>
                      </div>
                    </div>

                    <div className="history-date">
                      <span>🕒</span>
                      Scanned on:{" "}
                      {new Date(item.scanned_at).toLocaleString()}
                    </div>

                    <button
                      type="button"
                      className="delete-scan-button"
                      onClick={() => handleDeleteScan(item.id)}
                    >
                      🗑️ Delete Scan
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Login Page
  if (showLogin) {
    return (
      <Login
        onClose={() => setShowLogin(false)}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          localStorage.setItem("user", JSON.stringify(user));
          setShowLogin(false);
        }}
      />
    );
  }

  // Homepage
  return (
    <div className="app">
      {photoPreview}

      {/* Navbar */}
      <nav className="navbar">
        <div className="logo">
          🛡️ <span>ThreatLens</span>
        </div>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#scanner">Scanner</a>
          <a href="#about">About</a>

          {/* RESTORED HISTORY NAVIGATION */}
          <a
            href="#history"
            onClick={(event) => {
              event.preventDefault();
              handleHistory();
            }}
          >
            History
          </a>

          {currentUser ? (
            profileMenu
          ) : (
            <button
              className="login-nav-button"
              onClick={() => setShowLogin(true)}
            >
              Login
            </button>
          )}
        </div>
      </nav>

      {/* Hero Section */}
      <section className="hero" id="home">
        <div className="hero-content">
          {currentUser && (
            <p
              style={{
                color: "#4dd8ff",
                fontSize: "24px",
                fontWeight: "bold",
                marginBottom: "20px"
              }}
            >
              Welcome, {currentUser.name}! 🎉
            </p>
          )}

          <div className="badge">
            CYBERSECURITY THREAT DETECTION
          </div>

          <h1>
            <span style={{ color: "#ff4d4f" }}>
              See the threat.
            </span>
            <br />
            <span>Stay protected.</span>
          </h1>

          <p>
            ThreatLens checks URL reputation using VirusTotal to help identify
            malicious or suspicious indicators.
          </p>

          <button
            className="hero-button"
            onClick={() =>
              document
                .getElementById("scanner")
                .scrollIntoView({ behavior: "smooth" })
            }
          >
            Start Scanning →
          </button>
        </div>

        <div className="shield">🛡️</div>
      </section>

      {/* Scanner */}
      <section className="scanner-section" id="scanner">
        <div className="scanner-card">
          <h2>🔍 URL Threat Scanner</h2>

          <p>
            Enter a website URL to check its available VirusTotal reputation
            report.
          </p>

          <form
            className="scanner-input"
            onSubmit={(event) => {
              event.preventDefault();
              handleScan();
            }}
          >
            <input
              type="text"
              placeholder="https://example.com"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                setResult(null);
                setError("");
              }}
            />

            <button type="submit" disabled={loading}>
              {loading ? "Scanning..." : "Scan URL"}
            </button>
          </form>

          {error && (
            <div className="result">
              <div className="result-icon">!</div>
              <div>
                <h3>Scan Error</h3>
                <p>{error}</p>
              </div>
            </div>
          )}

          {result && (
            <div className="result">
              <div className="result-icon">
                {statusIcon[result.status] || "ℹ️"}
              </div>

              <div>
                <h3>{result.status}</h3>
                <p>{result.message}</p>

                <p>
                  <small>
                    Scanned URL: {result.scannedUrl || url}
                  </small>
                </p>

                {result.findings?.length > 0 && (
                  <>
                    <h4>Findings</h4>
                    <ul>
                      {result.findings.map((finding, index) => (
                        <li key={index}>{finding}</li>
                      ))}
                    </ul>
                  </>
                )}

                <p>
                  <small>
                    Scan type: {result.scanType || "VirusTotal reputation lookup"}
                  </small>
                </p>

                <p>
                  <small>
                    VirusTotal results reflect available security-engine
                    reports. Zero malicious detections does not guarantee
                    that a website is safe.
                  </small>
                </p>
              </div>
            </div>
          )}

          {/* Download PDF Report */}
          {result && result.reputation && (
            <button
              type="button"
              className="pdf-download-button"
              onClick={downloadPDFReport}
            >
              📄 Download PDF Report
            </button>
          )}

          {/* VirusTotal Chart */}
          {result && reputation && (
            <div className="scan-chart">
              <h2>📊 VirusTotal Scan Analysis</h2>
              <p>Security-engine verdict counts for this URL</p>

              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={65}
                      outerRadius={100}
                      paddingAngle={3}
                    >
                      {chartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            CHART_COLORS[
                              [
                                "Malicious",
                                "Suspicious",
                                "Harmless",
                                "Undetected"
                              ].indexOf(entry.name)
                            ]
                          }
                        />
                      ))}
                    </Pie>

                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <p>No verdict counts are available to chart.</p>
              )}

              <div className="reputation-stats">
                {[
                  {
                    name: "Malicious",
                    value: reputation.malicious || 0,
                    color: "#ff4d4f"
                  },
                  {
                    name: "Suspicious",
                    value: reputation.suspicious || 0,
                    color: "#faad14"
                  },
                  {
                    name: "Harmless",
                    value: reputation.harmless || 0,
                    color: "#36cfc9"
                  },
                  {
                    name: "Undetected",
                    value: reputation.undetected || 0,
                    color: "#8c8c8c"
                  }
                ].map((item) => (
                  <div className="reputation-stat" key={item.name}>
                    <span
                      className="stat-dot"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.name}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Features */}
      <section className="features" id="about">
        <h2>
          <span style={{ color: "#4dd8ff" }}>
            What ThreatLens Provides
          </span>
        </h2>

        <div className="feature-grid">
          <div className="feature-card">
            <div className="feature-icon">🔎</div>
            <h3>URL Reputation</h3>
            <p>
              Retrieve available URL reputation information from VirusTotal.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">⚠️</div>
            <h3>Threat Indicators</h3>
            <p>
              Highlight malicious or suspicious verdicts when reported.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">📊</div>
            <h3>Security Insights</h3>
            <p>
              Visualize the security-engine verdict counts returned for a URL.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer>
        <p>
          © 2026 ThreatLens | Cybersecurity Threat Detection
        </p>
      </footer>
    </div>
  );
}

export default App;
