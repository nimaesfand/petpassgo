// Breed + coat-colour stand-in portraits, used only when an owner has not added a photo.
// Files live in public/images/breeds/ and are named <group>-<colour>.jpg, for example dachshund-black.jpg or cat-gray.jpg.
// Square, 1024 x 1024, same portrait style as stock-dog.jpg. These are not Benny, Milo, or Luna.
//
// A picture is only used once its name is listed in AVAILABLE, so a missing file can never show as a broken image.
// If nothing matches, stockPhoto() falls back to the generic dog, cat or other portrait.

export const COLOURS = ["black", "brown", "golden", "white", "gray"];

// Add a name here when its .jpg is in public/images/breeds/ (no folder, no extension).
export const AVAILABLE = new Set([
  // "dachshund-black",
]);

// Order matters: the first group whose words appear in the breed wins.
const DOG_GROUPS = [
  ["dachshund", /dachshund|doxie|wiener/],
  ["poodle", /poodle|doodle/],
  ["corgi", /corgi/],
  ["bulldog", /bulldog|frenchie|boston terrier|french bull/],
  ["husky", /husky|malamute|samoyed/],
  ["shepherd", /shepherd|malinois|belgian/],
  ["hound", /beagle|hound|basset|whippet|greyhound/],
  ["terrier", /terrier|yorkie|yorkshire|westie|schnauzer|jack russell/],
  ["retriever", /retriever|labrador|\blab\b|spaniel|setter/],
];

// The colour family is the first colour word that appears in the text the owner typed.
const COLOUR_WORDS = [
  ["black", /black|ebony|jet/],
  ["white", /white|cream|ivory/],
  ["gray", /gr[ae]y|silver|blue|slate/],
  ["golden", /golden|gold|yellow|tan|fawn|red|ginger|orange|apricot|wheaten|sable|buff/],
  ["brown", /brown|chocolate|liver|brindle|chestnut|mahogany/],
];

export function breedGroup(type, breed) {
  if (type === "Cat") return "cat";
  if (type && type !== "Dog") return null;
  const text = String(breed || "").toLowerCase();
  const hit = DOG_GROUPS.find(([, re]) => re.test(text));
  return hit ? hit[0] : null;
}

export function colourFamily(color) {
  const text = String(color || "").toLowerCase();
  let best = null;
  for (const [fam, re] of COLOUR_WORDS) {
    const m = re.exec(text);
    if (m && (best === null || m.index < best.index)) best = { fam, index: m.index };
  }
  return best ? best.fam : null;
}

// Returns a path like "/images/breeds/dachshund-black.jpg", or null when there is no good match.
// A known colour only matches that colour, so a black dog never gets a golden portrait.
// With no colour (or one we cannot read), any available colour for that breed is fine.
export function breedPortrait(type, breed, color) {
  const group = breedGroup(type, breed);
  if (!group) return null;
  const fam = colourFamily(color);
  const name = fam ? `${group}-${fam}` : COLOURS.map((c) => `${group}-${c}`).find((n) => AVAILABLE.has(n));
  return name && AVAILABLE.has(name) ? `/images/breeds/${name}.jpg` : null;
}
