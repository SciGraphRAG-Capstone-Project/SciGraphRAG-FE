# FE / backend alignment

The Harness owns intended behavior. This implementation is based on its public API contract at `bb03259`; the current backend is implementation evidence, not permission to restore retired scope or invent missing APIs.

The FE uses Axios exclusively through the public Gateway origin, with credentials enabled for the HttpOnly refresh cookie. Access tokens stay in memory. Concurrent 401s share a refresh attempt and each request retries once at most. Failed refresh clears the session. Query caches are isolated at sign-in/sign-out and private Project descendants are removed after access is denied. Form state uses Ant Design Form; remote state uses TanStack Query. Command retries retain the idempotency key for an unchanged uncertain attempt.

Wire DTOs live in the relevant FE feature/entity modules. No backend runtime code is imported. The `src/mocks` adapter is development/test infrastructure, not a production fallback. It models neutral contract outcomes; scientific results and operational progress are fictional.

Before enabling a real backend, verify Gateway CORS/cookie settings, approved PDF rights text/version and upload size, Google client/origins, stable test seeds, exact wire envelopes/DTOs and the pending contracts in [implementation status](frontend-harness-status.md). Run integration acceptance against that environment. A passing mock suite does not prove backend authorization, scientific validity or real worker cancellation safety.
