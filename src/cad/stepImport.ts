/**
 * Helpers for STEP import feature payloads (base64 bytes in the project JSON).
 */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(data: string): Uint8Array {
  const binary = atob(data);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function looksLikeStep(bytes: Uint8Array): boolean {
  const head = new TextDecoder().decode(bytes.slice(0, 32));
  return head.includes("ISO-10303-21") || head.includes("STEP");
}
