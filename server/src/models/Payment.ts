import mongoose, { Document, Schema } from "mongoose";

export interface IPayment extends Document {
  paymentId: string;
  orderId?: string;
  customerId: string;

  amount: number;
  currency: string;

  method: string;
  status: "created" | "authorized" | "captured" | "failed";

  failureReason?: string;
  failureCode?: string;
  failureStep?: string;

  retryCount: number;

  recoveryProbability?: number;

  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    paymentId: {
      type: String,
      required: true,
      unique: true
    },

    orderId: {
      type: String
    },

    customerId: {
      type: String,
      required: true
    },

    amount: {
      type: Number,
      required: true
    },

    currency: {
      type: String,
      default: "INR"
    },

    method: {
      type: String,
      required: true
    },

    status: {
      type: String,
      enum: ["created", "authorized", "captured", "failed"],
      required: true
    },

    failureReason: {
      type: String
    },

    failureCode: {
      type: String
    },

    failureStep: {
      type: String
    },

    retryCount: {
      type: Number,
      default: 0
    },

    recoveryProbability: {
      type: Number,
      min: 0,
      max: 1
    }
  },
  {
    timestamps: true
  }
);

export const Payment = mongoose.model<IPayment>(
  "Payment",
  paymentSchema
);