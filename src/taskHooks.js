// Task hooks shared by Tasks, Today, the editor and the focus runner.
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useData } from './data.jsx'
import { haptic, useUX } from './ux.jsx'
import { fmtDay, keyOf } from './taskDates.js'
import { focusTimer, isNative } from './native.js'
import { movePatch } from './moveDay.js'

const short = s => (s.length > 28 ? s.slice(0, 27) + '…' : s)

/** task actions with haptics + Undo toasts, shared by Tasks, Today and the focus runner */
export function useTaskOps() {
  const { toggleTask, snoozeTasks, restoreTasks, removeTask, planTasks, updateTask } = useData()
  const { toast } = useUX()
  return useMemo(() => {
    const undo = snaps => ({ label: 'Undo', onClick: () => { restoreTasks(snaps); haptic(8) } })
    return {
      complete: t => {
        const r = toggleTask(t.id)
        if (!r || r.prev.done) return r
        haptic(18)
        if (r.prev.repeat) toast(`Next: ${fmtDay(r.next.due, keyOf(), { long: true })}`, { icon: '🔁', action: undo([r.prev]) })
        else toast(`Done · ${short(t.title)}`, { icon: '✅', action: undo([r.prev]) })
        return r
      },
      snooze: list => {
        list = Array.isArray(list) ? list : [list]
        if (!list.length) return
        const prev = snoozeTasks(list.map(t => t.id))
        haptic(12)
        toast(list.length === 1 ? `Moved to tomorrow · ${short(list[0].title)}` : `Moved ${list.length} tasks to tomorrow`, { icon: '🌙', action: undo(prev) })
      },
      /** move one task to `day` ('YYYY-MM-DD', or null = Someday); also callable as move({ t, day }) via useTaskAct */
      move: (t, day) => {
        if (day === undefined && t?.t) ({ t, day } = t)
        const today = keyOf()
        updateTask(t.id, movePatch(t, day, today))
        haptic(12)
        const where = day ? fmtDay(day < today ? today : day, today, { long: true }) : 'Someday'
        toast(`Moved to ${where} · ${short(t.title)}`, { icon: '📅', action: undo([t]) })
      },
      remove: t => { removeTask(t.id); haptic(12); toast(`Deleted · ${short(t.title)}`, { icon: '🗑️', action: undo([t]) }) },
      plan: (list, on = true) => {
        list = Array.isArray(list) ? list : [list]
        planTasks(list.map(t => t.id), on ? keyOf() : null)
        haptic(10)
      },
    }
  }, [toggleTask, snoozeTasks, restoreTasks, removeTask, planTasks, updateTask, toast])
}

/** a stable (kind, task) => void callback, so memoized rows don't re-render when unrelated data changes */
export function useTaskAct() {
  const ops = useTaskOps()
  const ref = useRef(ops)
  useEffect(() => { ref.current = ops })
  return useCallback((kind, t) => ref.current[kind](t), [])
}

/** focus rounds logged per task id */
export function useRoundsByTask() {
  const { focus } = useData()
  return useMemo(() => {
    const m = {}
    for (const f of focus) if (f.taskId) m[f.taskId] = (m[f.taskId] || 0) + 1
    return m
  }, [focus])
}

const breakFor = m => ({ 25: 5, 50: 10, 90: 15 })[m] || Math.max(3, Math.round(m / 5))
/** stable "focus on this task" callback (same config as the Focus tab's default); null without startFocus */
export function useFocusOn(startFocus) {
  const { settings } = useData()
  const ref = useRef({ settings, startFocus })
  useEffect(() => { ref.current = { settings, startFocus } })
  const fn = useCallback(async t => {
    const { settings, startFocus } = ref.current
    const f = settings.focusLen || 25
    if (isNative) await focusTimer.ensurePermission()
    startFocus({ focus: f, brk: breakFor(f), taskId: t.id, label: t.title, sound: 'mix:deep', block: settings.focusBlock })
  }, [])
  return startFocus ? fn : null
}

