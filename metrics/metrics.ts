import { Trend, Rate, Counter } from 'k6/metrics';

export interface StepMetrics {
  duration: Trend;
  failed: Rate;
  count: Counter;
  sending: Trend;
  waiting: Trend;
  receiving: Trend;
}

export let steps: Record<string, StepMetrics> = {};

export function initMetrics(stepNames: string[]): void {
  steps = {};
  for (const name of stepNames) {
    steps[name] = {
      duration: new Trend(`http_req_duration_${name}`),
      failed: new Rate(`http_req_failed_${name}`),
      count: new Counter(`http_req_count_${name}`),
      sending: new Trend(`http_req_sending_${name}`),
      waiting: new Trend(`http_req_waiting_${name}`),
      receiving: new Trend(`http_req_receiving_${name}`),
    };
  }
}
