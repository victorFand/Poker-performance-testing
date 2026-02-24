export interface ScenarioEndpoint {
  method: string;
  url: string;
  params?: Record<string, string>;
  /** Always "Content-Type": "application/json" in practice */
  headers?: Record<string, string>;
  body?: unknown;
  expectedStatusCodes: number[];
}

export interface ScenarioStep {
  name: string;
  /** AWS region / server location (e.g. us-west-2) */
  location: string;
  endpoint: ScenarioEndpoint;
}

/** Optional two-phase load: first duration at first RPS, remainder at second RPS. Values can be overridden by .env (PHASE1_DURATION, PHASE1_RPS, PHASE2_RPS). */
export interface ScenarioPhase {
  duration: string;
  rps: number;
}

export interface Scenario {
  name: string;
  thresholds: Record<string, string[]>;
  steps: ScenarioStep[];
  /** Optional: two-phase load. Phase 1 duration + RPS; phase 2 uses remainder of test duration and its RPS. */
  phases?: [ScenarioPhase, ScenarioPhase];
}

export interface ScenarioFile {
  scenarios: Scenario[];
}
