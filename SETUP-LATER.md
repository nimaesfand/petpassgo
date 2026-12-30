# Setup only Nima or Sisqo can do

**Reminder: Monday, January 4, 2027, 3:30 PM Pacific.** Ask Sisqo to do this list. Nima asked on December 30, 2026 to be reminded then. Claude cannot add secrets, DNS, or Resend settings.

Nothing below is switched on yet. The vault code for the private pet address is already written. It stays off until these steps are done.

## Private pet email address

Each pet can have an address like `benny-k7d2x9qa@in.petpassgo.com`. A vet, groomer, daycare, or boarding place can email records there. The owner taps Confirm, and the files go into that pet’s vault. Nobody on the team types them in by hand.

1. In Resend, add a receiving domain, for example `in.petpassgo.com`.
2. In DNS, add the MX record Resend gives you for that domain.
3. In Resend, add a webhook for `email.received` pointing to `https://www.petpassgo.com/api/inbound-email`.
4. Copy the webhook signing secret.
5. In Vercel, Production environment only, add:
   - `INBOUND_DOMAIN` = `in.petpassgo.com`
   - `RESEND_WEBHOOK_SECRET` = the signing secret
6. Redeploy production.
7. Send one test email to a pet’s private address and confirm the notice appears in Pet Vault.

Do not paste the secret into chat or into this file.

## After that is on

- Groomer appointment dates are not read from those emails yet. Today the reader only picks up vaccine names, dates, and attached files.
- A later build can read a next-visit date and offer it on Coming up, still with the owner tapping Confirm.

## Not blocked on setup

Saving a groomer, daycare, boarding, vet, sitter, or trainer on Send records does not need these secrets.
