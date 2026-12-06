"""
SALESNOVA Standalone FastAPI + Pandas/NumPy/Matplotlib/Seaborn Analytics Microservice.
Run locally alongside SALESNOVA when deploying with an external Python FastAPI worker:
    pip install -r python/requirements.txt
    uvicorn python.fastapi_service:app --host 0.0.0.0 --port 8000
"""

from io import BytesIO
from typing import Any, Dict, List, Optional
import base64

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from analytics_engine import analyze_metrics, clean_dataset, profile_dataset

app = FastAPI(title="SALESNOVA Python Analytics API", version="1.0.0")


class ProfileRequest(BaseModel):
    rows: List[Dict[str, Any]]
    mapping: Dict[str, str]


class CleanRequest(BaseModel):
    rows: List[Dict[str, Any]]
    mapping: Dict[str, str]
    enabledActions: List[str]


class AnalyzeRequest(BaseModel):
    items: List[Dict[str, Any]]


@app.get("/health")
def health():
    return {"status": "ok", "service": "salesnova-python-analytics"}


@app.post("/profile")
def api_profile(req: ProfileRequest):
    return profile_dataset(req.rows, req.mapping)


@app.post("/clean")
def api_clean(req: CleanRequest):
    return clean_dataset(req.rows, req.mapping, req.enabledActions)


@app.post("/analyze")
def api_analyze(req: AnalyzeRequest):
    return analyze_metrics(req.items)


@app.post("/charts/revenue-profit")
def api_chart(req: AnalyzeRequest):
    """Generates a Seaborn/Matplotlib revenue vs profit chart PNG (base64) when matplotlib is installed."""
    try:
        import matplotlib.pyplot as plt  # type: ignore
        import pandas as pd  # type: ignore
        import seaborn as sns  # type: ignore
    except ImportError as exc:
        raise HTTPException(status_code=501, detail="Install pandas, matplotlib, seaborn to render server charts.") from exc

    df = pd.DataFrame(req.items)
    if df.empty or "orderDate" not in df.columns:
        raise HTTPException(status_code=400, detail="Dataset items with orderDate required.")

    df["month"] = df["orderDate"].astype(str).str.slice(0, 7)
    monthly = df.groupby("month", as_index=False)[["sales", "profit"]].sum().sort_values("month")

    sns.set_theme(style="whitegrid")
    fig, ax = plt.subplots(figsize=(9, 4))
    ax.plot(monthly["month"], monthly["sales"], marker="o", color="#0B1530", linewidth=2.2, label="Revenue")
    ax.plot(monthly["month"], monthly["profit"], marker="s", color="#3B82F6", linewidth=2.2, label="Profit")
    ax.set_title("Monthly Revenue vs Profit")
    ax.legend()
    plt.xticks(rotation=35, ha="right")
    plt.tight_layout()

    buf = BytesIO()
    fig.savefig(buf, format="png", dpi=140)
    plt.close(fig)
    return {"imageBase64": base64.b64encode(buf.getvalue()).decode("utf-8")}
