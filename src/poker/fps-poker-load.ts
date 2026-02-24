/**
 * FPS Poker k6 load test: allocate_session → FPS steps (get_balance, credit_funds, buyin_chips, tournament_buyin, etc.).
 * Session token from allocate_session is sent in Authorization header for all FPS calls.
 *
 * Env: FPS_API, FSM_API, STEPS (comma list), DURATION, RPS, TOTAL_USERS, RAMP_UP, TWO_PHASES, P95_MS, TEST_NAME, REPORT_PATH, LOG_FAILED_RESPONSES.
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { initMetrics, steps } from '../../metrics/metrics';
import {
  buildGetBalanceRequest,
  buildCreditFundsRequest,
  buildBuyinChipsRequest,
  buildLeaveTableRequest,
  buildTournamentBuyinRequest,
  buildTournamentWinningsRequest,
  buildTournamentExitRequest,
} from './fps-request-builder';
import {
  generateLoginTokenDict,
  generateGeopacket,
  buildAllocateSessionRequest,
} from './session-helper';
import { buildHtmlReport } from './html-report';

const POKER_STEP_NAMES = [
  'allocate_session',
  'get_balance',
  'credit_funds',
  'buyin_chips',
  'leave_table',
  'tournament_buyin',
  'tournament_winnings',
  'tournament_exit',
];

export const options = (() => {
  /** Parse duration string: "13m" = 780s, "3m" = 180s, "60" or "60s" = 60s, "2m30s" = 150s. */
  function parseDurationSec(value: string | undefined): number {
    if (value == null || value === '') return 0;
    const s = String(value).trim().toLowerCase();
    let total = 0;
    const mMatch = s.match(/(\d+)\s*m/);
    if (mMatch) total += parseInt(mMatch[1], 10) * 60;
    const sMatch = s.match(/(\d+)\s*s?\s*$/);
    if (sMatch) total += parseInt(sMatch[1], 10);
    else if (!mMatch && /^\d+$/.test(s)) total = parseInt(s, 10); // plain number = seconds
    return total || 0;
  }

  const durationSec = parseDurationSec(__ENV.DURATION) || 60;
  const rps = parseFloat(__ENV.RPS || '10');
  const totalUsers = parseInt(__ENV.TOTAL_USERS || '100', 10);
  const rampUpSec = parseDurationSec(__ENV.RAMP_UP) || null;
  const twoPhases = __ENV.TWO_PHASES === 'true';
  const p95Ms = parseInt(__ENV.P95_MS || '3000', 10);

  initMetrics(POKER_STEP_NAMES);

  const vus = Math.max(1, totalUsers);
  const scenario: Record<string, unknown> = {};

  if (twoPhases && __ENV.PHASE1_DURATION != null && __ENV.PHASE2_DURATION != null) {
    const p1 = parseDurationSec(__ENV.PHASE1_DURATION);
    const p2 = parseDurationSec(__ENV.PHASE2_DURATION);
    scenario.phase1 = { executor: 'constant-arrival-rate', rate: rps, timeUnit: '1s', duration: `${p1}s`, preAllocatedVUs: vus };
    scenario.phase2 = { executor: 'constant-arrival-rate', rate: rps, timeUnit: '1s', duration: `${p2}s`, startTime: `${p1}s`, preAllocatedVUs: vus };
  } else if (rampUpSec != null && rampUpSec > 0 && durationSec > 0) {
    scenario.ramp_then_steady = {
      executor: 'ramping-arrival-rate',
      startRate: 0,
      timeUnit: '1s',
      preAllocatedVUs: vus,
      maxVUs: vus,
      stages: [
        { duration: `${Math.min(rampUpSec, durationSec)}s`, target: rps },
        ...(durationSec > rampUpSec ? [{ duration: `${durationSec - rampUpSec}s`, target: rps }] : []),
      ],
    };
  } else {
    scenario.steady = {
      executor: 'constant-arrival-rate',
      rate: rps,
      timeUnit: '1s',
      duration: `${durationSec}s`,
      preAllocatedVUs: vus,
    };
  }

  const stepNames = POKER_STEP_NAMES;
  const thresholds: Record<string, unknown> = {
    'http_req_duration': [`p(95)<${p95Ms}`],
    'http_req_failed': ['rate<0.1'],
  };
  for (const name of stepNames) {
    thresholds[`http_req_duration_${name}`] = [`p(95)<${p95Ms}`];
    thresholds[`http_req_failed_${name}`] = ['rate<0.1'];
  }

  return {
    scenarios: scenario,
    thresholds,
  };
})();

const FPS_API = __ENV.FPS_API || 'https://fps.prf.use1.casino.fndlint.net';
const FSM_API = __ENV.FSM_API || 'https://fsm.prf.use1.casino.fndlint.net';

const STEPS_ENV = (__ENV.STEPS || '').trim();
const stepsSet = STEPS_ENV
  ? new Set(STEPS_ENV.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
  : null;

function shouldRun(step: string): boolean {
  if (stepsSet == null) return true;
  return stepsSet.has(step.toLowerCase());
}

const preAllocatedUserId = __ENV.USER_ID != null ? String(__ENV.USER_ID).trim() : null;
const userPool = preAllocatedUserId
  ? null
  : new SharedArray('user_ids', () => {
      const total = parseInt(__ENV.TOTAL_USERS || '100', 10);
      const ids: string[] = [];
      for (let i = 0; i < total; i++) {
        ids.push(String(Math.floor(1000000 + Math.random() * 1000000)));
      }
      return ids;
    });

function pickUserId(vuId: number, iter: number): string {
  if (preAllocatedUserId) return preAllocatedUserId;
  const pool = userPool as string[];
  return pool[(vuId + iter) % pool.length];
}

function bodyPreview(body: string | ArrayBuffer | null, maxLen = 500): string {
  if (body == null) return '(empty)';
  if (typeof body !== 'string') return '(ArrayBuffer)';
  return body.length > maxLen ? body.slice(0, maxLen) + '...' : body;
}

function allocateSession(userId: string): string | null {
  const login = generateLoginTokenDict(userId);
  const geolocationToken = generateGeopacket(userId);
  const body = buildAllocateSessionRequest(login, geolocationToken);
  const res = http.post(`${FSM_API}/fsm/api/v1/allocateSession`, body, {
    headers: { 'Content-Type': 'application/json' },
  });
  console.log(`[allocate_session] status=${res.status} body=${bodyPreview(res.body)}`);
  const stepMetrics = steps['allocate_session'];
  if (stepMetrics) {
    stepMetrics.count.add(1);
    stepMetrics.duration.add(res.timings.duration);
    stepMetrics.failed.add(res.status !== 200 ? 1 : 0);
    stepMetrics.sending.add(res.timings.sending);
    stepMetrics.waiting.add(res.timings.waiting);
    stepMetrics.receiving.add(res.timings.receiving);
  }
  if (res.status !== 200 && __ENV.LOG_FAILED_RESPONSES === 'true') {
    console.warn(`allocate_session failed: ${res.status} body=${bodyPreview(res.body, 200)}`);
  }
  if (res.status !== 200) return null;
  try {
    const bodyStr = typeof res.body === 'string' ? res.body : null;
    if (bodyStr == null) return null;
    const json = JSON.parse(bodyStr) as { sessionToken?: string };
    return json.sessionToken ?? null;
  } catch {
    return null;
  }
}

function recordStep(
  stepName: string,
  res: { status: number; body?: string | ArrayBuffer | null; timings: { duration: number; sending: number; waiting: number; receiving: number } }
) {
  const stepMetrics = steps[stepName];
  if (stepMetrics) {
    stepMetrics.count.add(1);
    stepMetrics.duration.add(res.timings.duration);
    stepMetrics.failed.add(res.status !== 200 ? 1 : 0);
    stepMetrics.sending.add(res.timings.sending);
    stepMetrics.waiting.add(res.timings.waiting);
    stepMetrics.receiving.add(res.timings.receiving);
  }
  console.log(`[${stepName}] status=${res.status} body=${bodyPreview(res.body ?? null)}`);
  if (res.status !== 200 && __ENV.LOG_FAILED_RESPONSES === 'true') {
    console.warn(`${stepName} failed: ${res.status}`);
  }
}

export default function () {
  const vuId = __VU;
  const iter = __ITER;
  const USER_ID = pickUserId(vuId, iter);

  let sessionToken: string | null = (__ENV.SESSION_TOKEN || '').trim() || null;

  if (shouldRun('allocate_session') && !sessionToken) {
    sessionToken = allocateSession(USER_ID);
    check(sessionToken != null, { 'allocate_session status ok': () => sessionToken != null });
    sleep(0.5);
  }

  if (!sessionToken) {
    sleep(1);
    return;
  }

  const fpsHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${sessionToken}`,
  };

  if (shouldRun('get_balance')) {
    const balanceBody = buildGetBalanceRequest(USER_ID, sessionToken);
    const balanceRes = http.post(
      `${FPS_API}/fps/api/v1/balance`,
      balanceBody,
      { headers: fpsHeaders }
    );
    recordStep('get_balance', balanceRes);
    check(balanceRes, { 'get_balance status ok': (r) => r.status === 200 });
    sleep(0.5);
  }

  if (shouldRun('credit_funds')) {
    const creditBody = buildCreditFundsRequest(USER_ID, sessionToken);
    const creditRes = http.post(
      `${FPS_API}/fps/api/v1/credit-funds`,
      creditBody,
      { headers: fpsHeaders }
    );
    recordStep('credit_funds', creditRes);
    check(creditRes, { 'credit_funds status ok': (r) => r.status === 200 });
    sleep(0.5);
  }

  if (shouldRun('buyin_chips') || shouldRun('leave_table')) {
    const buyinPayload = buildBuyinChipsRequest(USER_ID, sessionToken);
    const activityRef = buyinPayload.activityRef as string;
    const amount = buyinPayload.amount as number;

    if (shouldRun('buyin_chips')) {
      const buyinRes = http.post(
        `${FPS_API}/fps/api/v1/cash/adjust-chips`,
        JSON.stringify(buyinPayload),
        { headers: fpsHeaders }
      );
      recordStep('buyin_chips', buyinRes);
      check(buyinRes, { 'buyin_chips status ok': (r) => r.status === 200 });
    }

    if (shouldRun('leave_table')) {
      const leaveBody = buildLeaveTableRequest(USER_ID, activityRef, amount, 'game-0011', 'tableOne2', sessionToken);
      const leaveRes = http.post(
        `${FPS_API}/fps/api/v1/cash/leave-table`,
        leaveBody,
        { headers: fpsHeaders }
      );
      recordStep('leave_table', leaveRes);
      check(leaveRes, { 'leave_table status ok': (r) => r.status === 200 });
    }
    sleep(0.5);
  }

  if (shouldRun('tournament_buyin') || shouldRun('tournament_winnings') || shouldRun('tournament_exit')) {
    const tournamentPayload = buildTournamentBuyinRequest(USER_ID, sessionToken);
    const tournamentRef = tournamentPayload.tournamentRef as string;
    const tournamentActivityRef = tournamentPayload.activityRef as string;

    if (shouldRun('tournament_buyin')) {
      const tbRes = http.post(
        `${FPS_API}/fps/api/v1/tournament/buy-in`,
        JSON.stringify(tournamentPayload),
        { headers: fpsHeaders }
      );
      recordStep('tournament_buyin', tbRes);
      check(tbRes, { 'tournament_buyin status ok': (r) => r.status === 200 });
      if (shouldRun('tournament_winnings') || shouldRun('tournament_exit')) sleep(0.3);
    }

    if (shouldRun('tournament_winnings')) {
      const twBody = buildTournamentWinningsRequest(
        USER_ID,
        tournamentRef,
        tournamentActivityRef,
        undefined,
        sessionToken
      );
      const twRes = http.post(
        `${FPS_API}/fps/api/v1/tournament/winnings`,
        twBody,
        { headers: fpsHeaders }
      );
      recordStep('tournament_winnings', twRes);
      check(twRes, { 'tournament_winnings status ok': (r) => r.status === 200 });
    }

    if (shouldRun('tournament_exit')) {
      const teBody = buildTournamentExitRequest(USER_ID, tournamentRef, tournamentActivityRef, sessionToken);
      const teRes = http.post(
        `${FPS_API}/fps/api/v1/tournament/exit`,
        teBody,
        { headers: fpsHeaders }
      );
      recordStep('tournament_exit', teRes);
      check(teRes, { 'tournament_exit status ok': (r) => r.status === 200 });
    }
  }

  sleep(1);
}

function getReportPath(): string {
  if (__ENV.REPORT_PATH) return __ENV.REPORT_PATH;
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const name = (__ENV.TEST_NAME || '').trim();
  const suffix = name ? `-${name}` : '';
  return `history/report${suffix}-${ts}.html`;
}

export function handleSummary(data: unknown) {
  const htmlPath = getReportPath();
  const durationEnv = __ENV.DURATION ?? '';
  let runMode = 'Normal (single-phase)';
  if (__ENV.TWO_PHASES === 'true') runMode = 'Two-phase';
  else if (__ENV.RAMP_UP != null && __ENV.RAMP_UP !== '') runMode = 'Ramp then steady';
  const html = buildHtmlReport(data, POKER_STEP_NAMES, { durationEnv, runMode });
  return {
    stdout: `\nReport written to ${htmlPath}\n`,
    [htmlPath]: html,
  };
}
