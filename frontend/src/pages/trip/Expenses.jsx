import { useMemo, useState } from 'react'
import { Plus, Wallet, ArrowRight, Check, Trash2, HandCoins } from 'lucide-react'
import { api } from '../../lib/api'
import { CURRENCIES, EXPENSE_CATS } from '../../lib/constants'
import { fmtDay, todayIn } from '../../lib/dates'
import { money } from '../../lib/format'
import { Avatar, Check as CheckBox, CountUp, Empty, Field, Modal, Segmented, Skeleton, useAsync, useUi } from '../../components/ui'
import { useTrip } from './TripLayout'

export default function Expenses() {
  const { trip, members, canEdit, me } = useTrip()
  const { toast, confirm } = useUi()
  const expenses = useAsync(() => api.get(`trips/${trip.id}/expenses/`), [trip.id])
  const summary = useAsync(() => api.get(`trips/${trip.id}/expenses/summary/`), [trip.id])
  const [form, setForm] = useState(null)
  const [cur, setCur] = useState(null)
  const memberById = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m])), [members])
  const reload = () => { expenses.reload(); summary.reload() }

  const currencies = summary.data?.currencies || []
  const active = currencies.find((c) => c.currency === cur) || currencies.find((c) => c.currency === trip.currency) || currencies[0]
  const myBal = active?.balances.find((b) => b.member === me?.id)
  const maxAbs = Math.max(1, ...(active?.balances || []).map((b) => Math.abs(Number(b.amount))))

  const grouped = useMemo(() => {
    const g = {}
    for (const e of expenses.data || []) (g[e.date] ||= []).push(e)
    return Object.entries(g).sort(([a], [b]) => b.localeCompare(a))
  }, [expenses.data])

  const settle = async (s) => {
    const ok = await confirm({
      title: 'Registrar pago',
      text: `${s.from_name} le pagó ${money(s.amount, active.currency, { cents: true })} a ${s.to_name}.`,
      ok: 'Registrar',
    })
    if (!ok) return
    try {
      await api.post(`trips/${trip.id}/expenses/`, {
        description: 'Pago de deuda', amount: s.amount, currency: active.currency, paid_by: s.from,
        is_settlement: true, category: 'other', split_mode: 'amounts', shares: [{ member: s.to, amount: s.amount }], date: todayIn(trip.timezone),
      })
      toast('Pago registrado 🤝', 'ok')
      reload()
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const remove = async (e) => {
    if (!(await confirm({ title: '¿Borrar el gasto?', text: e.description, ok: 'Borrar', danger: true }))) return
    await api.del(`trips/${trip.id}/expenses/${e.id}/`)
    reload()
  }

  return (
    <main className="page narrow">
      <div className="row between">
        <h1>Gastos</h1>
        {canEdit && <button className="btn primary hide-mobile" onClick={() => setForm({})}><Plus size={18} /> Agregar gasto</button>}
      </div>

      {(summary.loading && !summary.data) ? (
        <Skeleton h={160} className="mt-16" />
      ) : active ? (
        <>
          {currencies.length > 1 && (
            <div className="chips mt-16">
              {currencies.map((c) => (
                <button key={c.currency} className={`chip click ${active.currency === c.currency ? 'sel' : ''}`} onClick={() => setCur(c.currency)}>{c.currency}</button>
              ))}
            </div>
          )}
          <div className="stats mt-16">
            <div className="card stat">
              <div className="small muted bold">Gasto total del grupo</div>
              <div className="v"><CountUp value={active.total} format={(v) => money(Math.round(v), active.currency)} /></div>
              <div className="tiny muted">{money(Number(active.total) / Math.max(1, members.length), active.currency)} por persona</div>
            </div>
            <div className="card stat">
              <div className="small muted bold">Tu saldo</div>
              <div className={`v ${Number(myBal?.amount || 0) >= 0 ? 'pos' : 'neg'}`}>
                {Number(myBal?.amount || 0) === 0 ? 'Al día ✓' : <CountUp value={Math.abs(Number(myBal.amount))} format={(v) => money(Math.round(v), active.currency)} />}
              </div>
              <div className="tiny muted">{Number(myBal?.amount || 0) > 0 ? 'te deben' : Number(myBal?.amount || 0) < 0 ? 'debés' : 'no debés nada'}</div>
            </div>
          </div>

          {active.settlements.length > 0 && (
            <div className="section">
              <div className="section-head"><h2>Para quedar a mano</h2></div>
              <div className="card">
                {active.settlements.map((s, i) => (
                  <div key={i} className="list-item" style={{ padding: '12px 14px' }}>
                    <Avatar person={memberById[s.from] || { name: s.from_name }} size={30} />
                    <ArrowRight size={16} className="muted" />
                    <Avatar person={memberById[s.to] || { name: s.to_name }} size={30} />
                    <div className="grow small" style={{ minWidth: 0 }}>
                      <b>{s.from === me?.id ? 'Vos' : s.from_name.split(' ')[0]}</b> le {s.from === me?.id ? 'pagás' : 'paga'} a <b>{s.to === me?.id ? 'vos' : s.to_name.split(' ')[0]}</b>
                      <div className="money">{money(s.amount, active.currency, { cents: true })}</div>
                    </div>
                    {canEdit && <button className="btn sm" onClick={() => settle(s)}><Check size={15} /> Pagado</button>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="section">
            <div className="section-head"><h2>Saldos</h2></div>
            <div className="card pad col gap-16">
              {active.balances.map((b) => {
                const v = Number(b.amount)
                const pct = (Math.abs(v) / maxAbs) * 50
                return (
                  <div key={b.member} className="row">
                    <Avatar person={memberById[b.member] || { name: b.name }} size={30} />
                    <div className="grow">
                      <div className="row between small"><b>{b.name}</b><span className={`money ${v >= 0 ? 'pos' : 'neg'}`}>{v > 0 ? '+' : ''}{money(v, active.currency, { cents: true })}</span></div>
                      <div className="bal-bar mt-4">
                        <span className="mid" />
                        <span className="fill" style={v >= 0 ? { left: '50%', width: `${pct}%`, background: 'var(--green)' } : { right: '50%', width: `${pct}%`, background: 'var(--red)' }} />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {Object.keys(active.by_category).length > 0 && (
            <div className="section">
              <div className="section-head"><h2>En qué se fue</h2></div>
              <div className="card pad col gap-12">
                {Object.entries(active.by_category).sort((a, b) => b[1] - a[1]).map(([k, v]) => {
                  const C = EXPENSE_CATS[k] || EXPENSE_CATS.other
                  return (
                    <div key={k}>
                      <div className="row between small"><span className="row gap-6"><C.icon size={15} color={C.color} /> {C.label}</span><b className="money">{money(v, active.currency)}</b></div>
                      <div className="progress mt-4"><span style={{ width: `${(Number(v) / Number(active.total || 1)) * 100}%`, background: C.color }} /></div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      ) : null}

      <div className="section">
        <div className="section-head"><h2>Movimientos</h2></div>
        {expenses.loading && !expenses.data ? (
          <Skeleton h={120} />
        ) : !grouped.length ? (
          <div className="card">
            <Empty icon={Wallet} title="Sin gastos todavía"
              text="Cargá lo que paga cada uno y Rumbo calcula quién le debe a quién, con la menor cantidad de transferencias."
              action={canEdit && <button className="btn primary" onClick={() => setForm({})}><Plus size={18} /> Agregar gasto</button>} />
          </div>
        ) : (
          grouped.map(([date, list]) => (
            <div key={date} className="mt-16">
              <div className="muted bold small">{fmtDay(date).replace(/^./, (c) => c.toUpperCase())}</div>
              <div className="card mt-8">
                {list.map((e) => {
                  const C = e.is_settlement ? { icon: HandCoins, color: 'var(--green)', label: 'Pago' } : EXPENSE_CATS[e.category] || EXPENSE_CATS.other
                  const payer = memberById[e.paid_by]
                  const mine = e.shares.find((s) => s.member === me?.id)
                  const to = e.is_settlement ? memberById[e.shares[0]?.member] : null
                  return (
                    <div key={e.id} className="list-item" style={{ padding: '12px 14px', cursor: canEdit && !e.is_settlement ? 'pointer' : 'default' }}
                      onClick={() => canEdit && !e.is_settlement && setForm(e)}>
                      <span className="ev-icon" style={{ width: 40, height: 40, background: `color-mix(in srgb, ${C.color} 14%, white)`, color: C.color }}><C.icon size={19} /></span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="bold small truncate">{e.is_settlement ? `${payer?.name || '?'} → ${to?.name || '?'}` : e.description}</div>
                        <div className="tiny muted">{e.is_settlement ? 'Pago de deuda' : `Pagó ${payer?.id === me?.id ? 'vos' : payer?.name || '?'} · ${e.shares.length} ${e.shares.length === 1 ? 'persona' : 'personas'}`}</div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="money">{money(e.amount, e.currency, { cents: true })}</div>
                        {mine && !e.is_settlement && <div className="tiny muted">tu parte {money(mine.amount, e.currency, { cents: true })}</div>}
                      </div>
                      {canEdit && e.is_settlement && (
                        <button className="iconbtn" onClick={(ev) => { ev.stopPropagation(); remove(e) }} aria-label="Borrar"><Trash2 size={16} /></button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {canEdit && <button className="fab hide-desktop" onClick={() => setForm({})} aria-label="Agregar gasto"><Plus size={28} /></button>}
      {form && (
        <ExpenseForm expense={form.id ? form : null} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload() }}
          onDelete={form.id ? async () => { await remove(form); setForm(null) } : null} />
      )}
    </main>
  )
}

function ExpenseForm({ expense, onClose, onSaved, onDelete }) {
  const { trip, members, me } = useTrip()
  const [f, setF] = useState(() => ({
    description: expense?.description || '',
    amount: expense?.amount || '',
    currency: expense?.currency || trip.currency,
    paid_by: expense?.paid_by || me?.id,
    date: expense?.date || todayIn(trip.timezone),
    category: expense?.category || 'food',
    split_mode: expense?.split_mode || 'equal',
    notes: expense?.notes || '',
  }))
  const [shares, setShares] = useState(() => {
    const init = {}
    if (expense) for (const s of expense.shares) init[s.member] = { on: true, amount: s.amount, weight: s.weight }
    else for (const m of members) init[m.id] = { on: true, amount: '', weight: 1 }
    for (const m of members) init[m.id] ||= { on: false, amount: '', weight: 1 }
    return init
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? v.target.value : v }))
  const setShare = (id, patch) => setShares((s) => ({ ...s, [id]: { ...s[id], ...patch } }))
  const selected = members.filter((m) => shares[m.id]?.on)
  const amount = Number(f.amount || 0)
  const assigned = selected.reduce((acc, m) => acc + Number(shares[m.id].amount || 0), 0)
  const totalW = selected.reduce((acc, m) => acc + Number(shares[m.id].weight || 0), 0)

  const preview = (m) => {
    if (!shares[m.id]?.on || !amount) return null
    if (f.split_mode === 'equal') return amount / selected.length
    if (f.split_mode === 'shares') return totalW ? (amount * Number(shares[m.id].weight || 0)) / totalW : 0
    return null
  }

  const submit = async () => {
    setSaving(true)
    setError('')
    const body = {
      ...f,
      shares: selected.map((m) => ({ member: m.id, amount: shares[m.id].amount || 0, weight: shares[m.id].weight || 1 })),
    }
    try {
      if (expense) await api.patch(`trips/${trip.id}/expenses/${expense.id}/`, body)
      else await api.post(`trips/${trip.id}/expenses/`, body)
      onSaved()
    } catch (e) {
      setError(e.message)
      setSaving(false)
    }
  }

  const valid = f.description.trim() && amount > 0 && selected.length && (f.split_mode !== 'amounts' || Math.abs(assigned - amount) < 0.01)

  return (
    <Modal title={expense ? 'Editar gasto' : 'Nuevo gasto'} onClose={onClose}
      footer={
        <>
          {onDelete && <button className="btn danger" onClick={onDelete}><Trash2 size={17} /></button>}
          <button className="btn primary grow" disabled={!valid || saving} onClick={submit}>{saving ? 'Guardando…' : 'Guardar'}</button>
        </>
      }>
      <div className="col gap-16">
        <div className="row">
          <select className="select" style={{ width: 100, height: 56, fontWeight: 700 }} value={f.currency} onChange={set('currency')}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <input className="input big grow" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={f.amount} onChange={set('amount')} autoFocus={!expense} />
        </div>
        <Field label="¿En qué?"><input className="input" value={f.description} onChange={set('description')} placeholder="Súper, nafta, cena…" maxLength={160} /></Field>
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {Object.entries(EXPENSE_CATS).map(([k, c]) => (
            <button type="button" key={k} className={`chip click ${f.category === k ? 'sel' : ''}`} onClick={() => set('category')(k)}><c.icon size={14} /> {c.label}</button>
          ))}
        </div>
        <div className="grid2">
          <Field label="Pagó">
            <select className="select" value={f.paid_by} onChange={(e) => set('paid_by')(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.id === me?.id ? `${m.name} (vos)` : m.name}</option>)}
            </select>
          </Field>
          <Field label="Fecha"><input type="date" className="input" value={f.date} onChange={set('date')} /></Field>
        </div>
        <Field label="¿Cómo se divide?">
          <Segmented value={f.split_mode} onChange={set('split_mode')} options={[['equal', 'Iguales'], ['amounts', 'Montos'], ['shares', 'Proporción']]} />
        </Field>
        <div className="card">
          {members.map((m) => {
            const p = preview(m)
            return (
              <div key={m.id} className="list-item" style={{ padding: '8px 12px' }}>
                <CheckBox checked={shares[m.id]?.on} onChange={(v) => setShare(m.id, { on: v })}>
                  <Avatar person={m} size={28} />
                  <span className="small bold">{m.name}</span>
                </CheckBox>
                <span className="grow" />
                {shares[m.id]?.on && f.split_mode === 'amounts' && (
                  <input className="input" style={{ width: 110, height: 38 }} type="number" min="0" step="0.01" value={shares[m.id].amount}
                    onChange={(e) => setShare(m.id, { amount: e.target.value })} />
                )}
                {shares[m.id]?.on && f.split_mode === 'shares' && (
                  <input className="input" style={{ width: 70, height: 38 }} type="number" min="0" step="0.5" value={shares[m.id].weight}
                    onChange={(e) => setShare(m.id, { weight: e.target.value })} title="Partes (ej.: una pareja = 2)" />
                )}
                {p != null && <span className="money small muted" style={{ minWidth: 80, textAlign: 'right' }}>{money(p, f.currency, { cents: true })}</span>}
              </div>
            )
          })}
        </div>
        {f.split_mode === 'amounts' && amount > 0 && (
          <p className={`small bold ${Math.abs(assigned - amount) < 0.01 ? 'pos' : 'neg'}`}>
            Asignado {money(assigned, f.currency, { cents: true })} de {money(amount, f.currency, { cents: true })}
          </p>
        )}
        {f.split_mode === 'shares' && <p className="tiny muted">Ejemplo: una pareja pone 2, una persona sola 1.</p>}
        {error && <div className="form-error">{error}</div>}
      </div>
    </Modal>
  )
}
