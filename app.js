const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(cookieParser());
app.use(morgan("dev"));

// Routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/dashboard", require("./routes/dashboardRoutes"));
app.use("/api/bloodbanks", require("./routes/bloodBankRoutes"));
app.use("/api/hospitals", require("./routes/hospitalRoutes"));
app.use("/api/inventory", require("./routes/inventoryRoutes"));
app.use("/api/recommendations", require("./routes/recommendationRoutes"));
app.use("/api/transfers", require("./routes/transferRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));

// Home Route
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "PulseLink Backend Running 🚀"
  });
});

// Health Check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Backend Healthy"
  });
});

// Error Handling
app.use(notFound);
app.use(errorHandler);

module.exports = app;