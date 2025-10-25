import { useMemo, useState } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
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

function Shell() {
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
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-50 backdrop-blur border-b border-slate-800 bg-slate-900/70">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="text-lg font-bold">IAV Demo Portal <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-cyan-400 text-slate-900">Agentic Compliance PoC</span></div>
          <nav className="flex items-center gap-4 text-sm text-slate-300">
            <Link to="/" className="hover:text-cyan-300">Inputs</Link>
            <Link to="/hara" className="hover:text-cyan-300">HARA</Link>
            <Link to="/trace" className="hover:text-cyan-300">Traceability</Link>
            <Link to="/audit" className="hover:text-cyan-300">Audit</Link>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <section className="lg:col-span-2 bg-slate-900/50 border border-slate-800 rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">Input</h3>
            <label className="block text-xs text-slate-400 mb-1">Item Definition</label>
            <textarea className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 mb-4" rows={4} value={itemDefinition} onChange={e => setItemDefinition(e.target.value)} />
            <label className="block text-xs text-slate-400 mb-1">Functional Safety Requirements (FSRs)</label>
            <textarea className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3" rows={10} value={fsrInput} onChange={e => setFsrInput(e.target.value)} />
          </section>

          <aside className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
            <h3 className="text-sm font-semibold mb-3">Quick View</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3"><div className="text-xs text-slate-400">Hazards</div><div className="text-xl font-bold">{hara.length}</div></div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3"><div className="text-xs text-slate-400">Safety Goals</div><div className="text-xl font-bold">{safetyGoals.length}</div></div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3"><div className="text-xs text-slate-400">FSRs</div><div className="text-xl font-bold">{fsrs.length}</div></div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3"><div className="text-xs text-slate-400">Untraced FSRs</div><div className="text-xl font-bold">{audit.untracedFsrs.length}</div></div>
            </div>
          </aside>
        </div>

        <Routes>
          <Route path="/" element={
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
                  <h3 className="text-sm font-semibold mb-3">HARA Report</h3>
                  <pre className="whitespace-pre-wrap text-sm text-slate-300">{haraDoc}</pre>
                  <button className="mt-3 text-sm px-3 py-2 rounded-lg bg-cyan-400 text-slate-900" onClick={() => download('HARA_Report', haraDoc)}>Download</button>
                </section>
                <section className="bg-slate-900/50 border border-slate-800 rounded-xl p-4">
                  <h3 className="text-sm font-semibold mb-3">Audit Readiness Report</h3>
                  <pre className="whitespace-pre-wrap text-sm text-slate-300">{auditDoc}</pre>
                  <button className="mt-3 text-sm px-3 py-2 rounded-lg bg-cyan-400 text-slate-900" onClick={() => download('Audit_Readiness_Report', auditDoc)}>Download</button>
                </section>
                <section className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 lg:col-span-2">
                  <h3 className="text-sm font-semibold mb-3">FSR List with Traceability</h3>
                  <pre className="whitespace-pre-wrap text-sm text-slate-300">{traceDoc}</pre>
                  <button className="mt-3 text-sm px-3 py-2 rounded-lg bg-cyan-400 text-slate-900" onClick={() => download('FSR_Traceability', traceDoc)}>Download</button>
                </section>
              </div>
            </>
          } />
          <Route path="/hara" element={<section className="bg-slate-900/50 border border-slate-800 rounded-xl p-4"><h3 className="text-sm font-semibold mb-3">HARA Report</h3><pre className="whitespace-pre-wrap text-sm text-slate-300">{haraDoc}</pre></section>} />
          <Route path="/trace" element={<section className="bg-slate-900/50 border border-slate-800 rounded-xl p-4"><h3 className="text-sm font-semibold mb-3">FSR List with Traceability</h3><pre className="whitespace-pre-wrap text-sm text-slate-300">{traceDoc}</pre></section>} />
          <Route path="/audit" element={<section className="bg-slate-900/50 border border-slate-800 rounded-xl p-4"><h3 className="text-sm font-semibold mb-3">Audit Readiness Report</h3><pre className="whitespace-pre-wrap text-sm text-slate-300">{auditDoc}</pre></section>} />
        </Routes>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </StoreProvider>
  )
}
