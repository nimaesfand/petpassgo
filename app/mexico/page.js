import BorderGuide from "../../components/BorderGuide";

export const metadata = {
  title: "Flying to Mexico with your dog: what you need, there and back",
  description: "A vet check close to the day your dog lands, a second check to come home, and the CDC form. Get your pet ready to fly with PetPassGo.",
  alternates: { canonical: "/mexico" },
};

const APHIS = "https://www.aphis.usda.gov/pet-travel/us-to-another-country-export/pet-travel-us-mexico";
const NWS_HOME = "https://www.aphis.usda.gov/pet-travel/another-country-to-us-import/dogs";
const CDC = "https://www.cdc.gov/importation/dogs/rabies-free-low-risk-countries.html";
const CDC_FAQ = "https://www.cdc.gov/importation/dogs/faqs.html";

const GUIDE = {
  name: "Mexico",
  eyebrow: "FLYING TO MEXICO WITH YOUR DOG",
  title: "Take your dog to Mexico, and get them home again.",
  lead: "Mexico wants a vet to check your dog for screwworm close to the day you land. A check from last week is too early. Coming home, a vet in Mexico checks your dog again, and you fill in a CDC form. Here's what you'll need.",
  checked: "December 30, 2026",
  stats: [["vet papers, one each way", "2"], ["vet check before you land", "Close to the flight"], ["old to come home", "6 mo+"]],
  explain: {
    title: "Why the vet visit has to be close to the flight",
    body: [
      "Screwworm is a fly. It can lay eggs in a cut or scrape, and those eggs can hatch in a few days. Mexico wants a fresh look at your dog, not a paper from weeks ago. This check is not the rabies shot.",
      "Mexico's form gives this example: if your dog enters Mexico on the 6th, the vet cannot sign the paper before the 2nd. A paper signed on the 1st is too early. Mexico may hold your dog or refuse entry.",
      "Book a USDA-accredited vet after you know the day you land. Ask them to sign the paper by hand, in ink that is not black. Bring the original paper. The airline checks it at the counter.",
      "Coming home is a second paper. A vet in Mexico checks your dog within 5 days before the flight back. Line that vet up before you leave, so you are not searching on vacation.",
    ],
  },
  traps: [
    { title: "Puppies can get in but not back.", body: "Dogs must be at least 6 months old on the day they return to the U.S. Check your return date before you book." },
    { title: "There are two different screwworm certificates.", body: "One from a U.S. vet to enter Mexico, and a separate one from a vet in Mexico to come home. Each one has to be signed close to that flight." },
    { title: "Bring a clean, empty carrier.", body: "Mexican inspectors remove bedding, pads and toys, and only allow food for the day. Ticks mean your dog is held until they're identified." },
  ],
  phases: [
    {
      title: "Before you go",
      when: "Start 2 to 3 weeks out",
      steps: [
        { icon: "calendar", title: "Check your dog will be 6 months old when you come home", when: "Before you book", warn: true, body: "CDC only lets dogs 6 months or older into the U.S., including U.S. dogs coming home. Your dog also needs a microchip that a universal scanner can read.", source: CDC_FAQ },
        { icon: "plane", title: "Book your dog's spot with the airline", when: "When you book", body: "Cabin pet spots are limited on every flight, and international pet fees are often higher than domestic ones. Your Travel Pass shows your airline's exact fee, carrier size and seat rules." },
        { icon: "stethoscope", title: "Screwworm check from a U.S. vet, close to the day you land", when: "Close to the day you land", body: "A USDA-accredited vet in the U.S. inspects your dog and signs Mexico's screwworm paper. If your dog lands on the 6th, the vet cannot sign it before the 2nd. It doesn't need a USDA stamp. Ask your vet to sign it by hand, in ink that is not black. Mexico doesn't accept digital signatures, and your dog could be held at the border. Even if your vet sends you a digital copy, bring the printed copy signed in ink. The airline checks it at the counter.", source: APHIS },
        { icon: "pin", title: "Line up a vet in Mexico for the trip home", when: "Before you leave", body: "You'll need a SENASICA-authorized vet in Mexico for your dog's certificate home. Find one before you travel so you're not searching on vacation.", source: NWS_HOME },
      ],
    },
    {
      title: "When you land in Mexico",
      when: "At the airport",
      steps: [
        { icon: "shield", title: "SENASICA inspection", body: "Take your dog in a clean carrier to the Agricultural and Livestock Health Inspection Office (OISA). Officers check for signs of disease, ticks and fleas, and fresh or healing wounds, and look at the screwworm certificate.", source: APHIS },
        { icon: "ban", title: "Bedding, toys and extra food are removed", warn: true, body: "Inspectors destroy pads, newspaper, rags and toys. Only enough food for the day of travel is allowed. If they find ticks, your dog is held until they're identified, at your cost.", source: APHIS },
      ],
    },
    {
      title: "Coming home",
      when: "The last 5 days of your trip",
      steps: [
        { icon: "stethoscope", title: "Screwworm check from a vet in Mexico, close to the flight home", when: "Close to the flight home", warn: true, body: "A vet in Mexico who is allowed to sign this paper inspects your dog within 5 days before you fly back to the U.S. This is a different paper from the one you used to enter Mexico. Bring the paper certificate.", source: NWS_HOME },
        { icon: "file", title: "CDC Dog Import Form", when: "A few days before your flight home", body: "Fill it in online. If your dog has only been in the U.S. and Mexico in the past 6 months, it's the only CDC document you need, and the receipt works for repeat trips for 6 months.", source: CDC },
      ],
    },
  ],
  cats: "It's simpler. Mexico doesn't require a health certificate for pet cats from the U.S., just the inspection on arrival, and the CDC dog rules don't apply to cats. Your airline's carrier and fee rules still do.",
};

export default function MexicoPage() {
  return <BorderGuide g={GUIDE} />;
}
