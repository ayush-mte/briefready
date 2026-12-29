// Optional extras to offer the client. Never treated as requirements.
const IDEAS = [
  [/pay|razorpay|stripe|upi|checkout/i, 'Should customers be able to pay online?'],
  [/whatsapp/i, 'Do you want a WhatsApp button so people can message you quickly?'],
  [/\bmap|address|location/i, 'Should we show your location on a map?'],
  [/domain|hosting/i, 'Do you already have a website address (like yourname.com)?'],
];

export function suggestions(items) {
  const text = items.filter((item) => item.start !== -1).map((item) => item.quote).join(' ');
  if (!/web ?site|online store|landing page/i.test(text)) return [];
  return IDEAS.filter(([mentioned]) => !mentioned.test(text)).map(([, idea]) => idea).slice(0, 3);
}
