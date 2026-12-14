"""Safe route generation and Scikit-learn Random Forest scoring service."""

from __future__ import annotations

import math
from pathlib import Path
import sys
import httpx
from sqlalchemy.orm import Session

from app.core.config import PROJECT_ROOT
from app.models.models import CivicReport

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from ai_engine.src.predictor import RouteRiskPredictor  # noqa: E402

_predictor = RouteRiskPredictor(base_dir=PROJECT_ROOT / "ai_engine")


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def compute_night_exposure(travel_hour: int) -> float:
    if 21 <= travel_hour or travel_hour <= 4:
        return 1.0
    if 18 <= travel_hour <= 20 or 5 <= travel_hour <= 6:
        return 0.6
    return 0.15


def _fetch_osrm_routes(
    start_lat: float,
    start_lng: float,
    end_lat: float,
    end_lng: float,
) -> tuple[list[dict], str]:
    """Query public OSRM OpenStreetMap routing API; return offline corridor alternatives if unreachable."""
    url = (
        f"https://router.project-osrm.org/route/v1/foot/"
        f"{start_lng},{start_lat};{end_lng},{end_lat}"
        f"?alternatives=true&overview=full&geometries=geojson"
    )
    try:
        resp = httpx.get(url, timeout=4.5)
        if resp.status_code == 200:
            data = resp.json()
            routes = data.get("routes") or []
            if routes:
                parsed = []
                for idx, r in enumerate(routes[:3]):
                    coords = [[c[1], c[0]] for c in r["geometry"]["coordinates"]]
                    parsed.append(
                        {
                            "route_id": f"osrm-{idx + 1}",
                            "name": "Main OpenStreetMap Corridor" if idx == 0 else f"Alternative OSM Corridor {idx}",
                            "distance_km": round(r["distance"] / 1000.0, 2),
                            "duration_min": round(max(2.0, r["duration"] / 60.0), 1),
                            "coordinates": coords,
                            "corridor_profile": "primary" if idx == 0 else ("secondary" if idx == 1 else "shortcut"),
                        }
                    )
                return parsed, "openstreetmap_osrm"
    except Exception:
        pass

    # Deterministic offline geometric corridor fallback when external OSRM is unavailable
    base_dist_m = max(350.0, haversine_m(start_lat, start_lng, end_lat, end_lng))
    mid_lat = (start_lat + end_lat) / 2.0
    mid_lng = (start_lng + end_lng) / 2.0
    dlat = end_lat - start_lat
    dlng = end_lng - start_lng
    # Perpendicular offset scaled gently to route span
    span = math.hypot(dlat, dlng) or 0.01
    perp_lat = -dlng / span
    perp_lng = dlat / span
    offset = min(0.012, max(0.0025, span * 0.22))

    def make_arc(sign: float, mult: float) -> list[list[float]]:
        pts = []
        for t in [0.0, 0.25, 0.5, 0.75, 1.0]:
            bell = math.sin(math.pi * t)
            pts.append(
                [
                    round(start_lat + dlat * t + sign * perp_lat * offset * mult * bell, 6),
                    round(start_lng + dlng * t + sign * perp_lng * offset * mult * bell, 6),
                ]
            )
        return pts

    direct_km = round((base_dist_m * 1.12) / 1000.0, 2)
    main_km = round((base_dist_m * 1.28) / 1000.0, 2)
    bypass_km = round((base_dist_m * 1.38) / 1000.0, 2)

    fallback = [
        {
            "route_id": "corridor-main",
            "name": "Primary Illuminated Boulevard (Est.)",
            "distance_km": main_km,
            "duration_min": round((main_km / 4.5) * 60.0, 1),
            "coordinates": make_arc(1.0, 1.0),
            "corridor_profile": "primary",
        },
        {
            "route_id": "corridor-direct",
            "name": "Direct Inner Street Connector (Est.)",
            "distance_km": direct_km,
            "duration_min": round((direct_km / 4.8) * 60.0, 1),
            "coordinates": make_arc(0.0, 0.0),
            "corridor_profile": "shortcut",
        },
        {
            "route_id": "corridor-bypass",
            "name": "Transit & Commercial Bypass (Est.)",
            "distance_km": bypass_km,
            "duration_min": round((bypass_km / 4.6) * 60.0, 1),
            "coordinates": make_arc(-1.0, 1.15),
            "corridor_profile": "secondary",
        },
    ]
    return fallback, "offline_geometric_fallback"


def _sample_route_points(coords: list[list[float]], max_samples: int = 20) -> list[list[float]]:
    if len(coords) <= max_samples:
        return coords
    step = max(1, len(coords) // max_samples)
    return coords[::step] + [coords[-1]]


def _nearby_civic_reports(
    coords: list[list[float]],
    reports: list[CivicReport],
    radius_m: float = 450.0,
) -> list[dict]:
    sampled = _sample_route_points(coords)
    matched = []
    for rep in reports:
        min_d = min(haversine_m(pt[0], pt[1], rep.latitude, rep.longitude) for pt in sampled)
        if min_d <= radius_m:
            matched.append(
                {
                    "report_id": rep.id,
                    "category": rep.category,
                    "description": rep.description,
                    "latitude": rep.latitude,
                    "longitude": rep.longitude,
                    "verification_status": rep.verification_status,
                    "distance_m": round(min_d, 1),
                }
            )
    matched.sort(key=lambda r: r["distance_m"])
    return matched


def predict_routes_for_trip(
    db: Session,
    start_lat: float,
    start_lng: float,
    end_lat: float,
    end_lng: float,
    travel_hour: int,
) -> dict:
    raw_routes, routing_source = _fetch_osrm_routes(start_lat, start_lng, end_lat, end_lng)
    active_reports = (
        db.query(CivicReport)
        .filter(
            CivicReport.is_hidden == False,  # noqa: E712
            CivicReport.verification_status.in_(["pending", "verified"]),
        )
        .all()
    )

    night_exposure = compute_night_exposure(travel_hour)
    scored_routes = []

    profile_defaults = {
        "primary": {
            "street_lighting_score": 0.86,
            "road_class_score": 0.92,
            "pedestrian_activity_score": 0.82 if night_exposure < 0.8 else 0.55,
            "historical_incident_index": 0.18,
        },
        "secondary": {
            "street_lighting_score": 0.68,
            "road_class_score": 0.65,
            "pedestrian_activity_score": 0.58 if night_exposure < 0.8 else 0.35,
            "historical_incident_index": 0.28,
        },
        "shortcut": {
            "street_lighting_score": 0.38,
            "road_class_score": 0.32,
            "pedestrian_activity_score": 0.28 if night_exposure < 0.8 else 0.15,
            "historical_incident_index": 0.44,
        },
    }

    for r in raw_routes:
        nearby = _nearby_civic_reports(r["coordinates"], active_reports)
        dist_km = max(0.3, r["distance_km"])
        report_density = round(len(nearby) / dist_km, 3)
        verified_hazards = sum(1 for item in nearby if item["verification_status"] == "verified")
        # Poor lighting reports directly lower estimated street lighting coverage
        lighting_penalties = sum(
            0.12 for item in nearby if item["category"] == "Poor street lighting"
        )

        prof = profile_defaults[r["corridor_profile"]]
        lighting_val = max(0.05, round(prof["street_lighting_score"] - lighting_penalties, 3))

        features = {
            "street_lighting_score": lighting_val,
            "night_exposure": night_exposure,
            "estimated_duration_min": r["duration_min"],
            "community_report_density": report_density,
            "verified_hazard_count": float(verified_hazards),
            "historical_incident_index": prof["historical_incident_index"],
            "road_class_score": prof["road_class_score"],
            "pedestrian_activity_score": prof["pedestrian_activity_score"],
        }

        availability = {
            "street_lighting_score": "corridor_estimate_adjusted_by_civic_reports",
            "night_exposure": "user_selected_travel_hour",
            "estimated_duration_min": routing_source,
            "community_report_density": "live_database_civic_reports",
            "verified_hazard_count": "live_database_civic_reports",
            "historical_incident_index": "synthetic_prototype_baseline",
            "road_class_score": "corridor_estimate",
            "pedestrian_activity_score": "corridor_estimate",
            "routing_geometry": routing_source,
        }

        prediction = _predictor.predict(features=features, data_availability=availability)
        scored_routes.append(
            {
                "route_id": r["route_id"],
                "name": r["name"],
                "is_recommended_safer": False,
                "distance_km": r["distance_km"],
                "estimated_duration_min": r["duration_min"],
                "coordinates": r["coordinates"],
                "risk_score": prediction["risk_score"],
                "risk_level": prediction["risk_level"],
                "model_type": prediction["model_type"],
                "explanations": prediction["explanations"],
                "hazard_warnings": nearby,
                "missing_data": prediction["missing_data"],
                "limitations": prediction["limitations"],
                "data_provenance": prediction["data_provenance"],
            }
        )

    if scored_routes:
        min_idx = min(range(len(scored_routes)), key=lambda i: scored_routes[i]["risk_score"])
        scored_routes[min_idx]["is_recommended_safer"] = True

    return {
        "routing_source": routing_source,
        "model_disclaimer": (
            "Prototype AI risk scores use a Scikit-learn Random Forest model trained on synthetic "
            "baseline data combined with live database civic reports. Predictions cannot guarantee safety."
        ),
        "routes": scored_routes,
    }
