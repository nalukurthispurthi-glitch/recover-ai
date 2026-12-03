import { Router } from "express";
import { Payment } from "../models/Payment.js";

const router = Router();
const getAIServiceURL = () =>
  process.env.AI_SERVICE_URL || "http://localhost:8000";

router.get("/", async (_req, res) => {
  try {
    const payments = await Payment.find()
      .sort({ createdAt: -1 })
      .limit(100);

    res.json(payments);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to fetch payments"
    });
  }
});

// Create a controlled demo payment for the recovery flow
router.post("/demo-recovery", async (_req, res) => {
  try {
    const paymentId = `pay_demo_${Date.now()}`;

    const payment = await Payment.create({
      paymentId,
      orderId: `order_demo_${Date.now()}`,
      customerId: "customer_demo_01",
      amount: 4999,
      currency: "INR",
      method: "card",
      status: "failed",
      failureReason: "network_timeout",
      failureCode: "NETWORK_TIMEOUT",
      failureStep: "payment_processing",
      retryCount: 0
    });

    // Run the real AI model
const aiResponse = await fetch(
  `${getAIServiceURL()}/predict`,
  {      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: payment.amount,
        method: payment.method,
        failure_reason: payment.failureReason,
        retry_count: payment.retryCount
      })
    });

    if (!aiResponse.ok) {
      return res.status(500).json({
        message: "Demo payment created, but AI prediction failed.",
        payment
      });
    }

    const prediction = await aiResponse.json();

    payment.recoveryProbability = prediction.recoveryProbability;
    await payment.save();

    res.status(201).json({
      success: true,
      payment,
      prediction
    });
  } catch (error) {
    console.error("Demo recovery payment failed:", error);

    res.status(500).json({
      message: "Failed to create demo recovery payment."
    });
  }
});

export default router;