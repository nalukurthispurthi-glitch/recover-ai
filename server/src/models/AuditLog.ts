import mongoose, { Document, Schema } from "mongoose";

export interface IAuditLog extends Document {
  paymentId: string;

  eventType:
    | "prediction"
    | "recommendation"
    | "recovery_attempt"
    | "recovery_result";

  actor: "ai" | "system" | "merchant";

  recoveryProbability?: number;

  recommendation?: "retry" | "review" | "stop";

  action?: string;

  result?: "success" | "failed" | "skipped";

  reason?: string;

  metadata?: Record<string, unknown>;

  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    paymentId: {
      type: String,
      required: true,
      index: true
    },

    eventType: {
      type: String,
      enum: [
        "prediction",
        "recommendation",
        "recovery_attempt",
        "recovery_result"
      ],
      required: true
    },

    actor: {
      type: String,
      enum: ["ai", "system", "merchant"],
      required: true
    },

    recoveryProbability: {
      type: Number,
      min: 0,
      max: 1
    },

    recommendation: {
      type: String,
      enum: ["retry", "review", "stop"]
    },

    action: String,

    result: {
      type: String,
      enum: ["success", "failed", "skipped"]
    },

    reason: String,

    metadata: {
      type: Schema.Types.Mixed
    }
  },
  {
    timestamps: true
  }
);

export const AuditLog = mongoose.model<IAuditLog>(
  "AuditLog",
  auditLogSchema
);