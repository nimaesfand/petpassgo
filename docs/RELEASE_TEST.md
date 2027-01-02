# release-test

A private preview for the payment test. Made-up people, Stripe sandbox, and the test database only.

- It builds only when every inherited setting is replaced for this branch (`lib/envGuard.mjs`).
- It can reach the test database and Stripe's test mode. Nothing else. Email is kept in the test database.
- It is never merged as it is. The candidate has its own branch.
- One real test message at most leaves it, to the one address set for the test. If it isn't certain that it went out, nothing is sent again until someone has looked.
- The sandbox webhook sends these twelve events: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed, charge.refunded, refund.updated, refund.failed, charge.dispute.created.
