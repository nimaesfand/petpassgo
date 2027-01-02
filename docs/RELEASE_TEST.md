# release-test

A private preview for the payment test. Made-up people, Stripe sandbox, and the test database only.

- It builds only when every inherited setting is replaced for this branch (`lib/envGuard.mjs`).
- It can reach the test database and Stripe's test mode. Nothing else. Email is kept in the test database.
- It is never merged as it is. The candidate has its own branch.
