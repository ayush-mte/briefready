// A quote is accepted only if it is exactly the same characters as the original.
export function quoteIsExact(original, item) {
  return item.quote.length > 0 && original.slice(item.start, item.end) === item.quote;
}

// Used by AI mode later: a claimed value must appear inside its quote.
export function valueInQuote(value, quote) {
  return value.trim().length > 0 && quote.toLowerCase().includes(value.trim().toLowerCase());
}
