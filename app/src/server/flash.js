import { reasonText } from "../lib/pricing.js";

const ERRORS = {
  csrf: "That form expired. Please try again.",
  origin: "That request did not come from this site.",
  credentials: "That email or password is not right.",
  rate: "Too many tries. Please wait a little and try again.",
  password: "Use at least 10 characters.",
  mismatch: "The two passwords do not match.",
  current: "The current password is not right.",
  token: "That link has expired. Ask for a new one.",
  email: "Enter a valid email address.",
  owned: "This email already has the Journey. Sign in instead.",
  pay: "The payment could not be started. Please try again.",
  off: "That reward is turned off at the moment.",
  slot: "That gift slot already has a code.",
  test: "The test is not available on this account right now.",
  wait: "Your free retake is not open yet.",
  forbidden: "You do not have access to that.",
  otp: "That code is not right, or it has expired.",
  consent: "Tick the box if you want to open the Christian path.",
  file: "That file could not be saved. Use a PNG, JPG, WEBP, GIF, PDF, EPUB or ZIP under 20 MB.",
  r2: "File storage is not connected on this preview. Downloads stay on Coming soon.",
  turnstile: "Please confirm you are a person, then try again.",
  delete: "Type DELETE to confirm.",
  claim: "That free quiz result is not one we recognise.",
  giftwait: "Gift codes open after you finish the in-depth test.",
  simulate: "Payments are not switched on yet.",
  missing: "Something on that form was missing.",
  slug: "Choose a short address using letters, numbers and hyphens.",
};

export function errorText(code) {
  if (!code) return "";
  if (ERRORS[code]) return ERRORS[code];
  if (["unknown", "inactive", "used", "expired", "product", "duplicate", "stack", "empty"].includes(code)) {
    return reasonText(code);
  }
  return "";
}

const OKS = {
  saved: "Saved.",
  sent: "If that email has an account, a link is on its way.",
  password: "Your password is set. You can sign in.",
  granted: "Access granted.",
  revoked: "Access removed.",
  reset: "They can take the test again.",
  coded: "Code saved.",
  bulk: "Codes created. Copy them below, or download the list.",
  gift: "Your gift code is ready.",
  deleted: "Your answers and name have been removed. Purchase records stay, without your name, for the books.",
  welcome: "The email was sent.",
  upload: "File uploaded.",
  consent: "Thank you. The Christian path is open.",
  claimed: "Your free quiz result is saved here.",
  progress: "Marked complete.",
  refund: "Marked refunded. Remove access with one tap if you have not already.",
  checked: "Payment checked.",
  out: "You are signed out.",
};

export function okText(code) {
  return OKS[code] || "";
}
