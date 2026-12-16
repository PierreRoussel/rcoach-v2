import {
  readHeartRateSamplesFromBridge,
  readHeartRateSummaryFromBridge,
} from '@/lib/health/health-connect-bridge'
import { isHealthConnectSyncEnabled } from '@/lib/health/health-connect-preferences'
import { samplesFromIso, type HeartRateSamplePoint } from '@/lib/workout/recap-metrics'

export type HeartRateRecap = {
  avgBpm: number
  maxBpm: number
  sampleCount: number
  /** Échantillons bruts, en secondes depuis le début de la séance. */
  samples: HeartRateSamplePoint[]
}

export async function readHeartRateSummary(
  startTime: string,
  endTime: string,
): Promise<HeartRateRecap | null> {
  if (!isHealthConnectSyncEnabled()) {
    return null
  }

  const [summary, rawSamples] = await Promise.all([
    readHeartRateSummaryFromBridge(startTime, endTime),
    readHeartRateSamplesFromBridge(startTime, endTime),
  ])
  if (summary.sampleCount <= 0 || summary.avgBpm == null || summary.maxBpm == null) {
    return null
  }

  return {
    avgBpm: summary.avgBpm,
    maxBpm: summary.maxBpm,
    sampleCount: summary.sampleCount,
    samples: samplesFromIso(rawSamples, startTime),
  }
}
