from typing import List
from fastapi import FastAPI
from pydantic import BaseModel
from app.analyzer import analyze_sentiment, detect_latency_anomalies

app = FastAPI(title="SaaS API Platform — Python AI Telemetry Service", version="1.0.0")


class AnomalyRequest(BaseModel):
    latenciesMs: List[float]
    zThreshold: float = 2.0


class SentimentRequest(BaseModel):
    text: str


@app.get("/ai/health")
def health():
    return {"status": "UP", "service": "saas-api-platform-ai-python", "runtime": "Python 3 / FastAPI"}


@app.post("/ai/detect-anomaly")
def detect_anomaly(req: AnomalyRequest):
    return {"code": 1000, "data": detect_latency_anomalies(req.latenciesMs, req.zThreshold)}


@app.post("/ai/analyze-sentiment")
def sentiment(req: SentimentRequest):
    return {"code": 1000, "data": analyze_sentiment(req.text)}
