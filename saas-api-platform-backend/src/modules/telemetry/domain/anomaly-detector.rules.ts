export interface LatencyAnomalyResult {
  count: number;
  meanMs: number;
  stdDevMs: number;
  anomalyCount: number;
  anomalies: Array<{
    index: number;
    latencyMs: number;
    zScore: number;
    severity: 'WARNING' | 'CRITICAL';
  }>;
}

export class AnomalyDetectorRules {
  static detectLatencySpikes(
    latenciesMs: number[],
    zThreshold = 2.0,
  ): LatencyAnomalyResult {
    if (!latenciesMs.length) {
      return { count: 0, meanMs: 0, stdDevMs: 0, anomalyCount: 0, anomalies: [] };
    }
    const n = latenciesMs.length;
    const mean = latenciesMs.reduce((a, b) => a + b, 0) / n;
    const variance =
      latenciesMs.reduce((acc, x) => acc + (x - mean) ** 2, 0) / n;
    const stdDev = Math.sqrt(variance);

    const anomalies: LatencyAnomalyResult['anomalies'] = [];
    latenciesMs.forEach((val, index) => {
      const z = stdDev > 0 ? (val - mean) / stdDev : 0;
      if (z >= zThreshold) {
        anomalies.push({
          index,
          latencyMs: Number(val.toFixed(2)),
          zScore: Number(z.toFixed(2)),
          severity: z >= 3.0 ? 'CRITICAL' : 'WARNING',
        });
      }
    });

    return {
      count: n,
      meanMs: Number(mean.toFixed(2)),
      stdDevMs: Number(stdDev.toFixed(2)),
      anomalyCount: anomalies.length,
      anomalies,
    };
  }
}
