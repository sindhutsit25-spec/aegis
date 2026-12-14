"""Generate clearly labeled synthetic baseline training data for the AEGIS AI Random Forest model.

IMPORTANT:
This dataset is SYNTHETIC DEMONSTRATION DATA created because verified municipal street-lighting
and historical crime datasets are not bundled with this prototype. It must always be labeled
as synthetic baseline data in model metadata, API responses, and the UI.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
import numpy as np

FEATURE_COLUMNS = [
    "street_lighting_score",
    "night_exposure",
    "estimated_duration_min",
    "community_report_density",
    "verified_hazard_count",
    "historical_incident_index",
    "road_class_score",
    "pedestrian_activity_score",
]


def generate_synthetic_dataset(
    output_csv: Path,
    metadata_path: Path,
    num_samples: int = 1800,
    seed: int = 42,
) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)

    street_lighting = rng.uniform(0.05, 1.0, num_samples)
    night_exposure = rng.choice([0.1, 0.35, 0.7, 1.0], size=num_samples, p=[0.35, 0.2, 0.2, 0.25])
    duration_min = rng.uniform(4.0, 65.0, num_samples)
    report_density = rng.exponential(scale=0.9, size=num_samples).clip(0.0, 6.0)
    verified_hazards = rng.poisson(lam=0.8, size=num_samples).clip(0, 8)
    historical_incident = rng.beta(a=1.6, b=3.2, size=num_samples)
    road_class = rng.choice([0.2, 0.55, 0.85, 1.0], size=num_samples, p=[0.2, 0.3, 0.3, 0.2])
    pedestrian_activity = rng.uniform(0.05, 1.0, num_samples)

    darkness_penalty = (1.0 - street_lighting) * (16.0 + 18.0 * night_exposure)
    isolation_penalty = (1.0 - pedestrian_activity) * (10.0 + 10.0 * night_exposure)
    road_penalty = (1.0 - road_class) * 18.0
    civic_penalty = np.minimum(26.0, report_density * 4.5 + verified_hazards * 3.8)
    historical_penalty = historical_incident * 20.0
    exposure_duration = np.minimum(10.0, (duration_min / 60.0) * 10.0)

    raw_risk = (
        8.0
        + darkness_penalty
        + isolation_penalty
        + road_penalty
        + civic_penalty
        + historical_penalty
        + exposure_duration
        + rng.normal(0.0, 2.8, num_samples)
    )
    risk_score = np.clip(np.round(raw_risk, 2), 2.0, 98.0)

    X = np.column_stack(
        [
            np.round(street_lighting, 4),
            np.round(night_exposure, 4),
            np.round(duration_min, 2),
            np.round(report_density, 4),
            verified_hazards.astype(float),
            np.round(historical_incident, 4),
            np.round(road_class, 4),
            np.round(pedestrian_activity, 4),
        ]
    )

    output_csv.parent.mkdir(parents=True, exist_ok=True)
    with output_csv.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(FEATURE_COLUMNS + ["risk_score", "data_origin"])
        for i in range(num_samples):
            writer.writerow(list(X[i]) + [float(risk_score[i]), "synthetic_prototype_baseline"])

    meta = {
        "data_origin": "synthetic_prototype_baseline",
        "is_synthetic": True,
        "num_samples": num_samples,
        "seed": seed,
        "note": (
            "Synthetic demonstration dataset for prototype Scikit-learn Random Forest training. "
            "Does not represent verified crime statistics."
        ),
    }
    metadata_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return X, risk_score


if __name__ == "__main__":
    base = Path(__file__).resolve().parents[1]
    generate_synthetic_dataset(
        output_csv=base / "data" / "synthetic_route_safety_dataset.csv",
        metadata_path=base / "data" / "dataset_metadata.json",
    )
    print("Synthetic baseline dataset generated.")
