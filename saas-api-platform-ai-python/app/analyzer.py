import math
from typing import Dict, List, Any

POSITIVE_WORDS = {
    "fast", "great", "excellent", "reliable", "smooth", "love", "awesome",
    "nhanh", "tốt", "tuyệt", "tiện", "ổn định", "hài lòng", "nhiệt tình",
}
NEGATIVE_WORDS = {
    "slow", "error", "timeout", "down", "broken", "fail", "bad", "crash",
    "chậm", "lỗi", "treo", "kém", "sập", "thất bại", "gián đoạn",
}


def detect_latency_anomalies(
    latencies_ms: List[float], z_threshold: float = 2.0
) -> Dict[str, Any]:
    if not latencies_ms:
        return {"count": 0, "meanMs": 0.0, "stdDevMs": 0.0, "anomalies": []}

    n = len(latencies_ms)
    mean = sum(latencies_ms) / n
    variance = sum((x - mean) ** 2 for x in latencies_ms) / n
    std_dev = math.sqrt(variance)

    anomalies = []
    for idx, val in enumerate(latencies_ms):
        z = (val - mean) / std_dev if std_dev > 0 else 0.0
        if z >= z_threshold:
            anomalies.append({
                "index": idx,
                "latencyMs": round(val, 2),
                "zScore": round(z, 2),
                "severity": "CRITICAL" if z >= 3.0 else "WARNING",
            })

    return {
        "count": n,
        "meanMs": round(mean, 2),
        "stdDevMs": round(std_dev, 2),
        "anomalyCount": len(anomalies),
        "anomalies": anomalies,
    }


def analyze_sentiment(text: str) -> Dict[str, Any]:
    lowered = (text or "").lower()
    pos_hits = sum(1 for w in POSITIVE_WORDS if w in lowered)
    neg_hits = sum(1 for w in NEGATIVE_WORDS if w in lowered)

    if pos_hits > neg_hits:
        label = "POSITIVE"
        confidence = min(0.99, 0.70 + 0.08 * (pos_hits - neg_hits))
    elif neg_hits > pos_hits:
        label = "NEGATIVE"
        confidence = min(0.99, 0.70 + 0.08 * (neg_hits - pos_hits))
    else:
        label = "NEUTRAL"
        confidence = 0.65

    return {
        "sentiment": label,
        "confidence": round(confidence, 3),
        "positiveSignals": pos_hits,
        "negativeSignals": neg_hits,
    }
