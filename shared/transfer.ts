const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function normalizeTransferCode(input: string): string | null {
  const code = input.trim().replace(/-/g, '').toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(code)) return null;
  return code;
}

export function formatTransferCode(code: string): string {
  const clean = code.replace(/-/g, '').toUpperCase();
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
}

export function generateTransferCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const byte of bytes) code += ALPHABET[byte % ALPHABET.length];
  return code;
}
