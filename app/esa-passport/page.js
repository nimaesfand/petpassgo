import Icon from "../../components/Icon";
import PassportLanding from "../../components/PassportLanding";

export const metadata = {
  title: "ESA Passport",
  description: "A digital passport for your emotional support animal: their photo, records and documents in one place, plus the housing letter you already have, kept private with reminders.",
  alternates: { canonical: "/esa-passport" },
  openGraph: { title: "ESA Passport", description: "A passport for the companion who makes every day better.", images: ["/images/luna-ginger-maine-coon.jpg"] },
  twitter: { card: "summary_large_image", title: "ESA Passport", description: "A passport for the companion who makes every day better.", images: ["/images/luna-ginger-maine-coon.jpg"] },
};

export default async function EsaPassportPage({ searchParams }) {
  return (
    <PassportLanding
      kind="esa"
      preset="esa"
      track="esa_passport"
      searchParams={await searchParams}
      eyebrow="ESA PASSPORT"
      title="A passport for the companion who makes every day better."
      sub="Their photo, important records and documents, together in one digital passport, ready for the vet, at home or on the go."
      ctaFirst
      items={[
        { icon: <Icon name="passport" size={20} />, text: "Their own digital passport, with their photo and identifying information" },
        { icon: <Icon name="health" size={20} />, text: "Vaccination and health records, organized and accessible on your phone" },
        { icon: <Icon name="lock" size={20} />, text: "Your existing ESA letter, stored privately, with reminders before it expires or your lease renews" },
        { icon: <Icon name="tag" size={20} />, text: "A QR tag that helps someone contact you if they get lost, without revealing your phone number" },
      ]}
      note="You upload your own ESA letter. PetPassGo stores it and reminds you before it expires."
      button="Get your ESA Passport"
      after={<>ESAs fly under each airline&apos;s pet rules, not service animal rules. Flying soon? <a href="/assessment?pet=esa" style={{ color: "#fff", fontWeight: 800 }}>Check your trip</a></>}
    />
  );
}
