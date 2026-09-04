import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDatabase } from "./config/database.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import recoveryRoutes from "./routes/recoveryRoutes.js";
import recoveryActionRoutes from "./routes/recoveryActionRoutes.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/payments", paymentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/recovery", recoveryRoutes);
app.use(
  "/api/recovery-action",
  recoveryActionRoutes
);

app.get("/", (_req, res) => {
  res.json({
    message: "RecoverAI API is running"
  });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDatabase();

  app.listen(PORT, () => {
    console.log(`RecoverAI server running on port ${PORT}`);
  });
};

startServer();