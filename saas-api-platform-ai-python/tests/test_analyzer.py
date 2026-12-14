import unittest
from app.analyzer import analyze_sentiment, detect_latency_anomalies


class TestTelemetryAnalyzer(unittest.TestCase):
    def test_detect_latency_anomalies_flags_spike(self):
        samples = [20, 22, 19, 21, 23, 20, 18, 22, 21, 240]
        res = detect_latency_anomalies(samples, z_threshold=2.0)
        self.assertEqual(res["anomalyCount"], 1)
        self.assertEqual(res["anomalies"][0]["index"], 9)
        self.assertEqual(res["anomalies"][0]["latencyMs"], 240)

    def test_analyze_sentiment_vi_and_en(self):
        pos = analyze_sentiment("API rất nhanh, ổn định và tiện lợi!")
        self.assertEqual(pos["sentiment"], "POSITIVE")

        neg = analyze_sentiment("Gateway timeout and slow error")
        self.assertEqual(neg["sentiment"], "NEGATIVE")


if __name__ == "__main__":
    unittest.main()
