/**
 * Build HTML report from k6 handleSummary data.
 * Uses metrics and root_group (checks) from the summary object.
 */

interface MetricValues {
  avg?: number;
  min?: number;
  max?: number;
  med?: number;
  'p(95)'?: number;
  rate?: number;
  passes?: number;
  fails?: number;
  count?: number;
  value?: number;
}

interface MetricEntry {
  values?: MetricValues;
  thresholds?: Record<string, { ok: boolean }>;
}

interface SummaryData {
  metrics?: Record<string, MetricEntry>;
  root_group?: {
    groups?: unknown[];
    checks?: { passes: number; fails: number };
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatVal(v: number | undefined): string {
  if (v == null || Number.isNaN(v)) return '—';
  return String(Number.isInteger(v) ? v : Math.round(v * 100) / 100);
}

export function buildHtmlReport(
  data: unknown,
  stepNames: string[],
  opts?: { durationEnv?: string; runMode?: string }
): string {
  const durationEnv = opts?.durationEnv ?? '';
  const runModeLabel = opts?.runMode ?? 'Normal (single-phase)';
  const d = data as SummaryData;
  const metrics = d.metrics || {};
  const rootChecks = d.root_group?.checks;

  const durationSec = (durationEnv != null && durationEnv !== '') ? durationEnv : (metrics['iteration_duration']?.values ? formatVal(metrics['iteration_duration'].values.avg) : '—');
  const runMode = runModeLabel;

  const stepsWithRequests = new Set<string>();
  for (const name of stepNames) {
    const countMetric = metrics[`http_req_count_${name}`];
    const total = countMetric?.values != null
      ? (Number((countMetric.values as MetricValues).count ?? (countMetric.values as MetricValues).value) || 0)
      : 0;
    if (total > 0) stepsWithRequests.add(name);
  }

  const thresholdRows: string[] = [];
  const allThresholdMetrics = new Set<string>([
    'http_req_duration',
    'http_req_failed',
    ...Array.from(stepsWithRequests).flatMap((n) => [`http_req_duration_${n}`, `http_req_failed_${n}`]),
  ]);
  for (const name of Array.from(allThresholdMetrics).sort()) {
    const m = metrics[name];
    if (!m) continue;
    const values = m.values || {};
    const rate = values.rate ?? values.passes ?? values.fails;
    const actual = rate != null ? formatVal(rate as number) : (values['p(95)'] != null ? formatVal(values['p(95)']) : '—');
    const th = m.thresholds;
    const ok = th && typeof th === 'object' ? Object.values(th).every((t) => t?.ok !== false) : true;
    const thresholdStr = name.includes('duration') ? 'p(95)<3000' : 'rate<0.1';
    const cls = ok ? 'pass' : 'fail';
    thresholdRows.push(
      `<tr class="${cls}"><td>${escapeHtml(name)}</td><td><code>${escapeHtml(thresholdStr)}</code></td><td>${ok ? '✓ Pass' : '✗ Fail'}</td><td>${escapeHtml(actual)}</td></tr>`
    );
  }

  const checkRows: string[] = [];
  if (rootChecks && typeof rootChecks.passes === 'number' && typeof rootChecks.fails === 'number') {
    const total = rootChecks.passes + rootChecks.fails;
    checkRows.push(
      `<tr><td>checks</td><td>${rootChecks.passes}</td><td>${rootChecks.fails}</td><td>${total}</td></tr>`
    );
  }
  const checksMetric = metrics['checks'];
  if (checksMetric?.values && checkRows.length === 0) {
    const v = checksMetric.values as MetricValues & { passes?: number; fails?: number };
    const passes = v.passes ?? 0;
    const fails = v.fails ?? 0;
    checkRows.push(`<tr><td>checks</td><td>${passes}</td><td>${fails}</td><td>${passes + fails}</td></tr>`);
  }

  const stepRequestRows: string[] = [];
  for (const name of stepNames) {
    const countMetric = metrics[`http_req_count_${name}`];
    const failedMetric = metrics[`http_req_failed_${name}`];
    const total = countMetric?.values != null
      ? (Number((countMetric.values as MetricValues).count ?? (countMetric.values as MetricValues).value) || 0)
      : 0;
    if (total === 0) continue;
    const failRate = failedMetric?.values?.rate;
    const fails = typeof failRate === 'number' ? Math.round(total * failRate) : 0;
    const passes = total - fails;
    stepRequestRows.push(
      `<tr><td>${escapeHtml(name)}</td><td>${passes}</td><td>${fails}</td><td>${total}</td></tr>`
    );
  }

  const stepDurationRows: string[] = [];
  for (const name of stepNames) {
    if (!stepsWithRequests.has(name)) continue;
    const m = metrics[`http_req_duration_${name}`];
    const v = m?.values || {};
    stepDurationRows.push(
      `<tr><td>${escapeHtml(name)}</td><td>${formatVal(v.avg)}</td><td>${formatVal(v.min)}</td><td>${formatVal(v.max)}</td><td>${formatVal(v['p(95)'])}</td><td>—</td></tr>`
    );
  }

  const allMetricNames = Object.keys(metrics).sort();
  const metricsRows: string[] = [];
  const overallMetricNames = new Set([
    'iterations', 'iteration_duration', 'http_reqs', 'http_req_duration', 'http_req_failed',
    'checks', 'vus', 'vus_max',
  ]);
  for (const name of allMetricNames) {
    if (overallMetricNames.has(name)) {
      const m = metrics[name];
      const v = m?.values || {};
      const type = (m as { type?: string }).type || '—';
      metricsRows.push(
        `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(String(type))}</td><td>${formatVal(v.avg)}</td><td>${formatVal(v.min)}</td><td>${formatVal(v.max)}</td><td>${formatVal(v.rate)}</td></tr>`
      );
      continue;
    }
    const stepSuffix = stepNames.find((s) =>
      name === `http_req_duration_${s}` || name === `http_req_failed_${s}` ||
      name === `http_req_count_${s}` || name === `http_req_sending_${s}` ||
      name === `http_req_waiting_${s}` || name === `http_req_receiving_${s}`
    );
    if (stepSuffix != null && stepsWithRequests.has(stepSuffix)) {
      const m = metrics[name];
      const v = m?.values || {};
      const type = (m as { type?: string }).type || '—';
      metricsRows.push(
        `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(String(type))}</td><td>${formatVal(v.avg)}</td><td>${formatVal(v.min)}</td><td>${formatVal(v.max)}</td><td>${formatVal(v.rate)}</td></tr>`
      );
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Poker Performance Test Report</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 1.5rem; background: #1a1a2e; color: #eaeaea; }
    h1 { margin-top: 0; }
    h2 { margin-top: 2rem; border-bottom: 1px solid #444; padding-bottom: 0.25rem; }
    h3 { margin-top: 1.5rem; font-size: 1.1rem; }
    table { width: 100%; border-collapse: collapse; margin-top: 0.5rem; }
    th, td { text-align: left; padding: 0.5rem 0.75rem; border: 1px solid #333; }
    th { background: #16213e; }
    tr.pass { background: rgba(0,200,100,0.1); }
    tr.fail { background: rgba(255,80,80,0.15); }
    code { background: #333; padding: 0.1em 0.3em; border-radius: 3px; font-size: 0.9em; }
    .meta { color: #888; margin-bottom: 1rem; }
    .metrics-block { margin-bottom: 2rem; padding: 1rem 1.25rem; border-radius: 8px; background: rgba(255,255,255,0.03); }
    .metrics-block-overall { border-left: 4px solid #4a6fa5; }
    .metrics-block-phase { border-left: 4px solid #6b8c5e; }
  </style>
</head>
<body>
  <h1>Poker Performance Test Report</h1>
  <p class="meta">Generated after k6 run. Test duration: <strong>${escapeHtml(durationSec)}s</strong> · Run mode: <strong>${escapeHtml(runMode)}</strong></p>

  <h2>Thresholds</h2>
  <table>
    <thead><tr><th>Metric</th><th>Threshold</th><th>Status</th><th>Actual</th></tr></thead>
    <tbody>${thresholdRows.join('')}</tbody>
  </table>

  <h2>Checks</h2>
  <table>
    <thead><tr><th>Check</th><th>Passes</th><th>Fails</th><th>Total</th></tr></thead>
    <tbody>${checkRows.length ? checkRows.join('') : '<tr><td colspan="4">—</td></tr>'}</tbody>
  </table>

  <h2>Per-step requests</h2>
  <table>
    <thead><tr><th>Step</th><th>Passed</th><th>Failed</th><th>Total</th></tr></thead>
    <tbody>${stepRequestRows.length ? stepRequestRows.join('') : '<tr><td colspan="4">No step requests recorded.</td></tr>'}</tbody>
  </table>

  <h2>Per-step duration</h2>
  <section class="metrics-block metrics-block-phase">
  <h3>Per-step duration</h3>
  <p class="meta">Response duration for each API/step (from custom metrics).</p>
  <table>
    <thead><tr><th>Step</th><th>avg (ms)</th><th>min (ms)</th><th>max (ms)</th><th>p95 (ms)</th><th>rate</th></tr></thead>
    <tbody>${stepDurationRows.length ? stepDurationRows.join('') : '<tr><td colspan="6">No step duration data.</td></tr>'}</tbody>
  </table>
  </section>

  <h2>Metrics</h2>
  <p class="meta">Overall metrics and per-step metrics for steps that ran.</p>
  <table>
    <thead><tr><th>Metric</th><th>Type</th><th>avg</th><th>min</th><th>max</th><th>rate</th></tr></thead>
    <tbody>${metricsRows.join('')}</tbody>
  </table>
</body>
</html>`;
}
