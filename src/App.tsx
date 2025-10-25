import { useMemo, useState } from 'react'
import './App.css'

type Hazard = {
  id: string
  title: string
  severity: 'S1' | 'S2' | 'S3'
  exposure: 'E1' | 'E2' | 'E3' | 'E4'
  controllability: 'C1' | 'C2' | 'C3'
  asil: 'QM' | 'A' | 'B' | 'C' | 'D'
}

type SafetyGoal = {
  id: string
  text: string
  asil: Hazard['asil']
}

type FSR = {
  id: string
  text: string
  sgId?: string
}

function deriveAsil(h: Hazard): Hazard['asil'] {
  const key = `${h.severity}-${h.exposure}-${h.controllability}`
  const table: Record<string, Hazard['asil']> = {
    'S3-E4-C3': 'D',
    'S3-E3-C3': 'C',
    'S3-E2-C2': 'C',
    'S2-E3-C3': 'C',
  }
  return table[key] || 'C'
}

function App() {
  const [itemDefinition, setItemDefinition] = useState('Level 3 Highway Automated Driving Function (H-ADF) for lane keeping and speed control on limited-access highways.')
  const [fsrInput, setFsrInput] = useState(`FSR-01: System shall prevent unintended lane departures.\nFSR-02: System shall maintain safe following distance.\nFSR-03: System shall execute controlled deceleration upon critical sensor fault.\nFSR-04: System shall detect torque sensor anomalies.\nFSR-05: System shall validate camera input integrity.\nFSR-06: System shall issue HMI takeover requests within 1s of critical failures.\nFSR-07: System shall transition to MRM within 5s on actuator loss.\nFSR-08: System shall monitor CAN bus health.\nFSR-09: System shall log safety-relevant events.\nFSR-10: System shall plausibilize localization (GNSS/IMU/fusion).\nFSR-11: System shall degrade to minimal risk speed on degraded perception.\nFSR-12: System shall verify lane model confidence.`)

  const hara: Hazard[] = useMemo(() => {
    const base: Omit<Hazard, 'asil'>[] = [
      { id: 'HZ-01', title: 'Unintended Lane Change', severity: 'S3', exposure: 'E4', controllability: 'C3' },
      { id: 'HZ-02', title: 'Loss of Speed Control', severity: 'S3', exposure: 'E3', controllability: 'C3' },
      { id: 'HZ-03', title: 'Failure to Detect Stopped Vehicle', severity: 'S3', exposure: 'E2', controllability: 'C2' },
      { id: 'HZ-04', title: 'Inadequate Takeover Request', severity: 'S2', exposure: 'E3', controllability: 'C3' },
    ]
    return base.map(h => ({ ...h, asil: deriveAsil(h as Hazard) }))
  }, [itemDefinition])

  const safetyGoals: SafetyGoal[] = useMemo(() => {
    return [
      { id: 'SG-01', text: 'Prevent unintended lane change leading to collision.', asil: 'D' },
      { id: 'SG-02', text: 'Prevent loss of speed control leading to unsafe acceleration or deceleration.', asil: 'C' },
      { id: 'SG-03', text: 'Detect and mitigate failure to recognize stopped vehicles ahead.', asil: 'C' },
      { id: 'SG-04', text: 'Ensure timely and effective driver takeover requests.', asil: 'C' },
    ]
  }, [hara])

  const fsrs: FSR[] = useMemo(() => {
    const lines = fsrInput.split(/\n+/).map(s => s.trim()).filter(Boolean)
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
  }, [fsrInput])

  const audit = useMemo(() => {
    const sgIds = new Set(safetyGoals.map(s => s.id))
    const sgCovered = new Set(fsrs.map(f => f.sgId).filter(Boolean) as string[])
    const uncoveredSg = [...sgIds].find(id => !sgCovered.has(id))
    const untracedFsrs = fsrs.filter(f => !f.sgId)
    return { uncoveredSg, untracedFsrs }
  }, [safetyGoals, fsrs])

  const haraDoc = useMemo(() => {
    return [
      'HARA Report (Draft)',
      `Item Definition: ${itemDefinition}`,
      '',
      ...hara.map(h => `- ${h.id} ${h.title} [S:${h.severity} E:${h.exposure} C:${h.controllability}] → ASIL ${h.asil}`),
      '',
      'Derived Safety Goals:',
      ...safetyGoals.map(s => `- ${s.id} (${s.asil}): ${s.text}`),
    ].join('\n')
  }, [itemDefinition, hara, safetyGoals])

  const traceDoc = useMemo(() => {
    const sgToFsrs: Record<string, string[]> = {}
    safetyGoals.forEach(s => { sgToFsrs[s.id] = [] })
    fsrs.forEach(f => { if (f.sgId) sgToFsrs[f.sgId].push(f.id) })
    return [
      'FSR List with Traceability Links',
      ...safetyGoals.map(s => `- ${s.id} → ${sgToFsrs[s.id].length ? sgToFsrs[s.id].join(', ') : '(none)'}`),
      '',
      'FSRs:',
      ...fsrs.map(f => `- ${f.id} ${f.sgId ? `(← ${f.sgId})` : '(untraced)'}: ${f.text}`),
    ].join('\n')
  }, [safetyGoals, fsrs])

  const auditDoc = useMemo(() => {
    const lines = [
      'Audit Readiness Report',
      '',
      audit.uncoveredSg
        ? `Traceability Gap: Uncovered Safety Goal — ${audit.uncoveredSg} has no downstream FSR link.`
        : 'No uncovered Safety Goal detected.',
      audit.untracedFsrs.length
        ? `Compliance Issue: Untraced Artifact — ${audit.untracedFsrs.map(f => f.id).join(', ')} not linked to any SG (ISO 26262 Part 4, Clause 7).`
        : 'No untraced FSRs detected.',
    ]
    return lines.join('\n')
  }, [audit])

  const download = (name: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${name}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: 24, fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8 }}>Agentic Compliance PoC (v1) — IAV-Demo</h1>
      <p style={{ color: '#475569', marginBottom: 16 }}>
        Goal: Automate Concept Phase and System-Level traceability per ISO 26262 (HARA → SGs → FSRs) and flag compliance gaps.
      </p>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>1) Input</h2>
        <label style={{ display: 'block', fontSize: 12, color: '#334155', marginBottom: 6 }}>Item Definition</label>
        <textarea value={itemDefinition} onChange={e => setItemDefinition(e.target.value)} rows={3} style={{ width: '100%', padding: 12, border: '1px solid #CBD5E1', borderRadius: 8 }}/>
        <label style={{ display: 'block', fontSize: 12, color: '#334155', margin: '12px 0 6px' }}>Functional Safety Requirements (FSRs)</label>
        <textarea value={fsrInput} onChange={e => setFsrInput(e.target.value)} rows={8} style={{ width: '100%', padding: 12, border: '1px solid #CBD5E1', borderRadius: 8 }}/>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>2) Generated</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12 }}>
          <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 16 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>HARA Report</h3>
            <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{haraDoc}</pre>
            <button onClick={() => download('HARA_Report', haraDoc)} style={{ marginTop: 8 }}>Download</button>
          </div>
          <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 16 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>FSR List with Traceability</h3>
            <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{traceDoc}</pre>
            <button onClick={() => download('FSR_Traceability', traceDoc)} style={{ marginTop: 8 }}>Download</button>
          </div>
          <div style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: 16 }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Audit Readiness Report</h3>
            <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{auditDoc}</pre>
            <button onClick={() => download('Audit_Readiness_Report', auditDoc)} style={{ marginTop: 8 }}>Download</button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default App
