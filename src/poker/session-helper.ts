/**
 * Session / allocate-session helpers – ported from casino-performance-testing
 * base_test_poker._allocate_new_session + fgp_helpers.generate_login_token_dict
 * Uses same fake auth/login tokens and payload shape so FSM accepts in test env.
 */

function generateRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function now(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Same structure as fgp_helpers.generate_login_token_dict (fake tokens for perf env). */
export function generateLoginTokenDict(userId: string | number): {
  user_id: string | number;
  game_gan_id: number;
  game_uid: string;
  auth_token: string;
  login_token: string;
} {
  const r = () => Math.floor(Math.random() * (99000 - 10000 + 1)) + 10000;
  return {
    user_id: userId,
    game_gan_id: Math.floor(Math.random() * (888 - 111 + 1)) + 111,
    game_uid: `Locust_${r()}`,
    auth_token: `Locust__FSM_Auth_Token_${r()}dedcvfrsfsgsdffsxUASMJDSIh0XhiA2oooiqbVubtQhAog_NilghidT0rOzic5pg626rVFpZMqfvcs9uWlARwB1QjSQ26JEzA3THGkC6cVstcxTPIjViyrfs4tMg2LWgfh27e5SKr7MvlBZWwA4wzzk8A3WAKzkzUzliwv1hgoP7qeQfUUWCjGj72hASPgXvNe3N1c0TYmT6xOtGZzPTRgt0HFOCVtVwuZJTpD8Ifka_Cj-VZaw.vuNctnoXCZuGpd9ij1jXMdNd0TtHg4j86dHl7l_jwA1wsFdZh3fgL1d5EJqw4jRdH9wH-HkkeWa0fsVvv4GmcBK5KgtK6uC62jlB4vmaQBccM8KySSxUASMJDSIh0XhiA2oooiqbVubtQhAog_NilghidT0rOzic5pg626rVFpZMqfvcs9uWlARwB1QjSQ26JEzA3THGkC6cVstcxTPIjViyrfs4tMg2LWgfh27e5SKr7MvlBZWwA4wzzk8A3WAKzkzUzliwv1hgoP7qeQfUUWCjGj72hASPgXvNe3N1c0TYmT6xOtGZzPTRgt0HFOCVtVwuZJTpD8Ifka_Cj-VZaw`,
    login_token: `Locust__FSM_Login_Token_${r()}dstrgerfvcddfghstdrgxUASMJDSIh0XhiA2oooiqbVubtQhAog_NilghidT0rOzic5pg626rVFpZMqfvcs9uWlARwB1QjSQ26JEzA3THGkC6cVstcxTPIjViyrfs4tMg2LWgfh27e5SKr7MvlBZWwA4wzzk8A3WAKzkzUzliwv1hgoP7qeQfUUWCjGj72hASPgXvNe3N1c0TYmT6xOtGZzPTRgt0HFOCVtVwuZJTpD8Ifka_Cj-VZaw.xHIODZIuavoMoyjF3GVZ7ogq6yyGlU2TK0u9T0O33hfIeOCD30Bu14O445o4aJ-E1cHDfssGY1rng1qZyYKRq3931VZD6ATB6YzKuigBp3zF8NSruEXuJp_oY4lP4kBnv3K5n7XAvQSV8sjZl0ShYeRGoXFifJhOM4PZIqkKLv2i1faM9sSQJCe9kSZlsgtkD2qbV1ZSHMb0VPsnyhcLbarnvpfIhYpofeNaVAOYv8i5ccwE7wqaXHmNXV_MUDPrItPlCCvqBuQl1ZOnO0a11HatuheKtJgw0I22RFNrrY-X_48gPGSNsQhjgwU35KVHA-fQxQMxoqS1609h82wcyA`,
  };
}

/** Fake geopacket for non-prod (old project uses get_geopacket(user_id, session_id, state) for perf). */
export function generateGeopacket(_userId: string | number, _sessionId?: string | number): string {
  return `Locust_GeoPacket_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Build FSM allocateSession request body – same shape as base_test_poker._allocate_new_session.
 */
export function buildAllocateSessionRequest(
  userLogin: ReturnType<typeof generateLoginTokenDict>,
  geolocationToken: string,
  providerId = 'gp-ig'
): string {
  const userId = userLogin.user_id;
  const sessionId = (userLogin as { session_id?: string | number }).session_id ?? userId;
  const userIdInt = typeof userId === 'string' && /^\d+$/.test(userId) ? parseInt(userId, 10) : userId;
  const sessionIdInt = typeof sessionId === 'string' && /^\d+$/.test(sessionId) ? parseInt(sessionId, 10) : sessionId;
  const ganId = typeof userLogin.game_gan_id === 'number' ? userLogin.game_gan_id : 123;

  const body = {
    requestId: generateRequestId(),
    sessionId: String(sessionId),
    timestamp: now(),
    userId: userIdInt,
    ganId: ganId,
    gamingSession: {
      authToken: userLogin.auth_token,
      loginToken: userLogin.login_token,
      geolocationToken: geolocationToken,
      sessionCode: 'PostManCode',
      platform: 'IOS',
      product: 'POKER',
      accountSessionId: sessionIdInt,
    },
    channel: 'promotions',
    device: 'Samsung galaxy',
    gameUid: userLogin.game_uid,
    placement: 'search',
    providerId: providerId,
    jackpotMode: false,
  };
  return JSON.stringify(body);
}
