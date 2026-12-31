// Stand-in picture when the owner has not added a photo. Clean pet profile pictures, not person silhouettes, not cartoons, and not real photos. These are not Benny, Milo, or Luna.
export function stockPhoto(type) {
  if (type === "Cat") return "/images/stock-cat.jpg";
  if (!type || type === "Dog") return "/images/stock-dog.jpg";
  return "/images/stock-other.jpg";
}
