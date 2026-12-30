import { NextResponse } from "next/server";
import { requireUser, vaultIsOpen } from "../../../lib/paidUser";
import { emailConfigured, sendResendEmail } from "../../../lib/serverEmail";
import { petPhotoAttachment } from "../../../lib/emailHtml";
import { vetRecordsRequestEmail } from "../../../lib/vetVerifyEmail";
import { allowRequest, clientIp } from "../../../lib/rateLimit";
import { inboundDomain, inboxAddress, ensureInboxKey } from "../../../lib/petInbox";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const clip = (v, n) => String(v || "").replace(/[\r\n]+/g, " ").trim().slice(0, n);

// The signed-in owner authorizes a records request. We email the clinic with
// the owner's name, email, pet, and the time they approved it. The owner is copied.
export async function POST(req) {
  const { user, sb } = await requireUser(req);
  if (!user || !sb) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!(await vaultIsOpen(sb, user.id))) return NextResponse.json({ error: "Requesting records is part of Pet Vault." }, { status: 403 });
  if (!emailConfigured()) return NextResponse.json({ error: "Sending isn't available right now. Please try again later." }, { status: 503 });

  const body = await req.json().catch(() => ({}));
  const petId = String(body.pet_id || "");
  const email = clip(body.email, 200).toLowerCase();
  const clinic = clip(body.clinic, 80);
  if (!UUID.test(petId)) return NextResponse.json({ error: "Missing pet." }, { status: 400 });
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Check the clinic's email address." }, { status: 400 });
  if (user.email && email === String(user.email).toLowerCase()) return NextResponse.json({ error: "This goes to your clinic, not to you." }, { status: 400 });
  if (body.agree !== true) return NextResponse.json({ error: "Please tick the box to authorize this request." }, { status: 400 });
  if (!(await allowRequest(sb, `vet_records:${user.id}:${clientIp(req)}`, 5, 86400))) {
    return NextResponse.json({ error: "Too many requests today. Please try again tomorrow." }, { status: 429 });
  }

  const { data: pet } = await sb.from("pets").select("id,user_id,name,breed,animal_type,role,passport_no,photo_url,handler_name,inbox_key").eq("id", petId).eq("user_id", user.id).maybeSingle();
  if (!pet) return NextResponse.json({ error: "Pet not found." }, { status: 404 });

  let inbox = "";
  if (inboundDomain()) {
    const key = await ensureInboxKey(sb, pet);
    inbox = inboxAddress(key);
  }

  const owner = clip(pet.handler_name || user.user_metadata?.full_name || "", 60) || "Your client";
  const requestedAt = new Date().toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" }) + " PT";
  const photo = await petPhotoAttachment(sb, pet);
  const mail = vetRecordsRequestEmail({ owner, ownerEmail: user.email, pet, clinic, inbox, requestedAt, photoCid: photo ? "petphoto" : null });
  const sent = await sendResendEmail({
    to: email,
    cc: user.email ? [user.email] : undefined,
    replyTo: user.email || undefined,
    fromName: `${owner.split(" ")[0]} via PetPassGo`,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    kind: "vet_records_request",
    attachments: photo ? [photo] : undefined,
  });
  if (!sent.ok) return NextResponse.json({ error: "We couldn't send the email. Check the address and try again." }, { status: 502 });
  return NextResponse.json({ ok: true, clinic: clinic || email });
}
