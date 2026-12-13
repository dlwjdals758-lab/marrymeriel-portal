export function makeCoupleCode(contractorName = '', phone = '') {
  const cleanName = String(contractorName).replace(/\s+/g, '').trim();
  const digits = String(phone).replace(/\D/g, '');
  const last4 = digits.slice(-4);

  if (!cleanName || last4.length < 4) return '';
  return `${cleanName}${last4}`;
}