import mongoose from "mongoose";
import dotenv from "dotenv";
import { Payment } from "../src/models/Payment.js";

dotenv.config();

const methods = ["upi", "card", "netbanking", "wallet"];

const failureReasons = [
  "network_timeout",
  "bank_declined",
  "insufficient_funds",
  "upi_collect_expired",
  "payment_cancelled"
];

const randomAmount = () => {
  return Math.floor(Math.random() * 9000) + 500;
};

const randomMethod = () => {
  return methods[Math.floor(Math.random() * methods.length)];
};

const randomStatus = () => {
  return Math.random() < 0.7 ? "captured" : "failed";
};

const randomFailure = () => {
  return failureReasons[
    Math.floor(Math.random() * failureReasons.length)
  ];
};

async function seedPayments() {
  try {
    await mongoose.connect(process.env.MONGODB_URI!);

    console.log("MongoDB connected");

    await Payment.deleteMany({});

    const payments = [];

    for (let i = 1; i <= 100; i++) {
      const status = randomStatus();

      payments.push({
        paymentId: `pay_test_${1000 + i}`,
        orderId: `order_test_${5000 + i}`,
        customerId: `cust_${Math.ceil(Math.random() * 25)}`,

        amount: randomAmount(),
        currency: "INR",

        method: randomMethod(),
        status,

        failureReason:
          status === "failed" ? randomFailure() : undefined,

        failureCode:
          status === "failed" ? "BAD_REQUEST_ERROR" : undefined,

        failureStep:
          status === "failed"
            ? "payment_authentication"
            : undefined,

        retryCount:
          status === "failed"
            ? Math.floor(Math.random() * 3)
            : 0,

        recoveryProbability:
          status === "failed"
            ? Number((Math.random() * 0.6 + 0.3).toFixed(2))
            : undefined
      });
    }

    await Payment.insertMany(payments);

    console.log(`Inserted ${payments.length} payments`);

    process.exit(0);
  } catch (error) {
    console.error("Seeding failed:", error);
    process.exit(1);
  }
}

seedPayments();