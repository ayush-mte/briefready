// A quote is accepted only if it is exactly the same characters as the original.
export function quoteIsExact(original, item) {
  return item.quote.length > 0 && original.slice(item.start, item.end) === item.quote;
}
