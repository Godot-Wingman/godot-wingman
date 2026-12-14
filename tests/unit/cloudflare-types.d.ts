/** The one Cloudflare type the telemetry Worker uses, so the Worker can be type-checked and tested here. */
interface AnalyticsEngineDataset {
  writeDataPoint(event: { indexes?: string[]; blobs?: string[]; doubles?: number[] }): void;
}
