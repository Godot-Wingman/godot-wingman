/** "off", "false", "no" or "0" -> no pictures; "on", "true", "yes", "1" or nothing -> pictures; anything else is an error. */
export function parseImagesOption(value: string | undefined): boolean {
  if (value === undefined) {
    return true;
  }
  const normalizedValue = value.trim().toLowerCase();
  if (["on", "true", "yes", "1"].includes(normalizedValue)) {
    return true;
  }
  if (["off", "false", "no", "0"].includes(normalizedValue)) {
    return false;
  }
  throw new Error(`Unknown --images value '${value}'. Use on or off.`);
}
