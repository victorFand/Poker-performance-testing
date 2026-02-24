/**
 * FPS (Poker) API request payloads – ported from casino-performance-testing
 * fgp_product/helpers/fgp_fps_request_builder.py
 */

function generateRequestId(): string {
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function now(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function baseRequest(userId: string): Record<string, unknown> {
  return {
    requestId: generateRequestId(),
    timestamp: now(),
    rgs: 'PLAYTECH_POKER',
    userId,
  };
}

function randomHex(len: number): string {
  const chars = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * 16)];
  return out;
}

export function buildGetBalanceRequest(userId: string, sessionToken?: string): string {
  const req = sessionToken != null ? { ...baseRequest(userId), sessionToken } : baseRequest(userId);
  return JSON.stringify(req);
}

export function buildBuyinChipsRequest(
  userId: string,
  sessionToken: string,
  activityRef?: string,
  amount?: number
): Record<string, unknown> {
  const ref = activityRef ?? `activity-${randomHex(16)}`;
  const amt = amount ?? Math.floor(Math.random() * 100) + 1;
  const req = {
    ...baseRequest(userId),
    transactionRef: `poker:testR1ef799841121126${randomHex(8)}`,
    activityRef: ref,
    gameId: 'game-0011',
    tableRef: 'tableOne2',
    sessionToken: sessionToken,
    adjustmentType: 'ADDING_CHIPS',
    amount: amt,
    tableCommonGroupCode: 'tableCommonGroupCode',
  };
  return req;
}

export function buildLeaveTableRequest(
  userId: string,
  activityRef: string,
  amount: number,
  gameId = 'game-0011',
  tableRef = 'tableOne2',
  sessionToken?: string
): string {
  const req = {
    ...baseRequest(userId),
    transactionRef: `txn-${Math.abs(Math.floor(Math.random() * 1e6))}`,
    activityRef,
    gameId,
    tableRef,
    amount,
    activitySummary: {
      bet: Math.max(1, Math.floor(amount * 0.9) + 1),
      won: amount,
      rake: Math.floor(Math.random() * 5) + 1,
    },
    tableCommonGroupCode: 'tableCommonGroupCode',
    ...(sessionToken != null && { sessionToken }),
  };
  return JSON.stringify(req);
}

export function buildCreditFundsRequest(
  userId: string,
  sessionToken: string,
  amount?: number
): string {
  const amt = amount ?? Math.floor(Math.random() * 100) + 1;
  const req = {
    ...baseRequest(userId),
    transactionRef: `poker:${Math.abs(Math.floor(Math.random() * 1e10))}`,
    sessionToken: sessionToken,
    amount: amt,
    reason: { code: 'OTHER', message: 'mesage' },
  };
  return JSON.stringify(req);
}

export function buildTournamentBuyinRequest(
  userId: string,
  sessionToken: string,
  tournamentRef?: string,
  activityRef?: string,
  amount?: number
): Record<string, unknown> {
  const tRef = tournamentRef ?? `tournament-${randomHex(8)}`;
  const aRef = activityRef ?? `activity-${randomHex(16)}`;
  const amt = amount ?? Math.floor(Math.random() * 100) + 1;
  const req = {
    ...baseRequest(userId),
    type: 'BUY_IN',
    transactionRef: `poker:testRef${randomHex(10)}`,
    activityRef: aRef,
    gameId: 'game-001',
    tournamentRef: tRef,
    sessionToken: sessionToken,
    buyin: { amount: amt },
    tournamentCommonGroupCode: '123',
    fee: 0.01,
  };
  return req;
}

export function buildTournamentWinningsRequest(
  userId: string,
  tournamentRef: string,
  activityRef: string,
  amount?: number,
  sessionToken?: string
): string {
  const amt = amount ?? Math.floor(Math.random() * 100) + 1;
  const req = {
    ...baseRequest(userId),
    transactionRef: `poker-testRef${Math.abs(Math.floor(Math.random() * 1e6))}`,
    activityRef,
    gameId: 'game-001',
    tournamentRef,
    winnings: { amount: amt },
    bountyType: 'REGULAR',
    tournamentCommonGroupCode: '123',
    ...(sessionToken != null && { sessionToken }),
  };
  return JSON.stringify(req);
}

export function buildTournamentExitRequest(
  userId: string,
  tournamentRef: string,
  activityRef: string,
  sessionToken?: string
): string {
  const req = {
    ...baseRequest(userId),
    transactionRef: `poker:${randomHex(10)}`,
    activityRef,
    gameId: 'game-001',
    tournamentRef,
    tournamentCommonGroupCode: '123',
    ...(sessionToken != null && { sessionToken }),
  };
  return JSON.stringify(req);
}
