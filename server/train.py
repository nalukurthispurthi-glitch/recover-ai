import os
import random

import joblib
import pandas as pd

from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder


random.seed(42)

DATA_PATH = "data/recovery_training.csv"
MODEL_PATH = "models/recovery_model.joblib"


METHODS = ["upi", "card", "netbanking", "wallet"]

FAILURE_REASONS = [
    "network_timeout",
    "bank_declined",
    "insufficient_funds",
    "upi_collect_expired",
    "payment_cancelled",
]


def generate_dataset(rows=1000):
    data = []

    for _ in range(rows):
        amount = random.randint(500, 10000)
        method = random.choice(METHODS)
        failure_reason = random.choice(FAILURE_REASONS)
        retry_count = random.randint(0, 3)

        # Synthetic recovery behaviour.
        # This is our ground-truth simulation for the prototype.
        score = 0.55

        if failure_reason == "network_timeout":
            score += 0.20

        if failure_reason == "upi_collect_expired":
            score += 0.15

        if failure_reason == "payment_cancelled":
            score -= 0.20

        if failure_reason == "insufficient_funds":
            score -= 0.25

        if failure_reason == "bank_declined":
            score -= 0.15

        if method == "upi":
            score += 0.08

        if method == "card":
            score += 0.03

        if retry_count == 0:
            score += 0.08

        if retry_count >= 2:
            score -= 0.15

        if amount > 7000:
            score -= 0.05

        probability = max(0.05, min(0.95, score))

        recovered = 1 if random.random() < probability else 0

        data.append(
            {
                "amount": amount,
                "method": method,
                "failure_reason": failure_reason,
                "retry_count": retry_count,
                "recovered": recovered,
            }
        )

    return pd.DataFrame(data)


def main():
    print("Generating synthetic recovery dataset...")

    df = generate_dataset()

    os.makedirs("data", exist_ok=True)
    os.makedirs("models", exist_ok=True)

    df.to_csv(DATA_PATH, index=False)

    print(f"Dataset saved: {DATA_PATH}")
    print(f"Rows: {len(df)}")
    print()
    print("Recovery distribution:")
    print(df["recovered"].value_counts(normalize=True))
    print()

    features = [
        "amount",
        "method",
        "failure_reason",
        "retry_count",
    ]

    target = "recovered"

    X = df[features]
    y = df[target]

    # First split: 80% development, 20% final held-out test.
    X_dev, X_test, y_dev, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        random_state=42,
        stratify=y,
    )

    # Model pipeline handles categorical features automatically.
    categorical_features = [
        "method",
        "failure_reason",
    ]

    numeric_features = [
        "amount",
        "retry_count",
    ]

    preprocessor = ColumnTransformer(
        transformers=[
            (
                "categorical",
                OneHotEncoder(handle_unknown="ignore"),
                categorical_features,
            ),
            (
                "numeric",
                "passthrough",
                numeric_features,
            ),
        ]
    )

    model = RandomForestClassifier(
        n_estimators=200,
        max_depth=8,
        min_samples_leaf=5,
        random_state=42,
        class_weight="balanced",
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("model", model),
        ]
    )

    print("Training model...")

    pipeline.fit(X_dev, y_dev)

    predictions = pipeline.predict(X_test)
    probabilities = pipeline.predict_proba(X_test)[:, 1]

    print()
    print("=== HELD-OUT TEST RESULTS ===")
    print()

    print(
        classification_report(
            y_test,
            predictions,
            target_names=["Not recovered", "Recovered"],
            digits=3,
        )
    )

    print("Confusion matrix:")
    print(confusion_matrix(y_test, predictions))

    print()

    auc = roc_auc_score(y_test, probabilities)

    print(f"ROC-AUC: {auc:.3f}")

    joblib.dump(pipeline, MODEL_PATH)

    print()
    print(f"Model saved: {MODEL_PATH}")


if __name__ == "__main__":
    main()