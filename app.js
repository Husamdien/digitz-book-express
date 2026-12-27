const express = require("express");
const apiRoutes = require("./routes/api");
const serviceRoutes = require("./routes/services");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./docs/swagger.json");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.disable("x-powered-by");

// One address or several, with commas between them. None: every site may read.
const origins = (process.env.CORS_ORIGINS || "").split(",").map((item) => item.trim()).filter(Boolean);
app.use(cors({ origin: origins.length > 1 ? origins : origins[0] }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Add logging to see which routes are being registered
console.log("Registering routes...");
app.use("/", apiRoutes);
app.use("/", serviceRoutes);

app.use((req, res) => {
  console.log(`404: ${req.method} ${req.url}`);
  res.status(404).send("Route doesn't exist");
});

// After the routes, or it never sees their errors. The reason stays in the log.
app.use((err, req, res, next) => {
  console.error("Error:", err.message);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: { 400: "bad_request", 413: "too_large" }[err.status] || "server_error" });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
