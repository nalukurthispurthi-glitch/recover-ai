from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field


from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "recovery_model.joblib"

model = joblib.load(MODEL_PATH)

model = joblib.load(MODEL_PATH)

app = FastAPI(
    title="RecoverAI Prediction Service",
    version="1.0.0",
)


class PaymentInput(BaseModel):
    amount: float = Field(gt=0)
    method: Literal["upi", "card", "netbanking", "wallet"]
    failure_reason: Literal[
        "network_timeout",
        "bank_declined",
        "insufficient_funds",
        "upi_collect_expired",
        "payment_cancelled",
    ]
    retry_count: int = Field(ge=0, le=10)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model": "recovery_model"
    }


@app.post("/predict")
def predict(payment: PaymentInput):
    data = pd.DataFrame(
        [
            {
                "amount": payment.amount,
                "method": payment.method,
                "failure_reason": payment.failure_reason,
                "retry_count": payment.retry_count,
            }
        ]
    )

    probability = float(model.predict_proba(data)[0][1])

    if probability >= 0.75:
        recommendation = "retry"
        action = "Recommend a bounded payment retry"

    elif probability >= 0.45:
        recommendation = "review"
        action = "Use a lower-friction recovery intervention"

    else:
        recommendation = "stop"
        action = "Do not automatically retry"

    return {
        "recoveryProbability": round(probability, 3),
        "recommendation": recommendation,
        "action": action,
        "explanation": {
            "amount": payment.amount,
            "method": payment.method,
            "failureReason": payment.failure_reason,
            "retryCount": payment.retry_count,
        },
    }