/** Canonical ISBN-13 digits (ISBN-10 is converted); anything else returns "". */
export function normalizeIsbn(value?: string | null) {
  const clean = (value || "").replace(/[^0-9Xx]/g, "").toUpperCase();
  if (clean.length === 13 && /^\d+$/.test(clean)) return clean;
  if (clean.length === 10 && /^\d{9}[\dX]$/.test(clean)) {
    const body = `978${clean.slice(0, 9)}`;
    const sum = [...body].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
    return `${body}${(10 - (sum % 10)) % 10}`;
  }
  return "";
}

/** ISBN-10 form of a 978 ISBN-13 (the only prefix that has one); "" otherwise. */
export function isbn10From13(isbn13: string) {
  if (!/^978\d{10}$/.test(isbn13)) return "";
  const body = isbn13.slice(3, 12);
  const sum = [...body].reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const check = (11 - (sum % 11)) % 11;
  return `${body}${check === 10 ? "X" : check}`;
}

/**
 * Forms under which a scanned code can be stored in a book's ISBN field (digits only, upper case):
 * the code itself, its ISBN-13 and, for 978 codes, the ISBN-10. Barcodes on books are EAN-13 (= ISBN-13),
 * but older records were often captured as ISBN-10.
 */
export function isbnCandidates(code: string) {
  const clean = code.replace(/[^0-9Xx]/g, "").toUpperCase();
  const isbn13 = normalizeIsbn(clean);
  return [...new Set([clean, isbn13, isbn13 ? isbn10From13(isbn13) : ""].filter((value) => value.length >= 8))];
}
