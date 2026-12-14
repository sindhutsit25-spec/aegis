"""Train the Scikit-learn Random Forest route risk prediction model."""

from __future__ import annotations

import csv
import json
from pathlib import Path
import joblib
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

from ai_engine.src.generate_synthetic_data import FEATURE_COLUMNS, generate_synthetic_dataset


def _load_csv(csv_path: Path) -> tuple[np.ndarray, np.ndarray]:
    rows_x = []
    rows_y = []
    with csv_path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            rows_x.append([float(row[col]) for col in FEATURE_COLUMNS])
            rows_y.append(float(row["risk_score"]))
    return np.asarray(rows_x, dtype=float), np.asarray(rows_y, dtype=float)


def train_and_save_model(base_dir: Path | None = None) -> dict:
    root = base_dir or Path(__file__).resolve().parents[1]
    data_csv = root / "data" / "synthetic_route_safety_dataset.csv"
    dataset_meta = root / "data" / "dataset_metadata.json"
    model_path = root / "models" / "route_risk_rf.joblib"
    model_meta_path = root / "models" / "model_metadata.json"

    if not data_csv.exists():
        X, y = generate_synthetic_dataset(data_csv, dataset_meta)
    else:
        X, y = _load_csv(data_csv)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            (
                "regressor",
                RandomForestRegressor(
                    n_estimators=160,
                    max_depth=12,
                    min_samples_leaf=3,
                    random_state=42,
                    n_jobs=-1,
                ),
            ),
        ]
    )
    pipeline.fit(X_train, y_train)

    preds = pipeline.predict(X_test)
    mae = float(mean_absolute_error(y_test, preds))
    r2 = float(r2_score(y_test, preds))

    rf: RandomForestRegressor = pipeline.named_steps["regressor"]
    importances = {
        col: round(float(imp), 4)
        for col, imp in zip(FEATURE_COLUMNS, rf.feature_importances_)
    }

    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(pipeline, model_path)

    metadata = {
        "model_type": "RandomForestRegressor (scikit-learn)",
        "data_origin": "synthetic_prototype_baseline",
        "is_synthetic_training_data": True,
        "training_samples": int(len(X_train)),
        "validation_samples": int(len(X_test)),
        "validation_mae": round(mae, 3),
        "validation_r2": round(r2, 4),
        "features": FEATURE_COLUMNS,
        "feature_importances": importances,
        "disclaimer": (
            "Prototype risk scores are predicted by a Random Forest model trained on synthetic "
            "baseline data combined with live user-submitted civic safety reports. "
            "This model does not guarantee safety."
        ),
    }
    model_meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    return metadata


if __name__ == "__main__":
    info = train_and_save_model()
    print(json.dumps(info, indent=2))
