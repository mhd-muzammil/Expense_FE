import { Fragment, useEffect, useState } from 'react'
import { UserRound, ArrowUpCircle, ArrowDownCircle, Scale, ChevronRight, ChevronDown, Info } from 'lucide-react'
import useExpenseStore from '@/store/useExpenseStore'
import { CURRENCY_SYMBOL } from '@/lib/brand'
import { fetchPersonalPnl, type PersonalPnlData } from '@/lib/api'

// Personal P&L: the bank rows marked Personal, month by month for one
// financial year. Shown under the Personal entries on the IDFC Statement page;
// these rows are kept out of the company P&L.

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthLabel = (key: string) => {
  const [y, m] = key.split('-')
  return `${MONTH_NAMES[parseInt(m, 10) - 1] ?? m} ${y}`
}
const money = (v: string | number, blankZero = false) => {
  const n = typeof v === 'string' ? parseFloat(v) : v
  if (!n || isNaN(n)) return blankZero ? '–' : `${CURRENCY_SYMBOL}0`
  const sign = n < 0 ? '-' : ''
  return `${sign}${CURRENCY_SYMBOL}${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}
const fmtDate = (d: string) => {
  const [y, m, day] = d.split('-')
  return `${day}-${m}-${y}`
}
const netClass = (v: string) =>
  parseFloat(v) < 0 ? 'text-red-600 dark:text-red-400' : parseFloat(v) > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-surface-500'

export default function PersonalPnl({ refreshKey, onShowUnsorted }: {
  // Changes whenever a row is marked / unmarked, so the totals follow.
  refreshKey: string
  // Opens the rows nobody has sorted yet.
  onShowUnsorted: () => void
}) {
  const addToast = useExpenseStore((s) => s.addToast)
  const [data, setData] = useState<PersonalPnlData | null>(null)
  const [fy, setFy] = useState<number | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState<Set<string>>(new Set())

  useEffect(() => {
    let alive = true
    fetchPersonalPnl(fy)
      .then((d) => { if (alive) setData(d) })
      .catch(() => addToast('error', 'Failed to load the Personal P&L'))
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [fy, refreshKey, addToast])

  const toggle = (mk: string) =>
    setOpen((p) => { const n = new Set(p); if (n.has(mk)) n.delete(mk); else n.add(mk); return n })

  return (
    <section className="mt-8 animate-fade-in">
      <div className="flex flex-col gap-3 mb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-900/30">
            <UserRound className="w-4 h-4 text-violet-600 dark:text-violet-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-surface-900 dark:text-white">Personal P&amp;L</h3>
            <p className="text-sm text-surface-500 dark:text-surface-400">The Personal entries above, month by month — kept out of the company P&amp;L</p>
          </div>
        </div>
        {data && (
          <select
            value={data.fy_start}
            onChange={(e) => { setLoading(true); setFy(parseInt(e.target.value, 10)) }}
            className="px-3 py-2.5 rounded-lg text-sm font-semibold bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-surface-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            {data.available_fys.map((y) => (
              <option key={y} value={y}>FY {y}-{String(y + 1).slice(-2)}</option>
            ))}
          </select>
        )}
      </div>

      {data && data.unsorted_count > 0 && (
        <div className="flex items-start gap-2 mb-5 px-4 py-3 rounded-xl text-sm bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 border border-amber-200/70 dark:border-amber-800/50">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            {data.unsorted_count} transaction{data.unsorted_count === 1 ? ' is' : 's are'} not sorted yet, so they are not counted here.{' '}
            <button onClick={onShowUnsorted} className="font-semibold underline underline-offset-2 hover:no-underline">
              Show them
            </button>
          </span>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-14 rounded-xl" />)}
        </div>
      ) : data && (
        <div className={loading ? 'opacity-60 transition-opacity' : ''}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
            <div className="rounded-2xl bg-white dark:bg-surface-800 border border-surface-100 dark:border-surface-700 p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-red-500"><ArrowUpCircle className="w-3.5 h-3.5" /> Money out</div>
              <div className="text-2xl font-bold text-red-600 dark:text-red-400">{money(data.total_out)}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-surface-800 border border-surface-100 dark:border-surface-700 p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-500"><ArrowDownCircle className="w-3.5 h-3.5" /> Money in</div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{money(data.total_in)}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-surface-800 border border-surface-100 dark:border-surface-700 p-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-surface-500"><Scale className="w-3.5 h-3.5" /> Net ({data.fy_label})</div>
              <div className={`text-2xl font-bold ${netClass(data.net)}`}>{money(data.net)}</div>
            </div>
          </div>

          {data.count === 0 ? (
            <p className="px-4 py-6 text-sm text-center text-surface-500 dark:text-surface-400 rounded-2xl bg-white dark:bg-surface-800 border border-surface-100 dark:border-surface-700">
              Nothing marked Personal in {data.fy_label}.
            </p>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-surface-800 shadow-sm border border-surface-100 dark:border-surface-700 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-surface-50 dark:bg-surface-900/50 border-b border-surface-100 dark:border-surface-700">
                      <th className="text-left p-3 font-semibold text-surface-600 dark:text-surface-400">MONTH</th>
                      <th className="text-right p-3 font-semibold text-surface-600 dark:text-surface-400 whitespace-nowrap">MONEY OUT</th>
                      <th className="text-right p-3 font-semibold text-surface-600 dark:text-surface-400 whitespace-nowrap">MONEY IN</th>
                      <th className="text-right p-3 font-semibold text-surface-600 dark:text-surface-400">NET</th>
                      <th className="text-right p-3 font-semibold text-surface-600 dark:text-surface-400 whitespace-nowrap">ENTRIES</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.months.map((m) => {
                      const isOpen = open.has(m.month)
                      const empty = m.count === 0
                      return (
                        <Fragment key={m.month}>
                          <tr
                            onClick={empty ? undefined : () => toggle(m.month)}
                            className={`border-b border-surface-100 dark:border-surface-700/50 ${empty ? 'text-surface-400 dark:text-surface-500' : 'cursor-pointer hover:bg-surface-50/70 dark:hover:bg-surface-700/30'}`}
                          >
                            <td className="p-3 font-medium whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                {empty ? <span className="w-4" /> : isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                <span className={empty ? '' : 'text-surface-800 dark:text-surface-100'}>{monthLabel(m.month)}</span>
                              </span>
                            </td>
                            <td className="p-3 text-right whitespace-nowrap text-red-600 dark:text-red-400">{money(m.money_out, true)}</td>
                            <td className="p-3 text-right whitespace-nowrap text-emerald-600 dark:text-emerald-400">{money(m.money_in, true)}</td>
                            <td className={`p-3 text-right whitespace-nowrap font-semibold ${empty ? '' : netClass(m.net)}`}>{empty ? '–' : money(m.net)}</td>
                            <td className="p-3 text-right">{m.count || '–'}</td>
                          </tr>
                          {isOpen && m.transactions.map((t) => (
                            <tr key={t.id} className="bg-surface-50/60 dark:bg-surface-900/30 border-b border-surface-100 dark:border-surface-700/50 text-xs">
                              <td className="py-2 pl-10 pr-3 text-surface-600 dark:text-surface-300" colSpan={1}>
                                <div className="whitespace-nowrap">{fmtDate(t.txn_date)}</div>
                                <div className="text-surface-500 dark:text-surface-400 break-words max-w-xs sm:max-w-md">{t.narration}</div>
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap align-top text-red-600 dark:text-red-400">{money(t.debit, true)}</td>
                              <td className="py-2 px-3 text-right whitespace-nowrap align-top text-emerald-600 dark:text-emerald-400">{money(t.credit, true)}</td>
                              <td className="py-2 px-3" />
                              <td className="py-2 px-3 text-right align-top text-surface-400 whitespace-nowrap">{t.bank_display}</td>
                            </tr>
                          ))}
                        </Fragment>
                      )
                    })}
                    <tr className="bg-surface-50 dark:bg-surface-900/50 font-bold">
                      <td className="p-3 text-surface-800 dark:text-surface-100">Total</td>
                      <td className="p-3 text-right whitespace-nowrap text-red-600 dark:text-red-400">{money(data.total_out)}</td>
                      <td className="p-3 text-right whitespace-nowrap text-emerald-600 dark:text-emerald-400">{money(data.total_in)}</td>
                      <td className={`p-3 text-right whitespace-nowrap ${netClass(data.net)}`}>{money(data.net)}</td>
                      <td className="p-3 text-right text-surface-700 dark:text-surface-200">{data.count}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
