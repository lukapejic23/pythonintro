/**
 * Turns messy bank descriptions into a clean, comparable merchant name,
 * while the raw text is always preserved separately as
 * `originalDescription`. Nothing here is destructive to the source data.
 *
 * Example: "POS 08/08 AMAZON EU LUXEMBOURG" -> "Amazon"
 *          "UBER *TRIP HELP.UBER.COM"       -> "Uber"
 */

const NOISE_PREFIXES = [
  /^POS\s+\d{2}[/.-]\d{2}(?:[/.-]\d{2,4})?\s+/i,
  /^POS\s+PURCHASE\s+/i,
  /^POS\s+/i,
  /^CARD\s+PURCHASE\s+/i,
  /^CONTACTLESS\s+/i,
  /^DEBIT\s+CARD\s+PURCHASE\s+/i,
  /^PAYMENT\s+TO\s+/i,
  /^PAGAMENTO\s+POS\s+/i,
  /^ACQUISTO\s+/i,
  /^ADDEBITO\s+/i,
  /^DIRECT\s+DEBIT\s+/i,
  /^SEPA\s+/i,
  /^BONIFICO\s+/i,
  /^\d{2}[/.-]\d{2}[/.-]\d{2,4}\s+/,
];

const NOISE_SUFFIXES = [
  /\s+\d{4,}$/, // trailing long reference numbers
  /\s+[A-Z]{2}$/, // trailing 2-letter country code
  /\s*\*.*$/, // "*TRIP HELP.UBER.COM" style suffixes
  /\s+CARD\s+ENDING\s+\d+$/i,
  /\s+REF[:#]?\s*\S+$/i,
];

interface KnownMerchant {
  pattern: RegExp;
  name: string;
}

// Common merchants recognized from partial/noisy descriptions. Extend
// freely — this list only affects display normalization, never the stored
// original description.
export const KNOWN_MERCHANTS: KnownMerchant[] = [
  { pattern: /amazon/i, name: "Amazon" },
  { pattern: /uber\s*eats/i, name: "Uber Eats" },
  { pattern: /uber/i, name: "Uber" },
  { pattern: /netflix/i, name: "Netflix" },
  { pattern: /spotify/i, name: "Spotify" },
  { pattern: /carrefour/i, name: "Carrefour" },
  { pattern: /ryanair/i, name: "Ryanair" },
  { pattern: /mcdonald/i, name: "McDonald's" },
  { pattern: /starbucks/i, name: "Starbucks" },
  { pattern: /ikea/i, name: "IKEA" },
  { pattern: /zara/i, name: "Zara" },
  { pattern: /h&?m\b/i, name: "H&M" },
  { pattern: /lidl/i, name: "Lidl" },
  { pattern: /esselunga/i, name: "Esselunga" },
  { pattern: /conad/i, name: "Conad" },
  { pattern: /trenitalia/i, name: "Trenitalia" },
  { pattern: /italo\s*treno/i, name: "Italo" },
  { pattern: /atm|bancomat/i, name: "ATM Withdrawal" },
  { pattern: /apple\.com|apple\s*store/i, name: "Apple" },
  { pattern: /google\s*(play|store)?/i, name: "Google" },
  { pattern: /paypal/i, name: "PayPal" },
  { pattern: /revolut/i, name: "Revolut" },
  { pattern: /wise/i, name: "Wise" },
  { pattern: /deliveroo/i, name: "Deliveroo" },
  { pattern: /glovo/i, name: "Glovo" },
  { pattern: /just\s*eat/i, name: "Just Eat" },
  { pattern: /booking\.com/i, name: "Booking.com" },
  { pattern: /airbnb/i, name: "Airbnb" },
  { pattern: /eni\b|q8\b|shell\b|esso\b/i, name: "Fuel Station" },
  { pattern: /decathlon/i, name: "Decathlon" },
  { pattern: /media\s*world/i, name: "MediaWorld" },
];

function titleCase(input: string): string {
  return input
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 3 && w === w.toUpperCase() ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

export function normalizeMerchant(rawDescription: string): string {
  let text = rawDescription.trim();

  for (const known of KNOWN_MERCHANTS) {
    if (known.pattern.test(text)) return known.name;
  }

  for (const re of NOISE_PREFIXES) text = text.replace(re, "");
  for (const re of NOISE_SUFFIXES) text = text.replace(re, "");

  text = text.replace(/\s{2,}/g, " ").trim();

  if (!text) return titleCase(rawDescription.trim()).slice(0, 60);

  // Keep only the first few significant tokens — bank descriptions often
  // trail off into branch codes / cities we don't want in the display name.
  const tokens = text.split(" ").slice(0, 4);
  return titleCase(tokens.join(" ")).slice(0, 60);
}

export function normalizeDescription(rawDescription: string): string {
  return rawDescription.trim().replace(/\s{2,}/g, " ");
}
