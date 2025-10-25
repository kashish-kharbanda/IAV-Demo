import { createContext, useContext, useMemo, useState } from 'react'
import { buildAudit, buildHaraDoc, buildTraceDoc, computeHara, deriveSafetyGoals, parseFsrs } from './logic'

type Store = {
  itemDefinition: string
  setItemDefinition: (v: string) => void
  fsrInput: string
  setFsrInput: (v: string) => void
  haraDoc: string
  traceDoc: string
  auditDoc: string
  stats: { hazards: number; goals: number; fsrs: number; untraced: number }
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [itemDefinition, setItemDefinition] = useState(
    'Level 3 Highway Automated Driving Function (H-ADF) for lane keeping and speed control on limited-access highways.'
  )
  const [fsrInput, setFsrInput] = useState(
    `FSR-01: System shall prevent unintended lane departures.\nFSR-02: System shall maintain safe following distance.\nFSR-03: System shall execute controlled deceleration upon critical sensor fault.\nFSR-04: System shall detect torque sensor anomalies.\nFSR-05: System shall validate camera input integrity.\nFSR-06: System shall issue HMI takeover requests within 1s of critical failures.\nFSR-07: System shall transition to MRM within 5s on actuator loss.\nFSR-08: System shall monitor CAN bus health.\nFSR-09: System shall log safety-relevant events.\nFSR-10: System shall plausibilize localization (GNSS/IMU/fusion).\nFSR-11: System shall degrade to minimal risk speed on degraded perception.\nFSR-12: System shall verify lane model confidence.`
  )

  const hara = useMemo(() => computeHara(itemDefinition), [itemDefinition])
  const sgs = useMemo(() => deriveSafetyGoals(hara), [hara])
  const fsrs = useMemo(() => parseFsrs(fsrInput), [fsrInput])

  const haraDoc = useMemo(() => buildHaraDoc(itemDefinition, hara, sgs), [itemDefinition, hara, sgs])
  const traceDoc = useMemo(() => buildTraceDoc(sgs, fsrs), [sgs, fsrs])
  const audit = useMemo(() => buildAudit(fsrs, sgs), [fsrs, sgs])
  const auditDoc = audit.text

  const value: Store = {
    itemDefinition,
    setItemDefinition,
    fsrInput,
    setFsrInput,
    haraDoc,
    traceDoc,
    auditDoc,
    stats: { hazards: hara.length, goals: sgs.length, fsrs: fsrs.length, untraced: audit.untraced.length },
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}


