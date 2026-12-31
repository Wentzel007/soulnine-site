// Code text: easy to read aloud, no look-alike characters (0/O, 1/I).

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomChar() {
  const buf = new Uint8Array(1);
  const limit = 256 - (256 % ALPHABET.length);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return ALPHABET[buf[0] % ALPHABET.length];
}

export function generateCode(prefix = "SN") {
  let body = "";
  for (let i = 0; i < 8; i++) body += randomChar();
  return `${prefix}-${body.slice(0, 4)}-${body.slice(4)}`;
}

export function generateAdminCode() {
  return generateCode("SN");
}

export const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,30}[A-Z0-9]$/;

export function isWellFormedCode(code) {
  return CODE_PATTERN.test(code);
}
