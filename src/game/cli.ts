export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

// Values such as IPv4/IPv6 addresses, masks and numbers must be typed in full.
const isValue = (t: string) => t.includes(':') || /^[\d./]+$/.test(t)

/**
 * IOS-style matching: like a real Cisco CLI, each keyword may be shortened to a prefix
 * ("sh ip int b" = "show ip interface brief"). The first keyword needs 2+ letters,
 * as one letter is ambiguous at most prompts. Values must match exactly.
 */
export function matchesCommand(typed: string, accepted: string): boolean {
  const t = norm(typed).split(' ')
  const a = norm(accepted).split(' ')
  if (t.length !== a.length) return false
  return t.every((tok, i) => {
    if (isValue(a[i]) || isValue(tok)) return tok === a[i]
    if (i === 0 && tok.length < 2 && tok !== a[i]) return false
    return a[i].startsWith(tok)
  })
}
