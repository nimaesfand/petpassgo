import { breedPortrait } from "./breedPortraits";

// Stand-in picture when the owner has not added a photo. Clean pet profile pictures, not person silhouettes, not cartoons, and not real photos. These are not Benny, Milo, or Luna.
// Pass the pet as the second argument to use a breed and colour portrait when one exists (see breedPortraits.js).
export function stockPhoto(type, pet) {
  const match = pet ? breedPortrait(type, pet.breed, pet.color) : null;
  if (match) return match;
  if (type === "Cat") return "/images/stock-cat.jpg";
  if (!type || type === "Dog") return "/images/stock-dog.jpg";
  return "/images/stock-other.jpg";
}
