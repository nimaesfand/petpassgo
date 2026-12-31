import Icon from "./Icon";
import { tokens, font } from "../lib/theme";

// Plain statements about things the product actually does. No ratings,
// customer counts, or seals that look like a third-party certification.
const BADGES = [
  { icon: "lock", title: "Secure checkout with Stripe", line: "Card payments go through Stripe. We don’t store your full card number." },
  { icon: "link", title: "Rules checked on each airline's own site", line: "Each rule in a Travel Pass shows where it comes from and the Last checked date." },
  { icon: "shield", title: "Your info stays private", line: "Finder messages never show your phone number." },
  { icon: "message", title: "Help within 24 hours", line: "Questions answered within 24 hours.", href: "/contact" },
  { icon: "checkCircle", title: "Flight-Ready Guarantee", line: "If a requirement we showed was wrong and your pet was refused boarding, we refund that Travel Pass.", link: { href: "/guarantee", label: "See terms", testId: "guarantee-link" } },
];

const linkStyle = { color: tokens.navy, fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3 };

const SHORT = [
  { icon: "lock", label: "Secure Stripe checkout" },
  { icon: "link", label: "Airline sources" },
  { icon: "checkCircle", label: "Flight-Ready Guarantee", href: "/guarantee", testId: "guarantee-link" },
];

export default function TrustBadges({ className = "", compact = false }) {
  if (compact) {
    return (
      <ul className={`flex flex-wrap justify-center gap-x-4 gap-y-2 ${className}`}>
        {SHORT.map((b) => (
          <li key={b.label} className="flex items-center gap-1.5" style={{ fontFamily: font.body, fontSize: 13.5, fontWeight: 700, color: tokens.muted }}>
            <span aria-hidden style={{ color: tokens.navy }}><Icon name={b.icon} size={15} /></span>
            {b.href ? <a href={b.href} data-testid={b.testId} style={{ color: tokens.muted, textDecoration: "underline", textUnderlineOffset: 3 }}>{b.label}</a> : b.label}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${className}`}>
      {BADGES.map((b) => (
        <li key={b.title} className="flex gap-3 items-start rounded-2xl p-4" style={{ background: "#fff", border: `1px solid ${tokens.line}` }}>
          <span aria-hidden className="flex items-center justify-center flex-shrink-0 rounded-xl" style={{ width: 44, height: 44, background: tokens.navy, color: tokens.gold }}>
            <Icon name={b.icon} size={22} />
          </span>
          <span className="min-w-0">
            <span className="block" style={{ fontFamily: font.body, fontWeight: 700, fontSize: 16, lineHeight: 1.3, color: tokens.navy }}>{b.title}</span>
            <span className="block mt-1" style={{ fontFamily: font.body, fontSize: 16, lineHeight: 1.45, color: tokens.ink }}>
              {b.href ? (
                <a href={b.href} style={linkStyle}>{b.line}</a>
              ) : (
                <>
                  {b.line}
                  {b.link ? <>{" "}<a href={b.link.href} data-testid={b.link.testId} style={linkStyle}>{b.link.label}</a></> : null}
                </>
              )}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
