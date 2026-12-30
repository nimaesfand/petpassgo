// General answers only. Airline-specific forms, fees, sizes and deadlines are
// part of the paid Travel Pass and must not appear here.
// Each answer leads with the direct answer. The /faq page builds its FAQPage JSON-LD from this list.
import { coveredAirlineNames } from "./airlines";

const COVERED = coveredAirlineNames();

export const FAQ = [
  { q: "What is PetPassGo?", a: "A tool for flying with your pet. Tell us your trip and we show which airlines take your pet, what it costs, and everything you need to do before you fly. Pet Vault keeps your pet's passport and records for every trip." },
  { q: "What does it cost?", a: "Pet Vault is $6.99 a month: their passport, records, reminders, a QR tag in case they get lost, and the DOT form for service dogs. Cancel anytime. When a trip needs more paperwork, add a Travel Pass for $14.99 per trip." },
  { q: "What does the Travel Pass cost and what's included?", a: "$14.99 per trip, added to Pet Vault ($6.99 a month). You get every step for your airline, route and pet, with dates and reminders, plus the trip forms we can fill in for you. If you don't have Pet Vault yet, your first checkout shows both: Pet Vault $6.99 for the first month and Travel Pass $14.99." },
  { q: "Which trips need a Travel Pass?", a: "Trips that need more than Pet Vault covers: leaving the U.S. (like Mexico or Canada), Hawaii, pets flying as cargo, switching airlines, or a health certificate or forms beyond the DOT form. A service dog flying within the U.S. only needs the DOT form, which comes with Pet Vault. The trip check tells you which kind your trip is before you pay anything." },
  { q: "What is Pet Vault?", a: "$6.99 a month. Their passport and all their vet records, always with you. One tap shows the gate agent everything, you get a reminder before anything expires, and if they're ever lost, anyone who scans their tag can reach you while your info stays private. Cancel anytime." },
  { q: "Which airlines do you cover?", a: `${COVERED.length} airlines: ${COVERED.join(", ")}.` },
  { q: "Can airlines ask for paperwork for a service dog?", a: "Yes. Airlines can ask for the DOT Service Animal Air Transportation Form, and the DOT relief form for flights of 8 hours or more. Pet Vault fills them in from your dog's passport once you sign the service dog statement, for every trip.", guide: { href: "/blog/dot-service-animal-form", label: "The DOT service animal form" } },
  { q: "Can my emotional support animal fly?", a: "Yes, as a pet. Since 2021, U.S. airlines don't treat emotional support animals as service animals, so the airline's pet fee and carrier rules apply.", guide: { href: "/blog/service-dog-vs-esa-vs-psd-flying", label: "Why an ESA flies as a pet" } },
  { q: "What counts as a service animal on U.S. flights?", a: "A dog trained to do work or tasks for a person with a disability. A psychiatric service dog is a service dog. Emotional support animals and dogs in training aren't.", guide: { href: "/blog/service-dog-vs-esa-vs-psd-flying", label: "Service dog vs ESA vs PSD" } },
  { q: "Where does your information come from?", a: "Each airline's own website and government sources, like the U.S. Department of Transportation, the CDC and USDA. Every step shows its source and the date we last checked it." },
  { q: "Does PetPassGo check my pet's records?", a: "You add the records, and Pet Vault keeps them organized with the dates that matter. You can show or send them when a vet, groomer or airline asks." },
  { q: "Who can see my pet's information?", a: "Only you, unless you choose otherwise. The public passport page shows your pet's name, photo, species, breed and passport number. Everything else, like contact details and medical notes, shows only if you turn it on. The full microchip number is never shown." },
    { q: "Can I buy a QR collar tag?", a: "Print their QR tag at home from their passport, ready to clip to their collar." },
  { q: "What if a requirement in my Travel Pass is wrong?", a: "If your pet is refused boarding because a requirement we showed was wrong, we refund your Travel Pass. Email support@petpassgo.com within 14 days of the flight with proof from the airline. The refund covers the Travel Pass, not flights or other costs. Full terms are on the guarantee page.", link: { href: "/guarantee", label: "Terms" } },
  { q: "Can I buy from the EU or the UK?", a: "Yes. Prices are in U.S. dollars. You have 14 days to withdraw from digital purchases, unless you choose at checkout to start right away. Details are on the guarantee page.", link: { href: "/guarantee", label: "Customers in the EU and UK" } },
  { q: "Is the PetPassGo passport a real passport?", a: "No. The U.S. doesn't issue passports for pets. Ours is your pet's ID, vaccines and documents in one place, made to look like a passport. Airlines and countries ask for the actual records, like a rabies certificate or a vet health certificate, and your passport keeps those ready to show." },
];
