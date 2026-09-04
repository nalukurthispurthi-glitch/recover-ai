import { Router } from "express";
import axios from "axios";

import { Payment } from "../models/Payment.js";
import { AuditLog } from "../models/AuditLog.js";

const router = Router();

const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "http://localhost:8000";

router.post("/predict/:paymentId", async (req, res) => {
  try {
    const { paymentId } = req.params;

    const payment = await Payment.findOne({
      paymentId
    });

    if (!payment) {
      return res.status(404).json({
        message: "Payment not found"
      });
    }

    if (payment.status !== "failed") {
      return res.status(400).json({
        message: "Only failed payments can enter recovery"
      });
    }

    const aiResponse = await axios.post(
      `${AI_SERVICE_URL}/predict`,
      {
        amount: payment.amount,
        method: payment.method,
        failure_reason: payment.failureReason,
        retry_count: payment.retryCount
      }
    );

    const prediction = aiResponse.data;

    await Payment.updateOne(
      {
        paymentId
      },
      {
        $set: {
          recoveryProbability:
            prediction.recoveryProbability
        }
      }
    );

    await AuditLog.create({
      paymentId,
      eventType: "prediction",
      actor: "ai",

      recoveryProbability:
        prediction.recoveryProbability,

      recommendation:
        prediction.recommendation,

      action:
        prediction.action,

      reason:
        "AI recovery prediction generated",

      metadata: {
        model: "RandomForest",
        modelVersion: "1.0",
        failureReason: payment.failureReason,
        method: payment.method,
        retryCount: payment.retryCount
      }
    });

    return res.json({
      payment: {
        paymentId: payment.paymentId,
        amount: payment.amount,
        currency: payment.currency,
        method: payment.method,
        failureReason: payment.failureReason,
        retryCount: payment.retryCount
      },

      prediction: {
        recoveryProbability:
          prediction.recoveryProbability,

        recommendation:
          prediction.recommendation,

        action:
          prediction.action
      },

      safety: {
        automaticActionAllowed:
          prediction.recommendation === "retry",

        requiresMerchantApproval:
          prediction.recommendation !== "retry"
      }
    });
  } catch (error) {
    console.error("Recovery prediction error:", error);

    return res.status(500).json({
      message: "Recovery prediction failed"
    });
  }
});
router.get("/audit/:paymentId", async (req, res) => {
  try {
    const logs = await AuditLog.find({
      paymentId: req.params.paymentId
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json(logs);
  } catch (error) {
    console.error("Failed to load audit logs:", error);

    res.status(500).json({
      message: "Failed to load audit trail"
    });
  }
});

router.get("/opportunities", async (_req, res) => {
  try {
    const failedPayments = await Payment.find({
      status: "failed"
    })
      .sort({ createdAt: -1 })
      .lean();

    const opportunities = [];

    for (const payment of failedPayments) {
      try {
        const aiResponse = await axios.post(
          `${AI_SERVICE_URL}/predict`,
          {
            amount: payment.amount,
            method: payment.method,
            failure_reason: payment.failureReason,
            retry_count: payment.retryCount
          }
        );

        const prediction = aiResponse.data;

        opportunities.push({
          paymentId: payment.paymentId,
          amount: payment.amount,
          currency: payment.currency,
          method: payment.method,
          failureReason: payment.failureReason,
          retryCount: payment.retryCount,

          recoveryProbability:
            prediction.recoveryProbability,

          recommendation:
            prediction.recommendation,

          action:
            prediction.action,

          automaticActionAllowed:
            prediction.recommendation === "retry",

          requiresMerchantApproval:
            prediction.recommendation !== "retry"
        });
      } catch (aiError) {
        console.error(
          `AI prediction failed for ${payment.paymentId}`,
          aiError
        );
      }
    }

    opportunities.sort(
      (a, b) =>
        b.recoveryProbability -
        a.recoveryProbability
    );

    res.json({
      totalFailedPayments: failedPayments.length,
      opportunities
    });
  } catch (error) {
    console.error(
      "Failed to load recovery opportunities:",
      error
    );

    res.status(500).json({
      message: "Failed to load recovery opportunities"
    });
  }
});

export default router;