"""Runtime predictor & explainability helper for AEGIS AI route safety scoring."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any
import joblib
import numpy as np

from ai_engine.src.generate_synthetic_data import FEATURE_COLUMNS
from ai_engine.src.train_model import train_and_save_model

FEATURE_LABELS = {
    "street_lighting_score": "Street Lighting Coverage",
    "night_exposure": "Time-of-Day / Darkness Exposure",
    "estimated_duration_min": "Route Travel Duration",
    "community_report_density": "Community Safety Report Density",
    "verified_hazard_count": "Verified Open Hazards Along Route",
    "historical_incident_index": "Historical Incident Baseline (Synthetic)",
    "road_class_score": "Road Class & Main Corridor Access",
    "pedestrian_activity_score": "Pedestrian & Transit Activity",
}

FEATURE_RISK_DIRECTION = {
    "street_lighting_score": -1,
    "night_exposure": 1,
    "estimated_duration_min": 1,
    "community_report_density": 1,
    "verified_hazard_count": 1,
    "historical_incident_index": 1,
    "road_class_score": -1,
    "pedestrian_activity_score": -1,
}

SAFE_BASELINE = {
    "street_lighting_score": 0.85,
    "night_exposure": 0.2,
    "estimated_duration_min": 12.0,
    "community_report_density": 0.2,
    "verified_hazard_count": 0.0,
    "historical_incident_index": 0.15,
    "road_class_score": 0.85,
    "pedestrian_activity_score": 0.75,
}


class RouteRiskPredictor:
    """Loads the trained Scikit-learn Random Forest pipeline and produces explainable risk scores."""

    def __init__(self, base_dir: Path | None = None) -> None:
        self.base_dir = base_dir or Path(__file__).resolve().parents[1]
        self.model_path = self.base_dir / "models" / "route_risk_rf.joblib"
        self.meta_path = self.base_dir / "models" / "model_metadata.json"
        self._pipeline = None
        self._metadata: dict[str, Any] = {}

    def ensure_loaded(self) -> None:
        if self._pipeline is not None:
            return
        if not self.model_path.exists() or not self.meta_path.exists():
            train_and_save_model(self.base_dir)
        self._pipeline = joblib.load(self.model_path)
        self._metadata = json.loads(self.meta_path.read_text(encoding="utf-8"))

    @property
    def metadata(self) -> dict[str, Any]:
        self.ensure_loaded()
        return self._metadata

    def predict(
        self,
        features: dict[str, float | None],
        data_availability: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        """Predict 0-100 risk score and return transparent feature explanations & data provenance."""
        self.ensure_loaded()
        availability = data_availability or {}

        vec = np.array(
            [[np.nan if features.get(col) is None else float(features[col]) for col in FEATURE_COLUMNS]],
            dtype=float,
        )
        raw_pred = float(self._pipeline.predict(vec)[0])
        risk_score = round(max(0.0, min(100.0, raw_pred)), 1)

        if risk_score < 35:
            risk_level = "Low"
        elif risk_score < 65:
            risk_level = "Moderate"
        else:
            risk_level = "Elevated"

        importances = self._metadata.get("feature_importances", {})
        explanations = []
        missing_data = []

        for col in FEATURE_COLUMNS:
            val = features.get(col)
            if val is None or (isinstance(val, float) and np.isnan(val)):
                missing_data.append(
                    f"{FEATURE_LABELS[col]}: Missing from live source; imputed using model median."
                )
                continue

            imp = float(importances.get(col, 0.1))
            baseline = SAFE_BASELINE[col]
            direction = FEATURE_RISK_DIRECTION[col]
            scale = 60.0 if col == "estimated_duration_min" else (5.0 if "count" in col or "density" in col else 1.0)
            delta = (float(val) - baseline) / scale
            risk_impact = round(delta * direction * imp * 100.0, 1)

            source_tag = availability.get(col, "synthetic_baseline")
            explanations.append(
                {
                    "feature": col,
                    "label": FEATURE_LABELS[col],
                    "value": round(float(val), 3),
                    "model_importance": round(imp, 3),
                    "impact_direction": "increases_risk" if risk_impact > 0.4 else ("reduces_risk" if risk_impact < -0.4 else "neutral"),
                    "estimated_points": risk_impact,
                    "data_source": source_tag,
                }
            )

        explanations.sort(key=lambda item: abs(item["estimated_points"]), reverse=True)

        limitations = [
            "Model trained on a synthetic prototype baseline dataset rather than verified municipal crime feeds.",
            "Road lighting and pedestrian activity use corridor metadata where present and fallback assumptions when missing.",
            "Real-time conditions (temporary outages, weather, crowds) may differ from map and report records.",
        ]

        return {
            "risk_score": risk_score,
            "risk_level": risk_level,
            "model_type": self._metadata.get("model_type", "RandomForestRegressor"),
            "validation_mae": self._metadata.get("validation_mae"),
            "validation_r2": self._metadata.get("validation_r2"),
            "explanations": explanations,
            "missing_data": missing_data,
            "limitations": limitations,
            "data_provenance": {
                "training_data": "synthetic_prototype_baseline",
                "civic_reports": availability.get("community_report_density", "verified_database_records"),
                "routing_geometry": availability.get("routing_geometry", "openstreetmap_osrm_or_fallback"),
            },
        }
