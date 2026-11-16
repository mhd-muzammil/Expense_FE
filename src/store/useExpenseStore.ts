import { create } from 'zustand'
import { TOAST_DURATION_MS } from '@/lib/brand'
import {
  fetchBranches,
  fetchCategories,
  fetchExpenses,
  fetchDashboard,
  createExpense,
  updateExpense,
  deleteExpense,
  login as apiLogin,
  logout as apiLogout,
  fetchMe,
  getStoredToken,
  setStoredToken,
  clearStoredToken,
  type Branch,
  type Expense,
  type DashboardData,
  type ExpenseFormData,
  type Filters,
  type AuthUser,
  type PaymentModeBalance,
  fetchPaymentModeBalances,
  uploadImport,
  deleteAllExpenses,
  fetchProfitLoss,
  type ProfitLossData,
} from '@/lib/api'

interface Toast {
  id: string
  type: 'success' | 'error'
  message: string
}

interface ExpenseStore {
  // Auth
  user: AuthUser | null
  authReady: boolean   // initial auth check completed
  authLoading: boolean // login/me request in flight

  // Data
  branches: Branch[]
  categories: string[]
  expenses: Expense[]
  dashboard: DashboardData | null
  paymentModeBalances: PaymentModeBalance[]
  pnl: ProfitLossData | null
  totalCount: number
  pageSize: number
  statementSummary: { in_statement: number; not_in_statement: number }
  duplicateTotal: number

  // Loading states
  loadingBranches: boolean
  loadingExpenses: boolean
  loadingDashboard: boolean
  loadingPnl: boolean
  submitting: boolean

  // Filters
  filters: Filters
  // P&L has its own filters (financial year + branch), independent of the
  // global expense filters so switching tabs doesn't cross-contaminate.
  pnlFilters: { fy?: number; branch?: string; payment_mode?: string; exclude_loans?: boolean }

  // UI
  toasts: Toast[]
  theme: 'light' | 'dark'
  activeTab: 'dashboard' | 'expenses' | 'pnl' | 'region' | 'invoice' | 'challan' | 'purchase' | 'porder' | 'receipt' | 'pettycash' | 'quote' | 'bos' | 'taxinvoice' | 'idfc' | 'bob' | 'engpnl' | 'sbinvoice' | 'subscription' | 'insights' | 'collections' | 'staffreq' | 'admin' | 'settings'

  // Auth actions
  initAuth: () => Promise<void>
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>

  // Actions
  setBranches: (branches: Branch[]) => void
  setFilters: (filters: Partial<Filters>) => void
  resetFilters: () => void
  setPnlFilters: (filters: Partial<{ fy?: number; branch?: string; payment_mode?: string; exclude_loans?: boolean }>) => void

  loadBranches: () => Promise<void>
  loadCategories: () => Promise<void>
  loadExpenses: () => Promise<void>
  loadDashboard: () => Promise<void>
  loadPaymentModeBalances: () => Promise<void>
  loadProfitLoss: () => Promise<void>
  loadAll: () => Promise<void>

  addExpense: (data: ExpenseFormData) => Promise<void>
  editExpense: (id: number, data: ExpenseFormData) => Promise<void>
  removeExpense: (id: number) => Promise<void>
  removeAllExpenses: (password: string) => Promise<void>
  importExpenses: (file: File) => Promise<void>

  addToast: (type: 'success' | 'error', message: string) => void
  removeToast: (id: string) => void

  toggleTheme: () => void
  setActiveTab: (tab: 'dashboard' | 'expenses' | 'pnl' | 'region' | 'invoice' | 'challan' | 'purchase' | 'porder' | 'receipt' | 'pettycash' | 'quote' | 'bos' | 'taxinvoice' | 'idfc' | 'bob' | 'engpnl' | 'sbinvoice' | 'subscription' | 'insights' | 'collections' | 'staffreq' | 'admin' | 'settings') => void
}

const useExpenseStore = create<ExpenseStore>((set, get) => ({
  // Auth
  user: null,
  authReady: false,
  authLoading: false,

  // Initial state
  branches: [],
  categories: [],
  expenses: [],
  dashboard: null,
  paymentModeBalances: [],
  pnl: null,
  totalCount: 0,
  pageSize: 50,
  statementSummary: { in_statement: 0, not_in_statement: 0 },
  duplicateTotal: 0,

  loadingBranches: false,
  loadingExpenses: false,
  loadingDashboard: false,
  loadingPnl: false,
  submitting: false,

  filters: {},
  pnlFilters: { exclude_loans: true },

  toasts: [],
  theme: (localStorage.getItem('theme') as 'light' | 'dark') || 'light',
  activeTab: 'dashboard',

  // Auth
  initAuth: async () => {
    const token = getStoredToken()
    if (!token) {
      set({ authReady: true, user: null })
      return
    }
    try {
      const user = await fetchMe()
      set({ user, authReady: true })
    } catch {
      // Token rejected — interceptor already cleared it.
      set({ user: null, authReady: true })
    }
  },

  login: async (username, password) => {
    set({ authLoading: true })
    try {
      const { token, ...user } = await apiLogin(username, password)
      setStoredToken(token)
      set({ user, authLoading: false })
      get().addToast('success', `Welcome, ${user.username}`)
    } catch (err) {
      set({ authLoading: false })
      throw err
    }
  },

  logout: async () => {
    try {
      await apiLogout()
    } catch {
      // Ignore — even if server-side delete fails, we clear locally.
    }
    clearStoredToken()
    set({
      user: null,
      branches: [],
      expenses: [],
      dashboard: null,
      pnl: null,
      totalCount: 0,
      filters: {},
      pnlFilters: { exclude_loans: true },
      activeTab: 'dashboard',
    })
  },

  // Setters
  setBranches: (branches) => set({ branches }),
  setFilters: (newFilters) => {
    set((state) => {
      const filters = { ...state.filters, ...newFilters }
      // Clean up empty/undefined values
      Object.keys(filters).forEach((key) => {
        const k = key as keyof Filters
        if (filters[k] === undefined || filters[k] === '') {
          delete filters[k]
        }
      })
      return { filters }
    })
  },
  resetFilters: () => set({ filters: {} }),
  setPnlFilters: (newFilters) => {
    set((state) => {
      const pnlFilters = { ...state.pnlFilters, ...newFilters }
      if (pnlFilters.branch === undefined || pnlFilters.branch === '') delete pnlFilters.branch
      if (pnlFilters.fy === undefined) delete pnlFilters.fy
      if (pnlFilters.payment_mode === undefined || pnlFilters.payment_mode === '') delete pnlFilters.payment_mode
      return { pnlFilters }
    })
  },

  // Data loaders
  loadBranches: async () => {
    set({ loadingBranches: true })
    try {
      const data = await fetchBranches()
      set({ branches: data, loadingBranches: false })
    } catch (err) {
      console.error('Failed to load branches:', err)
      set({ loadingBranches: false })
      get().addToast('error', 'Failed to load branches')
    }
  },

  loadCategories: async () => {
    try {
      const data = await fetchCategories()
      set({ categories: data })
    } catch (err) {
      console.error('Failed to load categories:', err)
      // Non-fatal — dropdowns fall back to empty list; a toast would be noisy.
    }
  },

  loadExpenses: async () => {
    set({ loadingExpenses: true })
    try {
      const data = await fetchExpenses(get().filters)
      set({
        expenses: data.results,
        totalCount: data.count,
        pageSize: data.page_size ?? get().pageSize,
        statementSummary: data.statement_summary ?? { in_statement: 0, not_in_statement: 0 },
        duplicateTotal: data.duplicate_total ?? 0,
        loadingExpenses: false,
      })
    } catch (err) {
      console.error('Failed to load expenses:', err)
      set({ loadingExpenses: false })
      get().addToast('error', 'Failed to load expenses')
    }
  },

  loadDashboard: async () => {
    set({ loadingDashboard: true })
    try {
      const data = await fetchDashboard(get().filters)
      set({ dashboard: data, loadingDashboard: false })
    } catch (err) {
      console.error('Failed to load dashboard:', err)
      set({ loadingDashboard: false })
      get().addToast('error', 'Failed to load dashboard data')
    }
  },

  loadPaymentModeBalances: async () => {
    try {
      const data = await fetchPaymentModeBalances()
      set({ paymentModeBalances: data })
    } catch (err) {
      console.error('Failed to load payment mode balances:', err)
    }
  },

  loadProfitLoss: async () => {
    set({ loadingPnl: true })
    try {
      const data = await fetchProfitLoss(get().pnlFilters)
      set({ pnl: data, loadingPnl: false })
    } catch (err) {
      console.error('Failed to load profit & loss:', err)
      set({ loadingPnl: false })
      get().addToast('error', 'Failed to load P&L report')
    }
  },

  loadAll: async () => {
    const { user, loadBranches, loadCategories, loadExpenses, loadDashboard, loadPaymentModeBalances, loadProfitLoss } = get()
    // Only load what the user is allowed to see — the backend returns 403 for
    // sections they don't have, which would otherwise surface as error toasts.
    const isAdmin = !!user?.is_admin
    const allowed = isAdmin ? ['dashboard', 'expenses', 'pnl'] : (user?.allowed_sections ?? ['dashboard', 'expenses', 'pnl'])

    const jobs: Promise<void>[] = []
    if (allowed.includes('dashboard')) jobs.push(loadDashboard())
    if (allowed.includes('pnl')) jobs.push(loadProfitLoss())
    if (allowed.includes('expenses')) {
      // The ledger view needs branches/categories/expenses/payment-modes.
      jobs.push(loadBranches(), loadCategories(), loadExpenses(), loadPaymentModeBalances())
    } else if (allowed.includes('pettycash')) {
      // Petty Cash (without full expenses access) still needs the branch list
      // for its "spent branch" dropdown.
      jobs.push(loadBranches())
    }
    await Promise.all(jobs)
  },

  // CRUD
  addExpense: async (data) => {
    set({ submitting: true })
    try {
      await createExpense(data)
      set({ submitting: false })
      get().addToast('success', 'Expense added successfully')
      await Promise.all([get().loadExpenses(), get().loadDashboard(), get().loadPaymentModeBalances()])
    } catch (err: any) {
      set({ submitting: false })
      // A possible duplicate is shown in the form itself, with "Add anyway".
      if (err?.response?.data?.duplicate) throw err
      let msg = 'Failed to add expense'
      if (err?.response?.data) {
        if (typeof err.response.data === 'string') {
          msg = err.response.data
        } else if (Array.isArray(err.response.data.non_field_errors)) {
          msg = err.response.data.non_field_errors[0]
        } else {
          const firstErr = Object.values(err.response.data).flat()[0]
          msg = typeof firstErr === 'string' ? firstErr : JSON.stringify(err.response.data)
        }
      }
      get().addToast('error', msg)
      throw err
    }
  },

  editExpense: async (id, data) => {
    set({ submitting: true })
    try {
      await updateExpense(id, data)
      set({ submitting: false })
      get().addToast('success', 'Expense updated successfully')
      await Promise.all([get().loadExpenses(), get().loadDashboard(), get().loadPaymentModeBalances()])
    } catch (err: any) {
      set({ submitting: false })
      let msg = 'Failed to update expense'
      if (err?.response?.data) {
        if (typeof err.response.data === 'string') {
          msg = err.response.data
        } else if (Array.isArray(err.response.data.non_field_errors)) {
          msg = err.response.data.non_field_errors[0]
        } else {
          const firstErr = Object.values(err.response.data).flat()[0]
          msg = typeof firstErr === 'string' ? firstErr : JSON.stringify(err.response.data)
        }
      }
      get().addToast('error', msg)
      throw err
    }
  },

  removeExpense: async (id) => {
    try {
      await deleteExpense(id)
      get().addToast('success', 'Expense deleted successfully')
      await Promise.all([get().loadExpenses(), get().loadDashboard(), get().loadPaymentModeBalances()])
    } catch (err) {
      get().addToast('error', 'Failed to delete expense')
    }
  },

  removeAllExpenses: async (password: string) => {
    set({ submitting: true })
    try {
      await deleteAllExpenses(password)
      set({ submitting: false })
      get().addToast('success', 'All data cleared successfully!')
      get().setFilters({ page: 1 })
      await Promise.all([get().loadExpenses(), get().loadDashboard(), get().loadPaymentModeBalances()])
    } catch (err) {
      set({ submitting: false })
      // Rethrow so the caller (clear modal) can show the specific reason
      // (incorrect password / no password configured).
      throw err
    }
  },

  importExpenses: async (file) => {
    set({ submitting: true })
    try {
      const res = await uploadImport(file)
      set({ submitting: false })
      let msg = res.detail || 'Import completed'
      if (res.errors && res.errors.length > 0) {
        msg += ' | Errors: ' + res.errors.slice(0, 3).join('; ')
        get().addToast('error', msg)
      } else {
        get().addToast('success', msg)
      }
      get().setFilters({ page: 1 })
      await Promise.all([get().loadExpenses(), get().loadDashboard(), get().loadPaymentModeBalances()])
    } catch (err: any) {
      set({ submitting: false })
      let msg = 'Failed to import expenses'
      if (err?.response?.data?.detail) {
        msg = err.response.data.detail
        if (err.response.data.errors && err.response.data.errors.length > 0) {
          msg += ' | ' + err.response.data.errors.slice(0, 3).join('; ')
        }
      }
      get().addToast('error', msg)
      // Still try to reload data in case some rows were imported
      try {
        await Promise.all([get().loadExpenses(), get().loadDashboard(), get().loadPaymentModeBalances()])
      } catch (_) {}
      throw err
    }
  },

  // Toasts
  addToast: (type, message) => {
    const id = Date.now().toString() + Math.random().toString(36).slice(2)
    set((state) => ({
      toasts: [...state.toasts, { id, type, message }],
    }))
    setTimeout(() => get().removeToast(id), TOAST_DURATION_MS)
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }))
  },

  // Theme
  toggleTheme: () => {
    set((state) => {
      const newTheme = state.theme === 'light' ? 'dark' : 'light'
      localStorage.setItem('theme', newTheme)
      if (newTheme === 'dark') {
        document.documentElement.classList.add('dark')
      } else {
        document.documentElement.classList.remove('dark')
      }
      return { theme: newTheme }
    })
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
}))

export default useExpenseStore
