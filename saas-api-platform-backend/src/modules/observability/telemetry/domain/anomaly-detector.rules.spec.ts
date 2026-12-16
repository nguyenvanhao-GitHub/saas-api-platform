import { AnomalyDetectorRules } from './anomaly-detector.rules';

describe('AnomalyDetectorRules (Domain)', () => {
  it('detects latency spikes using statistical Z-score threshold', () => {
    const samples = [20, 22, 19, 21, 23, 20, 18, 22, 21, 250];
    const result = AnomalyDetectorRules.detectLatencySpikes(samples, 2.0);
    expect(result.anomalyCount).toBe(1);
    expect(result.anomalies[0].index).toBe(9);
    expect(result.anomalies[0].latencyMs).toBe(250);
  });
});
