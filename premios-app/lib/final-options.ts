export function normalizeFinalOptionText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function finalOptionTextKey(value: string | null | undefined) {
  return normalizeFinalOptionText(value ?? "").toLocaleLowerCase("es");
}
