# How users and env work in the old project (casino-performance-testing)

Summary of how the Locust poker tests get users and configuration, so you can mirror or adapt in PokerPerf (k6).

---

## Config / environment

- **Entry point**: Locust is started with `LocustRun(locust_config="./config.json")`.
- **config.json** (e.g. `casino/config.json`) contains:
  - `locust.test_config.product_environment` → path to the **environment .ini file** (e.g. `fgp_product/environment/fgp_perf_test.ini`)
  - `locust.test_config.tests` → path to the **weights/test .ini** (e.g. `fgp_product/weights/fgp_fps_poker_test.ini`)
- **FgpConfig** (fgp_config.py):
  - Reads `EnvConfig().product_environment` (from that locust config) to get the .ini path.
  - Uses **BasicConfigParser** on that .ini to get:
    - **Endpoints**: `fgp_get_endpoint("fsm_api")`, `fgp_get_endpoint("fps_api")`, etc.
    - **Data**: `user_count`, `user_prefix`, `location`, `production`, `environment`, and many game/provider settings.

### Allocate session vs test (FPS) URLs (old poker tests)

- **Allocate session base URL**: From `FgpConfig.fgp_get_endpoint("fsm_api")` → `.ini` value **`fsm_api`**.
  - In **base_test_poker.py**: `FsmClient(self, base_url=self.test_config.fgp_get_endpoint("fsm_api"))`.
  - **FsmClient** (fsm_fast_api_client.py) posts to path **`/fsm/api/v1/allocateSession`**.
  - **Full allocate session URL**: `https://fsm.prf.use1.casino.fndlint.net/fsm/api/v1/allocateSession` (from fgp_perf_test.ini).

- **Test (FPS) base URL**: From `FgpConfig.fgp_get_endpoint("fps_api")` → `.ini` value **`fps_api`**.
  - In **fgp_fps_poker_test.py**: `FpsClient(self, base_url=self.test_config.fgp_get_endpoint("fps_api"))`.
  - **FpsClient** (fps_fast_api_client.py) posts to paths like `/fps/api/v1/balance`, `/fps/api/v1/cash/adjust-chips`, etc.
  - **Full FPS base URL**: **`https://fps.prf.use1.casino.fndlint.net`** (from fgp_perf_test.ini).

So: **allocate session** = `fsm_api` + `/fsm/api/v1/allocateSession`; **poker test calls** = `fps_api` + `/fps/api/v1/...`.

### Example .ini (fgp_perf_test.ini)

```ini
[endpoints]
fsm_api = https://fsm.prf.use1.casino.fndlint.net
fps_api = https://fps.prf.use1.casino.fndlint.net
central_api = https://dummyapi
# ... other APIs

[data]
user_prefix = users_44
user_count = 50000
production = False
environment = performance
location = MI
token_setup_count = 9
# ... game/provider config (lnw_*, everi_*, igt_*, etc.)
```

- **Secrets**: For `environment = performance`, many credentials come from **environment variables**, e.g.:
  - `PERF_FGP_IGT_USERNAME`, `PERF_FGP_IGT_PASSWORD`
  - `PERF_FGP_EVO_TOKEN`, `PERF_FGP_PLAYTECH_TOKEN`
  - etc. (see fgp_config.py for the full list).

So: **env = one .ini file** (chosen via config.json) **+ env vars** for secrets.

---

## Users (poker)

- **Pool**: A **Redis set** named `FGP_POKER_USERS` (constant in fgp_helpers.py).
- **Population** (once per run, on master/local):
  - `setup_poker_users()` in fgp_helpers.py returns a **list of numeric user IDs**:
    - `user_count` from config (e.g. 50000).
    - Each ID: `secrets.randbelow(1000000) + 1000000` (random in 1_000_000–1_999_999).
  - Those IDs are **added to the Redis set** in `BaseTestPoker.initialise()` via:
    - `add_redis_data(FGP_POKER_USERS, *setup_poker_users())`.
- **Per-VU / per-iteration**:
  - `_get_user()` in base_test_poker.py:
    1. **Pop one user ID** from Redis: `get_redis_data(FGP_POKER_USERS, reschedule=False, remove=True)`.
    2. Build a **login dict** with that ID: `generate_login_token_dict(self.user_id)` (fgp_helpers.py).
    3. **Get or allocate session** for that user (see below); then use `user_session` (and optionally `one_time_token`) for API calls.

So: **users = numeric IDs in a Redis set**; each VU consumes one ID per `_get_user()` and returns it to the pool after the task (`add_redis_data(FGP_POKER_USERS, self.user_id)` in a `finally` block in the poker test).

---

## Login / session (per user)

- **No real Cognito** in this flow. `generate_login_token_dict(user_id)` returns a dict with:
  - `user_id`, `game_gan_id`, `game_uid`
  - **Fake** `auth_token` and `login_token` (long literal strings, same for all – “Locust__FSM_Auth_Token_…” / “Locust__FSM_Login_Token_…”). So the FSM (and any downstream) must accept these in the test environment.
- **Geolocation**: A **geopacket** is generated via `APILoginClient.generate_geopacket(session_data=...)` (mock session_data built from user_id) and stored as `geolocation_token`.
- **Session** (base_test_poker.py):
  - **Reuse**: Try Redis key `fgp_user_{user_id}`; if present, use that as `user_session`.
  - **New session**: If missing, call **FSM** `allocate_session` with a body containing:
    - `userId`, `sessionId`, `requestId`, `timestamp`, `ganId`, `gameUid`, `providerId`, etc.
    - `gamingSession.authToken` = login dict’s `auth_token`
    - `gamingSession.loginToken` = login dict’s `login_token`
    - `gamingSession.geolocationToken` = geopacket above
    - `product`: `"POKER"`, etc.
  - FSM returns `sessionToken` (and `oneTimeToken`); **sessionToken** is what’s used for FPS (and is cached in Redis under `fgp_user_{user_id}` with TTL 900s).

So: **session = FSM allocate_session with fake auth/login tokens**; the returned **sessionToken** is the “session” used in FPS API calls.

---

## Mapping to PokerPerf (k6)

| Old (Locust)              | PokerPerf (k6) option |
|---------------------------|------------------------|
| config.json + .ini        | Env vars or a small config (e.g. `.env.example`) for FPS_API, USER_ID, SESSION_TOKEN, etc. |
| Redis user pool           | Optional: pass a list of USER_IDs via env/file, or use a single USER_ID for smoke. |
| FSM allocate_session      | Either call FSM from k6 (if you have base URL + fake tokens), or use real auth (e.g. Cognito in components/setup.ts) and pass SESSION_TOKEN. |
| Fake auth/login tokens    | For parity with old env: use same fake tokens and FSM; for real env: use Cognito (setup.ts) and use that token as session for FPS. |

If you want to **replicate the old behaviour** in k6 you’d need:
- **Env**: FPS_API, FSM_API (and optionally CENTRAL_API for geopacket), plus any secrets from env vars.
- **Users**: Either a Redis client in k6 (or an external script that fills Redis and k6 only reads USER_ID from somewhere), or a simple list of user IDs (e.g. from a file or env) and k6 picks one per VU/iteration.
- **Session**: Call FSM `allocate_session` with the same body shape and fake auth/login tokens, then use returned `sessionToken` as SESSION_TOKEN for FPS calls.
