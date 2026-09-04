import { Router } from "express";
import { Payment } from "../models/Payment.js";
import { AuditLog } from "../models/AuditLog.js";

const router = Router();

const MIN_RECOVERY_PROBABILITY = 0.75;
const MAX_RETRIES = 3;

router.post("/execute/:paymentId", async (req, res) => {
  try {
    const { paymentId } = req.params;

    const payment = await Payment.findOne({ paymentId });

    if (!payment) {
      return res.status(404).json({
        message: "Payment not found"
      });
    }

    // Safety rule 1:
    // Never recover an already successful payment.
    if (payment.status !== "failed") {
      return res.status(400).json({
        message:
          "Recovery blocked: payment is not currently failed."
      });
    }

    // Safety rule 2:
    // Never allow unlimited recovery attempts.
    if (payment.retryCount >= MAX_RETRIES) {
      await AuditLog.create({
        paymentId: payment.paymentId,
        eventType: "recovery_attempt",
        actor: "system",
        recoveryProbability:
          payment.recoveryProbability,
        recommendation: "stop",
        action: "Recovery blocked",
        result: "skipped",
        reason: "Maximum retry limit reached",
        metadata: {
          retryCount: payment.retryCount,
          maxRetries: MAX_RETRIES
        }
      });

      return res.status(400).json({
        message:
          "Recovery blocked: maximum retry limit reached."
      });
    }

    // Safety rule 3:
    // Only execute high-confidence recovery decisions.
    if (
      payment.recoveryProbability === undefined ||
      payment.recoveryProbability < MIN_RECOVERY_PROBABILITY
    ) {
      await AuditLog.create({
        paymentId: payment.paymentId,
        eventType: "recovery_attempt",
        actor: "system",
        recoveryProbability:
          payment.recoveryProbability,
        recommendation: "stop",
        action: "Recovery blocked",
        result: "skipped",
        reason:
          "Recovery probability is below the safety threshold",
        metadata: {
          threshold: MIN_RECOVERY_PROBABILITY
        }
      });

      return res.status(400).json({
        message:
          "Recovery blocked: AI confidence is below the safety threshold.",
        recoveryProbability:
          payment.recoveryProbability,
        requiredProbability:
          MIN_RECOVERY_PROBABILITY
      });
    }

    // Merchant has explicitly clicked Execute Recovery.
    await AuditLog.create({
      paymentId: payment.paymentId,
      eventType: "recovery_attempt",
      actor: "merchant",
      recoveryProbability:
        payment.recoveryProbability,
      recommendation: "retry",
      action: "Merchant approved simulated recovery",
      result: "success",
      reason:
        "Recovery passed safety checks and was manually approved",
      metadata: {
        attempt: payment.retryCount + 1,
        simulation: true
      }
    });

    /*
     * Simulated gateway behavior.
     *
     * For the hackathon demo we simulate the payment outcome.
     * This will later be replaced by Razorpay Test Mode.
     */
    const simulatedSuccess =
      payment.recoveryProbability >= 0.85;

    payment.retryCount += 1;

    if (simulatedSuccess) {
      payment.status = "captured";

      await payment.save();

      await AuditLog.create({
        paymentId: payment.paymentId,
        eventType: "recovery_result",
        actor: "system",
        recoveryProbability:
          payment.recoveryProbability,
        recommendation: "retry",
        action: "Simulated payment recovery",
        result: "success",
        reason:
          "Simulated recovery succeeded based on the test gateway rule",
        metadata: {
          simulated: true,
          amount: payment.amount,
          currency: payment.currency,
          attempt: payment.retryCount
        }
      });

      return res.json({
        success: true,
        recovered: true,
        simulated: true,
        payment: {
          paymentId: payment.paymentId,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          retryCount: payment.retryCount
        },
        message:
          "Payment successfully recovered in simulation."
      });
    }

    await payment.save();

    await AuditLog.create({
      paymentId: payment.paymentId,
      eventType: "recovery_result",
      actor: "system",
      recoveryProbability:
        payment.recoveryProbability,
      recommendation: "retry",
      action: "Simulated payment recovery",
      result: "failed",
      reason:
        "Simulated recovery attempt did not succeed",
      metadata: {
        simulated: true,
        amount: payment.amount,
        currency: payment.currency,
        attempt: payment.retryCount
      }
    });

    return res.json({
      success: true,
      recovered: false,
      simulated: true,
      payment: {
        paymentId: payment.paymentId,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        retryCount: payment.retryCount
      },
      message:
        "Recovery attempt completed but payment was not recovered."
    });
  } catch (error) {
    console.error(
      "Simulated recovery failed:",
      error
    );

    return res.status(500).json({
      message: "Recovery execution failed."
    });
  }
});

export default router;