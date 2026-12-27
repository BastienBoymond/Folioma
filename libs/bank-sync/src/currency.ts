const CURRENCIES = "EUR USD GBP GBX CHF JPY CAD AUD HKD SGD KRW CNY SEK NOK DKK NZD MXN BRL INR ZAR TWD".split(" ");

/** A bare dollar sign is ambiguous (USD, CAD, AUD…). Never infer it from the ISIN. */
export function explicitCurrencies(text: string): string[] {
  const normalized = text.replace(/GBp/g, "GBX").toUpperCase();
  const matches = CURRENCIES.filter((code) => new RegExp(`\\b${code}\\b`).test(normalized));
  if (text.includes("€")) matches.push("EUR");
  if (text.includes("£")) matches.push("GBP");
  if (/US\s*\$/i.test(text)) matches.push("USD");
  return [...new Set(matches)];
}

export function explicitCurrency(text: string): string | undefined {
  const currencies = explicitCurrencies(text);
  return currencies.length === 1 ? currencies[0] : undefined;
}

export function splitCsvRow(row: string, separator: string): string[] {
  const columns: string[] = [];
  let value = "";
  let quoted = false;
  for (let i = 0; i < row.length; i++) {
    const char = row[i];
    if (char === '"') {
      if (quoted && row[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (char === separator && !quoted) { columns.push(value); value = ""; }
    else value += char;
  }
  columns.push(value);
  return columns;
}

export function parseImportedNumber(text: string): number {
  let number = text.replace(/[^\d.,+\-]/g, "");
  if (number.includes(",") && number.includes(".")) {
    number = number.lastIndexOf(",") > number.lastIndexOf(".") ? number.replace(/\./g, "").replace(",", ".") : number.replace(/,/g, "");
  } else number = number.replace(",", ".");
  return Number.parseFloat(number);
}
