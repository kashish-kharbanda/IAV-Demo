export type Hazard = {
  id: string
  title: string
  severity: 'S1' | 'S2' | 'S3'
  exposure: 'E1' | 'E2' | 'E3' | 'E4'
  controllability: 'C1' | 'C2' | 'C3'
  asil: 'QM' | 'A' | 'B' | 'C' | 'D'
}

export type SafetyGoal = {
  id: string
  text: string
  asil: Hazard['asil']
}

export type FSR = { id: string; text: string; sgId?: string }

export function deriveAsil(h: Hazard): Hazard['asil'] {
  const key = `${h.severity}-${h.exposure}-${h.controllability}`
  const table: Record<string, Hazard['asil']> = {
    'S3-E4-C3': 'D',
    'S3-E3-C3': 'C',
    'S3-E2-C2': 'C',
    'S2-E3-C3': 'C',
  }
  return table[key] || 'C'
}

export function computeHara(_itemDefinition: string): Hazard[] {
  const base: Omit<Hazard, 'asil'>[] = [
    { id: 'HZ-01', title: 'Unintended Lane Change', severity: 'S3', exposure: 'E4', controllability: 'C3' },
    { id: 'HZ-02', title: 'Loss of Speed Control', severity: 'S3', exposure: 'E3', controllability: 'C3' },
    { id: 'HZ-03', title: 'Failure to Detect Stopped Vehicle', severity: 'S3', exposure: 'E2', controllability: 'C2' },
    { id: 'HZ-04', title: 'Inadequate Takeover Request', severity: 'S2', exposure: 'E3', controllability: 'C3' },
  ]
  return base.map(h => ({ ...h, asil: deriveAsil(h as Hazard) }))
}

export function deriveSafetyGoals(_hara: Hazard[]): SafetyGoal[] {
  return [
    { id: 'SG-01', text: 'Prevent unintended lane change leading to collision.', asil: 'D' },
    { id: 'SG-02', text: 'Prevent loss of speed control leading to unsafe acceleration or deceleration.', asil: 'C' },
    { id: 'SG-03', text: 'Detect and mitigate failure to recognize stopped vehicles ahead.', asil: 'C' },
    { id: 'SG-04', text: 'Ensure timely and effective driver takeover requests.', asil: 'C' },
  ]
}

export function parseFsrs(input: string): FSR[] {
  const lines = input.split(/\n+/).map(s => s.trim()).filter(Boolean)
  const parsed: FSR[] = lines.map((line, i) => {
    const id = line.split(':')[0] || `FSR-${i + 1}`
    return { id, text: line }
  })
  const mapOrder = ['SG-01', 'SG-02', 'SG-04']
  parsed.forEach((f, i) => {
    const target = mapOrder[i % mapOrder.length]
    if (f.id.startsWith('FSR-05')) return
    f.sgId = target
  })
  return parsed
}

export function buildHaraDoc(itemDefinition: string, hara: Hazard[], sgs: SafetyGoal[]): string {
  return [
    'HARA Report (Draft)',
    `Item Definition: ${itemDefinition}`,
    '',
    ...hara.map(h => `- ${h.id} ${h.title} [S:${h.severity} E:${h.exposure} C:${h.controllability}] → ASIL ${h.asil}`),
    '',
    'Derived Safety Goals:',
    ...sgs.map(s => `- ${s.id} (${s.asil}): ${s.text}`),
  ].join('\n')
}

export function buildTraceDoc(sgs: SafetyGoal[], fsrs: FSR[]): string {
  const sgToFsrs: Record<string, string[]> = {}
  sgs.forEach(s => { sgToFsrs[s.id] = [] })
  fsrs.forEach(f => { if (f.sgId) sgToFsrs[f.sgId].push(f.id) })
  return [
    'FSR List with Traceability Links',
    ...sgs.map(s => `- ${s.id} → ${sgToFsrs[s.id].length ? sgToFsrs[s.id].join(', ') : '(none)'}`),
    '',
    'FSRs:',
    ...fsrs.map(f => `- ${f.id} ${f.sgId ? `(← ${f.sgId})` : '(untraced)'}: ${f.text}`),
  ].join('\n')
}

export function buildAudit(fsrs: FSR[], sgs: SafetyGoal[]): { text: string; uncoveredSg?: string; untraced: string[] } {
  const sgIds = new Set(sgs.map(s => s.id))
  const sgCovered = new Set(fsrs.map(f => f.sgId).filter(Boolean) as string[])
  const uncoveredSg = [...sgIds].find(id => !sgCovered.has(id))
  const untracedFsrs = fsrs.filter(f => !f.sgId).map(f => f.id)
  const text = [
    'Audit Readiness Report',
    '',
    uncoveredSg
      ? `Traceability Gap: Uncovered Safety Goal — ${uncoveredSg} has no downstream FSR link.`
      : 'No uncovered Safety Goal detected.',
    untracedFsrs.length
      ? `Compliance Issue: Untraced Artifact — ${untracedFsrs.join(', ')} not linked to any SG (ISO 26262 Part 4, Clause 7).`
      : 'No untraced FSRs detected.',
  ].join('\n')
  return { text, uncoveredSg, untraced: untracedFsrs }
}


