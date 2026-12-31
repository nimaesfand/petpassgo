import SiteHeader from "../../components/SiteHeader";
import { tokens, font } from "../../lib/theme";

export const metadata = {
  title: "Out with your pet, service dog, or emotional support animal",
  description: "What a store, a ride, a hotel, a groomer, or a boarding place may ask, and what to have ready.",
  alternates: { canonical: "/out-and-about" },
};

const D = font.display;
const B = font.body;

const BLOCKS = [
  {
    title: "Service dog",
    body: "A store, restaurant, ride, or hotel must allow a trained service dog. Staff may ask only two questions if it is not obvious: is the dog required because of a disability, and what work or task is the dog trained to perform. They may not demand papers, a vest, or a card. A service dog can use any available hotel room, with no pet fee. On a plane inside the U.S., a trained service dog flies with you, and the airline may ask for the DOT form.",
  },
  {
    title: "Emotional support animal",
    body: "An emotional support animal flies as a pet, so the airline's pet fee and carrier rules apply. Stores, restaurants, and regular rides do not have to admit an emotional support animal. Housing is different: a landlord may ask for a letter from a health care professional who knows the person. An online registration is not that letter.",
  },
  {
    title: "Pet",
    body: "A regular pet follows the store, ride, hotel, and airline rules for pets. A regular rideshare driver can refuse a pet. A pet ride, such as Uber Pet or Lyft Pet, is the option that is meant for pets. The fee shows in the app before you request the ride. Many hotels have pet rooms, and a pet fee.",
  },
  {
    title: "Groomer, boarding place, or a new vet",
    body: "Petco and PetSmart want the rabies record from the vet, with the dates. A collar tag is not enough. A boarding place is where your pet stays while you are away. Staff check the papers at drop-off, and many places need the shots to last through pickup day. For a new vet, send the records and a one-page summary from Pet Vault before the visit.",
  },
];

export default function OutAndAboutPage() {
  return (
    <div style={{ background: tokens.sky, minHeight: "100vh" }}>
      <SiteHeader />
      <main className="max-w-[760px] mx-auto px-4 sm:px-6 pt-8 lg:pt-12 pb-14">
        <p style={{ fontFamily: B, fontSize: 15, fontWeight: 800, letterSpacing: "0.08em", color: tokens.primary }}>OUT AND ABOUT</p>
        <h1 style={{ fontFamily: D, fontWeight: 800, color: tokens.navy, lineHeight: 1.05 }} className="text-[34px] sm:text-[46px] mt-2">What to have ready when you leave the house.</h1>
        <p className="mt-4" style={{ fontFamily: B, fontSize: 18, lineHeight: 1.5, color: tokens.ink }}>
          The useful part is the right record, and knowing what a store, driver, hotel, groomer, or boarding place may actually ask.
        </p>
        <div className="grid gap-3 mt-6">
          {BLOCKS.map((b) => (
            <section key={b.title} className="rounded-3xl px-5 py-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
              <h2 style={{ fontFamily: D, fontWeight: 800, fontSize: 24, color: tokens.navy }}>{b.title}</h2>
              <p className="mt-2" style={{ fontFamily: B, fontSize: 16.5, lineHeight: 1.55, color: tokens.ink }}>{b.body}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
