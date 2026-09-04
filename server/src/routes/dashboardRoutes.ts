import { Router } from "express";
import { Payment } from "../models/Payment.js";
import { AuditLog } from "../models/AuditLog.js";

const router = Router();

router.get("/stats", async (_req, res) => {
  try {
    // Total number of payments
    const totalPayments = await Payment.countDocuments();

    // Successfully captured payments
    const successfulPayments = await Payment.countDocuments({
      status: "captured"
    });

    // Currently failed payments
    const failedPayments = await Payment.countDocuments({
      status: "failed"
    });

    // Total captured revenue
    const revenueResult = await Payment.aggregate([
      {
        $match: {
          status: "captured"
        }
      },
      {
        $group: {
          _id: null,
          totalRevenue: {
            $sum: "$amount"
          }
        }
      }
    ]);

    // Revenue currently at risk
    const riskResult = await Payment.aggregate([
      {
        $match: {
          status: "failed"
        }
      },
      {
        $group: {
          _id: null,
          totalRisk: {
            $sum: "$amount"
          }
        }
      }
    ]);

    // Find successful recovery events
    const recoveryResult = await AuditLog.aggregate([
      {
        $match: {
          eventType: "recovery_result",
          result: "success"
        }
      },
      {
        $lookup: {
          from: "payments",
          localField: "paymentId",
          foreignField: "paymentId",
          as: "payment"
        }
      },
      {
        $unwind: "$payment"
      },
      {
        $group: {
          _id: null,
          totalRecovered: {
            $sum: "$payment.amount"
          },
          successfulRecoveries: {
            $addToSet: "$paymentId"
          }
        }
      }
    ]);

    // Money recovered specifically through RecoverAI
    const revenueRecovered =
      recoveryResult[0]?.totalRecovered ?? 0;

    // Number of unique payments successfully recovered
    const successfulRecoveries =
      recoveryResult[0]?.successfulRecoveries?.length ?? 0;

    res.json({
      totalPayments,
      successfulPayments,
      failedPayments,

      // RecoverAI metrics
      revenueRecovered,
      successfulRecoveries,

      // Other dashboard metrics
      revenueAtRisk: riskResult[0]?.totalRisk ?? 0,
      totalCapturedRevenue:
        revenueResult[0]?.totalRevenue ?? 0
    });
  } catch (error) {
    console.error("Dashboard stats error:", error);

    res.status(500).json({
      message: "Failed to calculate dashboard statistics"
    });
  }
});

export default router;