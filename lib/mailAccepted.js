// Did the email service take this message? Only then may a page say that it was sent. r: what sendResendEmail answered, or null when sending is
// switched off. A message that the test site kept for itself ("captured-...") was not sent.
export const mailAccepted = (r) => r?.ok === true && !!r.id && !String(r.id).startsWith("captured-");
