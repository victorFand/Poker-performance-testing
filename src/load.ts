import http from 'k6/http';
import { check, sleep } from 'k6';
import { initMetrics, steps } from '../metrics/metrics';

/**
 * Loading profile: ramp-up → sustain → optional spike → ramp-down
 * Adjust BASE_URL and stages to match your target (e.g. Poker API).
 */
const BASE_URL = __ENV.BASE_URL || 'https://httpbin.org';

initMetrics(['get']);

export const options = {
  stages: [
    { duration: '2m', target: 10 },   // Ramp-up to 10 VUs
    { duration: '1m', target: 10 },    // Sustain 10 VUs
    { duration: '20s', target: 30 },   // Ramp-up to 30 VUs
    { duration: '1m', target: 30 },    // Sustain 30 VUs
    { duration: '30s', target: 0 },    // Ramp-down to 0
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.1'],
  },
};

export default function (): void {
  const res = http.get(`${BASE_URL}/get`);
  const step = steps['get'];
  const timings = res.timings;
  step.duration.add(timings.duration);
  step.failed.add(res.status !== 200);
  step.sending.add(timings.sending);
  step.waiting.add(timings.waiting);
  step.receiving.add(timings.receiving);
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
