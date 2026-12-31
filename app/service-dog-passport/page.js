import Icon from "../../components/Icon";
import PassportLanding from "../../components/PassportLanding";

export const metadata = {
  title: "Service Dog Passport",
  description: "A passport for your service dog with everything your airline can ask for, filled in before you fly.",
  alternates: { canonical: "/service-dog-passport" },
  openGraph: { title: "Service Dog Passport", description: "Every flight needs paperwork. Yours just got easier.", images: ["/images/hero-golden-retriever.jpg"] },
};

const SIGN = <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 17c3-3 5-8 7-8s1 6 3 6 3-3 5-3" /><path d="M3 21h18" /></svg>;

export default async function ServiceDogPassportPage({ searchParams }) {
  return (
    <PassportLanding
      kind="service"
      preset="service"
      track="service_dog_passport"
      searchParams={await searchParams}
      eyebrow="SERVICE DOG PASSPORT"
      title="Every flight needs paperwork. Yours just got easier."
      sub="For each flight, their passport fills in a new DOT form. Review it, sign it, and it's ready on your phone."
      items={[
        { icon: SIGN, text: "Never retype their vet, vaccine and trainer details again" },
        { icon: <Icon name="file" size={20} />, text: "Their important records, always within reach" },
        { icon: <Icon name="smartphone" size={20} />, text: "At check-in, everything opens with one tap" },
      ]}
      button="Get your Service Dog Passport"
    />
  );
}
