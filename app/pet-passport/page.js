import Icon from "../../components/Icon";
import PassportLanding from "../../components/PassportLanding";

export const metadata = {
  title: "Pet Passport",
  description: "Their photo, ID, vaccines and records on your phone, ready for the vet, the groomer, the sitter and the next trip.",
  alternates: { canonical: "/pet-passport" },
  openGraph: { title: "Pet Passport", description: "Everywhere they go, their passport goes too.", images: ["/images/milo-dachshund-park.jpg"] },
  twitter: { card: "summary_large_image", title: "Pet Passport", description: "Everywhere they go, their passport goes too.", images: ["/images/milo-dachshund-park.jpg"] },
};

export default async function PetPassportPage({ searchParams }) {
  return (
    <PassportLanding
      kind="pet"
      preset="pet"
      track="pet_passport"
      searchParams={await searchParams}
      eyebrow="PET PASSPORT"
      title="Everywhere they go, their passport goes too."
      sub="Their photo, ID, vaccines and records on your phone, ready for the vet, the groomer, the sitter and the next trip."
      ctaFirst
      items={[
        { icon: <Icon name="send" size={20} />, text: "Need to share records with your groomer or boarding facility? Send them in a tap and get confirmation when they're received." },
        { icon: <Icon name="calendar" size={20} />, text: "Stay ahead of important dates with reminders for expiring documents and upcoming requirements." },
        { icon: <Icon name="tag" size={20} />, text: "Their own QR ID, making it easy for someone who finds them to get in touch with you." },
        { icon: <Icon name="plane" size={20} />, text: "Flying? See what your airline needs before you book." },
      ]}
      button="Get your Pet Passport"
      after={<>Flying soon? <a href="/assessment?pet=dog" style={{ color: "#fff", fontWeight: 800 }}>Check your trip</a></>}
    />
  );
}
