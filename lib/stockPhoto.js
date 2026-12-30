// Stand-in picture when the owner has not added a photo. Clean profile pictures, not real animals and not cartoons. These are not Benny, Milo, or Luna.
export function stockPhoto(type) {
  if (type === "Cat") return "/images/stock-cat.jpg";
  if (!type || type === "Dog") return "/images/stock-dog.jpg";
  return "/images/stock-other.jpg";
}
