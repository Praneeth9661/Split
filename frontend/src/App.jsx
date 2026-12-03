import { useEffect, useMemo, useState } from 'react';
import { Wallet, Plus, Trash2, Users, TrendingUp, Receipt, CircleDollarSign, Send, Lightbulb, Eye, EyeOff, ArrowUpRight } from 'lucide-react';
import CardSwap, { Card } from './CardSwap.jsx';
import MagnificationDock from './MagnificationDock.jsx';

const BACKEND = 'http://localhost:8081';
const API = `${BACKEND}/api/expenses`;
const SPLITS_API = `${BACKEND}/api/splits`;
const AI_API = BACKEND;
const money = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n || 0);

function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (url.startsWith(BACKEND) && !['GET', 'HEAD', 'OPTIONS'].includes((options.method || 'GET').toUpperCase())) {
    const csrfCookie = document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='));
    if (csrfCookie) headers['X-XSRF-TOKEN'] = decodeURIComponent(csrfCookie.slice('XSRF-TOKEN='.length));
  }
  return fetch(url, { ...options, headers, credentials: 'include' });
}

function aiFetch(url, options = {}) {
  // AI requests go through Spring Boot so the browser uses one same-origin API and CSRF/session handling.
  return apiFetch(url, options);
}

async function responseError(response, fallback) {
  try {
    const body = await response.json();
    return body.message || body.error || body.detail || fallback;
  } catch {
    return fallback;
  }
}

const EXPENSE_TEMPLATES = [
  { title: 'Groceries', category: 'Food' },
  { title: 'Dining out', category: 'Food' },
  { title: 'Monthly rent', category: 'Bills' },
  { title: 'Utilities', category: 'Bills' },
  { title: 'Fuel', category: 'Travel' },
  { title: 'Shopping', category: 'Shopping' },
];

function ExpenseRow({ item, money, removeExpense }) {
  return <div className="expense-row"><div className="category-icon">{item.category === 'Food' ? '🍜' : item.category === 'Travel' ? '🚕' : item.category === 'Shopping' ? '🛍️' : '🧾'}</div><div className="expense-info"><b>{item.title}</b><span>{item.category} · Paid by {item.paidBy}</span><small>{item.expenseDate} · Split with {item.participants}</small></div><div className="expense-amount"><b>{money(item.amount)}</b><button className="delete-btn" title="Delete expense" onClick={() => removeExpense(item.id)}><Trash2 size={15}/></button></div></div>;
}

function BalanceItem({ name, amount, money }) {
  return <div className="balance-item"><div className="avatar small">{name.slice(0,2).toUpperCase()}</div><div><b>{name}</b><span>{amount > 0.005 ? 'Should receive' : amount < -0.005 ? 'Owes' : 'Settled'}</span></div><strong className={amount > 0.005 ? 'positive' : amount < -0.005 ? 'negative' : ''}>{money(Math.abs(amount))}</strong></div>;
}

function ExpenseForm({ form, setForm, addExpense, applyTemplate, suggestCategory, suggesting }) {
  return <form onSubmit={addExpense} className="expense-form">
    <div className="template-picker">
      <span className="template-label">Quick templates</span>
      <div className="template-list">{EXPENSE_TEMPLATES.map(template => <button type="button" className="template-chip" key={template.title} onClick={() => applyTemplate(template)}>{template.title}</button>)}</div>
    </div>
    <label>Expense name<input placeholder="e.g. Dinner with friends" value={form.title} onChange={e => setForm({...form, title:e.target.value})}/></label>
    <div className="form-row"><label>Amount (₹)<input type="number" min="0.01" step="0.01" placeholder="500" value={form.amount} onChange={e => setForm({...form, amount:e.target.value})}/></label><label>Category<select value={form.category} onChange={e => setForm({...form, category:e.target.value})}><option>Food</option><option>Shopping</option><option>Travel</option><option>Entertainment</option><option>Education</option><option>Healthcare</option><option>Bills</option><option>Other</option></select><button type="button" className="ai-suggest-button" onClick={suggestCategory} disabled={suggesting || !form.title.trim() || Number(form.amount) <= 0}>{suggesting ? 'Predicting…' : 'Suggest category from history'}</button></label></div>
    <label>Paid by<input placeholder="Your name" value={form.paidBy} onChange={e => setForm({...form, paidBy:e.target.value})}/></label>
    <label>Split with <span className="label-hint">comma-separated names</span><input placeholder="e.g. You, Ravi, Kiran" value={form.participants} onChange={e => setForm({...form, participants:e.target.value})}/></label>
    <label>Date<input type="date" value={form.expenseDate} onChange={e => setForm({...form, expenseDate:e.target.value})}/></label>
    <button className="submit-btn" type="submit"><Plus size={17}/> Add expense</button>
    <p className="form-note">If you leave participants blank, the expense is assigned to the payer only.</p>
  </form>;
}

function SplitGroupForm({ form, setForm, createSplit, ownerName }) {
  return <form className="split-form" onSubmit={createSplit}>
    <label>Split name<input required maxLength="100" placeholder="e.g. Weekend trip" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })}/></label>
    <p className="form-note">{ownerName} will be the default payer. Each split keeps its own expenses and balances.</p>
    <button className="submit-btn" type="submit"><Plus size={17}/> Create split</button>
  </form>;
}

function AuthScreen({ mode, setMode, form, setForm, submit, error, busy }) {
  const [showPassword, setShowPassword] = useState(false);
  const registering = mode === 'register';

  return <main className="editorial-auth">
    <header className="editorial-nav">
      <a className="editorial-brand" href="#top" aria-label="SPLIT home">
        <span className="editorial-brand-mark"><Wallet size={17}/></span>
        <span>split<span>.</span></span>
      </a>
      <nav className="editorial-nav-links" aria-label="Main navigation">
        <a href="#features">How it works</a>
        <a href="#chitti">Meet Chitti</a>
        <a href="#privacy">Privacy</a>
      </nav>
      <div className="editorial-nav-cta">
        <span>{registering ? 'Already a member?' : 'New to SPLIT?'}</span>
        <button type="button" onClick={() => setMode(registering ? 'login' : 'register')}>
          {registering ? 'Sign in' : 'Create account'} <ArrowUpRight size={14}/>
        </button>
      </div>
    </header>

    <div className="editorial-auth-grid" id="top">
      <section className="editorial-story" aria-label="Welcome to SPLIT">
        <div className="editorial-story-kicker"><span/> LESS GUESSWORK. MORE CONTROL.</div>
        <div className="editorial-story-main">
          <p className="editorial-volume">SPLIT FINANCE&nbsp; / &nbsp;VOL. 01 · MONEY, MADE CLEAR</p>
          <h1>{registering ? <>Make money<br/>make <em>sense.</em></> : <>Welcome<br/><em>back.</em></>}</h1>
          <p className="editorial-subtitle">Track every rupee, split fairly, and turn everyday spending into smarter decisions. Your money deserves a dashboard that works as hard as you do.</p>
        </div>
        <figure className="editorial-quote" id="features">
          <div className="editorial-quote-rule"/>
          <blockquote>“Know where it goes. Decide where it grows.”</blockquote>
          <figcaption><span className="editorial-quote-avatar">S</span><span><b>The SPLIT team</b><small>Your money. Your rules.</small></span></figcaption>
        </figure>
        <div className="editorial-index" aria-hidden="true">01</div>
      </section>

      <section className="editorial-form-side" aria-label={registering ? 'Create your SPLIT account' : 'Sign in to SPLIT'}>
        <div className="editorial-form-wrap">
          <div className="editorial-form-heading">
            <div><p>{registering ? 'JOIN THE COMMUNITY' : 'MEMBER SIGN IN'}</p><h2>{registering ? 'Create account' : 'Sign in'}</h2></div>
            <span className="editorial-form-number">{registering ? '02' : '01'}</span>
          </div>
          <p className="editorial-form-intro">{registering ? 'Set up your account and take control of your money.' : 'Your numbers, splits and insights are ready when you are.'}</p>
          {error && <div className="editorial-error" role="alert">{error}</div>}
          <form className="editorial-form" onSubmit={submit}>
            {registering && <label>Your name<input autoComplete="name" placeholder="Your name" required maxLength="100" value={form.displayName} onChange={event => setForm({ ...form, displayName: event.target.value })}/></label>}
            <label>Email address<input type="email" autoComplete="email" placeholder="you@example.com" required value={form.email} onChange={event => setForm({ ...form, email: event.target.value })}/></label>
            <label>Password<div className="editorial-password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={registering ? 'new-password' : 'current-password'} placeholder={registering ? 'At least 12 characters' : 'Enter your password'} minLength={registering ? 12 : undefined} required value={form.password} onChange={event => setForm({ ...form, password: event.target.value })}/><button type="button" className="password-reveal" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>
            {registering && <p className="editorial-password-note">Use at least 12 characters. Your password is protected with salted BCrypt hashing.</p>}
            <button className="editorial-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Create your SPLIT account' : 'Sign in to SPLIT'} <ArrowUpRight size={16}/></button>
          </form>
          <p className="editorial-switch">{registering ? 'Already have an account?' : 'Don’t have an account?'} <button type="button" onClick={() => setMode(registering ? 'login' : 'register')}>{registering ? 'Sign in' : 'Start here'}</button></p>
          <p className="editorial-terms" id="privacy">By continuing, you agree to use SPLIT responsibly. Your financial information remains private to your account.</p>
          <div className="editorial-chitti" id="chitti"><img src="/chitti-avatar.png" alt="Chitti, your SPLIT AI assistant"/><span><b>Need a hand?</b><small>Chitti is here to help you save smarter.</small></span></div>
        </div>
      </section>
    </div>
    <footer className="editorial-footer"><span>© {new Date().getFullYear()} SPLIT</span><span>Spend thoughtfully. Live freely.</span></footer>
  </main>;
}

function ChittiAvatar({ size = 'normal' }) {
  return <img className={`chitti-avatar chitti-avatar-${size}`} src="/chitti-avatar.png" alt="Chitti, SPLIT AI finance assistant" />;
}

function ChatAssistant({ splitId }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hi! I’m Chitti, your SPLIT finance buddy. ✨ Ask me where your money goes, what you spend most on, or how you can save smarter.',
    },
  ]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [trainingError, setTrainingError] = useState('');

  useEffect(() => {
    let active = true;

    async function refreshModels() {
      try {
        const response = await aiFetch(`${AI_API}/api/ai/train`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ split_id: splitId }),
        });

        if (!response.ok) {
          throw new Error(
            await responseError(
              response,
              'Could not refresh this split’s models.'
            )
          );
        }

        await response.json();
      } catch (error) {
        if (!active) return;

        const detail =
          error instanceof TypeError
            ? 'The local backend AI proxy or local Python AI service is not running.'
            : error.message || 'Could not refresh this split’s models.';

        setTrainingError(
          `${detail} I can still answer questions using the saved expenses.`
        );
      }
    }

    refreshModels();

    return () => {
      active = false;
    };
  }, [splitId]);

  async function ask(text) {
    const prompt = text.trim();

    if (!prompt || busy) return;

    setMessages((current) => [
      ...current,
      { role: 'user', text: prompt },
    ]);
    setQuestion('');
    setBusy(true);

    try {
      const response = await aiFetch(`${AI_API}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          split_id: splitId,
          message: prompt,
        }),
      });

      if (!response.ok) {
        throw new Error(
          await responseError(response, 'Local AI chat is unavailable.')
        );
      }

      const result = await response.json();

      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          text: result.answer || 'I could not find an answer for that question.',
        },
      ]);
    } catch (chatError) {
      const detail =
        chatError instanceof TypeError
          ? 'The local backend AI proxy or local Python AI service is not running. Start it from the ai-service folder, then try again.'
          : chatError.message || 'The local AI service could not answer.';

      setMessages((current) => [
        ...current,
        { role: 'assistant', text: detail },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const suggestions = [
    'Where did I spend the most?',
    'How can I save more this month?',
    'Show my spending summary',
  ];

  return (
    <section className="panel assistant-panel">
      <div className="chitti-topline">
        <div className="chitti-heading">
          <ChittiAvatar size="header" />

          <div className="chitti-heading-copy">
            <span className="chitti-kicker">
              YOUR PERSONAL FINANCE ASSISTANT
            </span>

            <h3>
              Meet Chitti
              <span className="chitti-online">● Online</span>
            </h3>

            <p>
              Your friendly AI companion for smarter spending and better saving.
            </p>
          </div>
        </div>

        <span className="chitti-sparkle" aria-hidden="true">
          ✦
        </span>
      </div>

      <div className="chitti-intro">
        <div className="chitti-intro-heading">
          <b>What would you like to understand?</b>
          <span>
            Choose a question below or type your own question for Chitti.
          </span>
        </div>

        <div className="chitti-quick-prompts">
          {suggestions.map((suggestion) => (
            <button
              type="button"
              key={suggestion}
              onClick={() => setQuestion(suggestion)}
              disabled={busy}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>

      {trainingError && (
        <p className="assistant-model-error" role="status">
          {trainingError}
        </p>
      )}

      <div className="chat-messages" aria-live="polite">
        {messages.map((message, index) => (
          <div
            className={`chat-message ${message.role}`}
            key={`${message.role}-${index}`}
          >
            <span className="chat-avatar">
              {message.role === 'assistant' ? (
                <ChittiAvatar size="message" />
              ) : (
                'You'
              )}
            </span>

            <p>{message.text}</p>
          </div>
        ))}

        {busy && (
          <div
            className="chat-message assistant chat-thinking"
            role="status"
            aria-label="Chitti is preparing a response"
          >
            <span className="chat-avatar chitti-thinking-avatar">
              <ChittiAvatar size="message" />
            </span>

            <p>
              Chitti is thinking
              <span className="thinking-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </p>
          </div>
        )}
      </div>

      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          ask(question);
        }}
      >
        <input
          type="text"
          aria-label="Ask Chitti about your spending"
          placeholder="Ask Chitti about your spending..."
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          disabled={busy}
        />

        <button
          type="submit"
          aria-label="Send question"
          disabled={!question.trim() || busy}
        >
          <Send size={18} />
        </button>
      </form>

      
    </section>
  );
}

export default function App() {
  const [page, setPage] = useState('overview');
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('register');
  const [authForm, setAuthForm] = useState({ displayName: '', email: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [splits, setSplits] = useState([]);
  const [activeSplitId, setActiveSplitId] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [userExpenses, setUserExpenses] = useState([]);
  const [balances, setBalances] = useState({});
  const [monthlyIncome, setMonthlyIncome] = useState({ month: '', amount: 0, configured: false });
  const [incomeInput, setIncomeInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [suggesting, setSuggesting] = useState(false);
  const [splitForm, setSplitForm] = useState({ name: '' });
  const [form, setForm] = useState({ title: '', amount: '', category: 'Food', paidBy: '', participants: '', expenseDate: new Date().toISOString().slice(0, 10) });

  async function refresh(splitId = activeSplitId) {
    if (splitId == null) {
      setExpenses([]);
      setBalances({});
      setLoading(false);
      return;
    }
    try {
      setError('');
      const query = `?splitId=${encodeURIComponent(splitId)}`;
      const [expenseRes, balanceRes] = await Promise.all([apiFetch(`${API}${query}`), apiFetch(`${API}/balances${query}`)]);
      if (!expenseRes.ok || !balanceRes.ok) throw new Error('Backend response error');
      setExpenses(await expenseRes.json());
      setBalances(await balanceRes.json());
    } catch { setError('Cannot connect to backend. Start the Spring Boot server on port 8081.'); }
    finally { setLoading(false); }
  }

  async function loadSplits() {
    try {
      setError('');
      const month = new Date().toISOString().slice(0, 7);
      const [response, expensesResponse, incomeResponse] = await Promise.all([
        apiFetch(SPLITS_API),
        apiFetch(API),
        apiFetch(`${BACKEND}/api/income?month=${month}`),
      ]);
      if (!response.ok || !expensesResponse.ok || !incomeResponse.ok) throw new Error('Could not load account data');
      const loadedSplits = await response.json();
      setUserExpenses(await expensesResponse.json());
      const loadedIncome = await incomeResponse.json();
      setMonthlyIncome(loadedIncome);
      setIncomeInput(loadedIncome.configured ? String(loadedIncome.amount) : '');
      setSplits(loadedSplits);
      const savedId = window.localStorage.getItem('activeSplitId');
      const selected = loadedSplits.find(split => String(split.id) === savedId) || loadedSplits[0];
      if (!selected) {
        setActiveSplitId(null);
        setPage('newSplit');
        setExpenses([]);
        setBalances({});
        setLoading(false);
        return;
      }
      setActiveSplitId(selected.id);
      setForm(current => ({ ...current, paidBy: selected.ownerName }));
      window.localStorage.setItem('activeSplitId', String(selected.id));
      await refresh(selected.id);
    } catch {
      setError('Cannot connect to backend. Start the Spring Boot server on port 8081.');
      setLoading(false);
    }
  }

  async function initializeSession() {
    try {
      const csrfResponse = await apiFetch(`${BACKEND}/api/auth/csrf`);
      if (!csrfResponse.ok) throw new Error('Could not initialize secure session');
      const response = await apiFetch(`${BACKEND}/api/auth/me`);
      if (response.status === 401) {
        setAuthLoading(false);
        return;
      }
      if (!response.ok) throw new Error('Could not check account session');
      setUser(await response.json());
      await loadSplits();
    } catch {
      setAuthError('Cannot connect to the backend. Start Spring Boot on port 8081.');
    } finally {
      setAuthLoading(false);
    }
  }
  useEffect(() => { initializeSession(); }, []);

  const activeSplit = splits.find(split => split.id === activeSplitId);

  const total = useMemo(() => expenses.reduce((sum, e) => sum + e.amount, 0), [expenses]);
  const people = Object.keys(balances);
  const monthKey = monthlyIncome.month || new Date().toISOString().slice(0, 7);
  const personalMonthlySpend = useMemo(() => userExpenses
    .filter(expense => expense.expenseDate && expense.expenseDate.slice(0, 7) === monthKey)
    .reduce((sum, expense) => {
      const participants = (expense.participants || '').split(',').map(name => name.trim()).filter(Boolean);
      return participants.includes(user?.displayName) && participants.length > 0
        ? sum + Number(expense.amount || 0) / participants.length
        : sum;
    }, 0), [userExpenses, monthKey, user]);
  const incomeRemaining = monthlyIncome.configured ? monthlyIncome.amount - personalMonthlySpend : null;
  const categoryTotals = useMemo(() => {
    const totals = new Map();
    expenses.forEach(expense => {
      const category = expense.category || 'Other';
      const current = totals.get(category) || { category, amount: 0, count: 0 };
      current.amount += Number(expense.amount || 0);
      current.count += 1;
      totals.set(category, current);
    });
    return [...totals.values()].sort((a, b) => b.amount - a.amount);
  }, [expenses]);
  const largestExpense = useMemo(
    () => expenses.reduce((largest, expense) => !largest || expense.amount > largest.amount ? expense : largest, null),
    [expenses],
  );
  const mobileDockItems = [
    { id: 'overview', icon: <TrendingUp size={21}/>, label: 'Overview', onClick: () => setPage('overview'), active: page === 'overview' },
    { id: 'expenses', icon: <Receipt size={21}/>, label: 'Expenses', onClick: () => setPage('expenses'), active: page === 'expenses' },
    { id: 'insights', icon: <Lightbulb size={21}/>, label: 'Insights', onClick: () => setPage('insights'), active: page === 'insights' },
    { id: 'friends', icon: <Users size={21}/>, label: 'People', onClick: () => setPage('friends'), active: page === 'friends' },
    { id: 'new-split', icon: <Plus size={21}/>, label: 'New split', onClick: () => setPage('newSplit'), active: page === 'newSplit' },
  ];

  function applyTemplate(template) {
    setForm(current => ({ ...current, title: template.title, category: template.category }));
  }

  async function suggestCategory() {
    if (!activeSplit || !form.title.trim() || Number(form.amount) <= 0) {
      setError('Enter an expense title and positive amount before requesting a category.');
      return;
    }
    setSuggesting(true);
    setError('');
    try {
      const response = await aiFetch(`${AI_API}/api/ai/categorize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ split_id: activeSplit.id, title: form.title.trim(), amount: Number(form.amount) }),
      });
      if (!response.ok) throw new Error(await responseError(response, 'Could not predict a category.'));
      const result = await response.json();
      setForm(current => ({ ...current, category: result.category }));
    } catch (suggestError) {
      setError(suggestError.message || 'Could not predict a category.');
    } finally {
      setSuggesting(false);
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      if (authMode === 'register') {
        const registration = await apiFetch(`${BACKEND}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName: authForm.displayName, email: authForm.email, password: authForm.password }),
        });
        if (!registration.ok) throw new Error(await responseError(registration, 'Could not create account.'));
      }
      const login = await apiFetch(`${BACKEND}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authForm.email, password: authForm.password }),
      });
      if (!login.ok) throw new Error(await responseError(login, 'Could not sign in.'));
      setUser(await login.json());
      setAuthForm(current => ({ ...current, password: '' }));
      await loadSplits();
    } catch (submitError) {
      setAuthError(submitError.message || 'Could not sign in. Try again.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    try {
      const response = await apiFetch(`${BACKEND}/api/auth/logout`, { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out.');
      setUser(null);
      setSplits([]);
      setActiveSplitId(null);
      setExpenses([]);
      setUserExpenses([]);
      setBalances({});
    } catch (signOutError) {
      setError(signOutError.message || 'Could not sign out.');
    }
  }

  async function saveIncome(event) {
    event.preventDefault();
    const amount = Number(incomeInput);
    if (!Number.isFinite(amount) || amount < 0) {
      setError('Enter a valid non-negative monthly income.');
      return;
    }
    try {
      setError('');
      const response = await apiFetch(`${BACKEND}/api/income`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: monthKey, amount }),
      });
      if (!response.ok) throw new Error(await responseError(response, 'Could not save monthly income.'));
      setMonthlyIncome(await response.json());
    } catch (saveError) {
      setError(saveError.message || 'Could not save monthly income.');
    }
  }

  async function createSplit(event) {
    event.preventDefault();
    if (!splitForm.name.trim()) {
      setError('Enter a split name.');
      return;
    }
    try {
      setError('');
      const response = await apiFetch(SPLITS_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: splitForm.name.trim() }),
      });
      if (!response.ok) throw new Error('Could not create split');
      const created = await response.json();
      setSplits(current => [...current, created]);
      setActiveSplitId(created.id);
      window.localStorage.setItem('activeSplitId', String(created.id));
      setForm(current => ({ ...current, title: '', amount: '', paidBy: created.ownerName, participants: '' }));
      setSplitForm({ name: '' });
      setPage('overview');
      setExpenses([]);
      setBalances({});
      setLoading(true);
      await refresh(created.id);
    } catch {
      setError('Could not create split. Check that the backend is running.');
    }
  }

  function selectSplit(split) {
    setActiveSplitId(split.id);
    window.localStorage.setItem('activeSplitId', String(split.id));
    setForm(current => ({ ...current, title: '', amount: '', paidBy: split.ownerName, participants: '' }));
    setPage('overview');
    setExpenses([]);
    setBalances({});
    setLoading(true);
    refresh(split.id);
  }

  async function addExpense(e) {
    e.preventDefault();
    const participants = form.participants.split(',').map(x => x.trim()).filter(Boolean);
    if (!activeSplit || !form.title.trim() || Number(form.amount) <= 0 || !form.paidBy.trim()) { setError('Enter a title, positive amount and payer.'); return; }
    try {
      const res = await apiFetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, amount: Number(form.amount), participants, expenseDate: form.expenseDate, splitId: activeSplit.id }) });
      if (!res.ok) throw new Error('Could not save expense');
      setForm(f => ({ ...f, title: '', amount: '', participants: '' }));
      await refresh();
    } catch { setError('Could not save expense. Check that the backend is running.'); }
  }

  async function removeExpense(id) {
    try {
      const res = await apiFetch(`${API}/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete expense');
      await refresh();
    } catch {
      setError('Could not delete expense.');
    }
  }

  if (authLoading) return <main className="auth-shell"><p>Loading your account…</p></main>;
  if (!user) return <AuthScreen
    mode={authMode}
    setMode={mode => { setAuthMode(mode); setAuthError(''); }}
    form={authForm}
    setForm={setAuthForm}
    submit={submitAuth}
    error={authError}
    busy={authBusy}
  />;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-icon"><Wallet size={22}/></span><span>split<span className="brand-dot">.</span></span></div>
      <div className="nav-label">MENU</div>
      <button type="button" className={`nav-item ${page === 'overview' ? 'active' : ''}`} onClick={() => setPage('overview')}><TrendingUp size={18}/> Overview</button>
      <button type="button" className={`nav-item ${page === 'expenses' ? 'active' : ''}`} onClick={() => setPage('expenses')}><Receipt size={18}/> Expenses</button>
      <button type="button" className={`nav-item ${page === 'insights' ? 'active' : ''}`} onClick={() => setPage('insights')}><Lightbulb size={18}/> AI spending insights</button>
      <button type="button" className={`nav-item ${page === 'friends' ? 'active' : ''}`} onClick={() => setPage('friends')}><Users size={18}/> People & splits</button>
      <div className="split-nav">
        <div className="nav-label">MY SPLITS</div>
        {splits.map(split => <button type="button" key={split.id} className={`split-nav-item ${page !== 'newSplit' && split.id === activeSplitId ? 'active' : ''}`} onClick={() => selectSplit(split)}>{split.name}</button>)}
        <button type="button" className={`split-nav-item new-split-link ${page === 'newSplit' ? 'active' : ''}`} onClick={() => setPage('newSplit')}><Plus size={14}/> New split</button>
      </div>
      <div className="sidebar-bottom"><div className="avatar">{user.displayName.slice(0, 2).toUpperCase()}</div><div><b>{user.displayName}</b><small>{user.email}</small><button type="button" className="sign-out-link" onClick={signOut}>Sign out</button></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><p className="eyebrow">{activeSplit ? activeSplit.name.toUpperCase() : 'YOUR MONEY HQ'}</p><h1>{page === 'newSplit' ? 'Create a split' : page === 'overview' ? 'Money overview' : page === 'expenses' ? 'All expenses' : page === 'insights' ? 'AI spending insights' : 'People & splits'}</h1></div><div className="topbar-actions"><div className="date-pill">{new Date().toLocaleDateString('en-IN', { month: 'long', day: 'numeric', year: 'numeric' })}</div><button type="button" className="sign-out-button" onClick={signOut}>Sign out</button></div></header>
      {error && <div className="error-banner">{error}</div>}
      {page === 'newSplit' ? <section className="panel new-split-panel">
        <div className="panel-heading"><div><h3>Start a new split</h3><p>Create a separate group for a trip, household, or event.</p></div></div>
        <SplitGroupForm form={splitForm} setForm={setSplitForm} createSplit={createSplit} ownerName={user.displayName}/>
      </section> : <>
      {page === 'overview' && <>
        <section className="stats">
          <div className="stat-card"><div className="stat-top"><span>Monthly income</span><span className="stat-icon purple"><CircleDollarSign size={19}/></span></div><h2>{monthlyIncome.configured ? money(monthlyIncome.amount) : 'Not set'}</h2><p>For {monthKey}</p></div>
          <div className="stat-card"><div className="stat-top"><span>My share of expenses</span><span className="stat-icon blue"><Receipt size={19}/></span></div><h2>{money(personalMonthlySpend)}</h2><p>Equal shares this month, across your splits</p></div>
          <div className="stat-card"><div className="stat-top"><span>Income remaining</span><span className="stat-icon green"><TrendingUp size={19}/></span></div><h2 className={incomeRemaining !== null && incomeRemaining < 0 ? 'negative' : ''}>{incomeRemaining === null ? 'Set income' : money(incomeRemaining)}</h2><p>Income minus recorded equal shares</p></div>
        </section>
        <section className="panel card-swap-panel">
          <div className="panel-heading">
            <div><h3>Your money, at a glance</h3><p>Quick highlights from your recorded transactions</p></div>
            <span className="count-badge">Live overview</span>
          </div>
          <CardSwap width="100%" height={210} cardDistance={18} verticalDistance={12} delay={4500} pauseOnHover>
            <Card customClass="finance-swap-card finance-swap-card-primary">
              <span className="finance-swap-kicker">TOP SPENDING CATEGORY</span>
              <div className="finance-swap-value">{categoryTotals[0]?.category || 'No data yet'}</div>
              <p>{categoryTotals.length ? `${money(categoryTotals[0].amount)} across ${categoryTotals[0].count} recorded expense${categoryTotals[0].count === 1 ? '' : 's'}` : 'Add expenses to discover where most of your money goes.'}</p>
              <span className="finance-swap-foot">Based on this split</span>
            </Card>
            <Card customClass="finance-swap-card finance-swap-card-blue">
              <span className="finance-swap-kicker">LARGEST RECORDED EXPENSE</span>
              <div className="finance-swap-value">{largestExpense ? money(largestExpense.amount) : '₹0.00'}</div>
              <p>{largestExpense ? `${largestExpense.title} · ${largestExpense.category || 'Other'}` : 'Your largest transaction will appear here.'}</p>
              <span className="finance-swap-foot">{largestExpense ? `Recorded on ${largestExpense.expenseDate || 'date unavailable'}` : 'Waiting for your first expense'}</span>
            </Card>
            <Card customClass="finance-swap-card finance-swap-card-green">
              <span className="finance-swap-kicker">MONTHLY INCOME REMAINING</span>
              <div className="finance-swap-value">{incomeRemaining === null ? 'Not set' : money(incomeRemaining)}</div>
              <p>{incomeRemaining === null ? 'Add your monthly income to see an estimate.' : `After your recorded personal share of ${money(personalMonthlySpend)}.`}</p>
              <span className="finance-swap-foot">Estimate for {monthKey}</span>
            </Card>
          </CardSwap>
        </section>
        <section className="panel income-panel">
          <div className="panel-heading"><div><h3>Monthly income</h3><p>Private to your account · {monthKey}</p></div></div>
          <form className="income-form" onSubmit={saveIncome}>
            <label>Income for this month (₹)<input type="number" min="0" step="0.01" value={incomeInput} onChange={event => setIncomeInput(event.target.value)} placeholder="Enter monthly income"/></label>
            <button type="submit" className="submit-btn">Save income</button>
          </form>
          <p className="form-note">Remaining amount is an estimate based on your equal share of recorded expenses. Settlements and other income/outgoings are not tracked.</p>
        </section>
        <section className="content-grid">
          <div className="panel expense-panel"><div className="panel-heading"><div><h3>Recent expenses</h3><p>Your latest transactions</p></div><span className="count-badge">{expenses.length} items</span></div>
            {loading ? <div className="empty">Loading expenses…</div> : expenses.length === 0 ? <div className="empty"><div className="empty-icon"><Receipt size={26}/></div><b>No expenses yet</b><span>Add your first expense using the form.</span></div> : <div className="expense-list">{[...expenses].sort((a,b) => b.id-a.id).slice(0,5).map(item => <ExpenseRow key={item.id} item={item} money={money} removeExpense={removeExpense}/>)}</div>}
          </div>
          <div className="panel add-panel"><div className="panel-heading"><div><h3>Add expense</h3><p>Record and split a payment</p></div><span className="add-icon"><Plus size={18}/></span></div>
            <ExpenseForm form={form} setForm={setForm} addExpense={addExpense} applyTemplate={applyTemplate} suggestCategory={suggestCategory} suggesting={suggesting}/>
          </div>
        </section>
        <section className="panel balances-panel"><div className="panel-heading"><div><h3>Balances</h3><p>Net amount for each person</p></div><button className="text-link" onClick={() => setPage('friends')}>View all</button></div>
          {people.length === 0 ? <div className="balance-empty">Add a shared expense to see balances.</div> : <div className="balance-grid">{Object.entries(balances).map(([name, amount]) => <BalanceItem key={name} name={name} amount={amount} money={money}/>)}</div>}
        </section>
      </>}
      {page === 'expenses' && <section className="panel">
        <div className="panel-heading"><div><h3>Expense history</h3><p>All recorded transactions</p></div><span className="count-badge">{expenses.length} items</span></div>
        {loading ? <div className="empty">Loading expenses…</div> : expenses.length === 0 ? <div className="empty"><b>No expenses yet</b><span>Add an expense from Overview.</span></div> : <div className="expense-list">{[...expenses].sort((a,b) => b.id-a.id).map(item => <ExpenseRow key={item.id} item={item} money={money} removeExpense={removeExpense}/>)}</div>}
      </section>}
      {page === 'insights' && <>
        <section className="insights-grid">
          <div className="panel insight-panel">
            <div className="panel-heading"><div><h3>Where your money goes</h3><p>Category totals in this split</p></div><span className="count-badge">{expenses.length} expenses</span></div>
            {loading ? <div className="empty">Loading spending data…</div> : categoryTotals.length === 0 ? <div className="balance-empty">Add expenses to see your spending breakdown.</div> : <div className="category-breakdown">{categoryTotals.map(item => <div className="category-spend" key={item.category}>
              <div className="category-spend-heading"><b>{item.category}</b><span>{money(item.amount)} · {item.count} expense{item.count === 1 ? '' : 's'}</span></div>
              <div className="spend-track"><span style={{ width: `${total ? Math.max(4, item.amount / total * 100) : 0}%` }}/></div>
            </div>)}</div>}
            <p className="insight-note">Without a budget target, this shows your largest spending categories—not whether you exceeded a budget.</p>
          </div>
          <div className="panel tip-panel">
            <div className="panel-heading"><div><h3><Lightbulb size={17}/> A practical next step</h3><p>Based on your recorded spending</p></div></div>
            {categoryTotals.length === 0 ? <p className="tip-copy">Start by recording everyday expenses. Once there is data, this page will highlight the category to review.</p> : <p className="tip-copy">Review your {categoryTotals[0].category.toLowerCase()} expenses ({money(categoryTotals[0].amount)}). Look for optional or recurring costs and decide whether a realistic limit for your next tracking period would help.</p>}
            <button type="button" className="text-link" onClick={() => setPage('overview')}>Add an expense <Plus size={14}/></button>
          </div>
        </section>
        <ChatAssistant key={activeSplitId} splitId={activeSplitId}/>
      </>}
      {page === 'friends' && <section className="panel balances-panel">
        <div className="panel-heading"><div><h3>People's balances</h3><p>Positive means they should receive; negative means they owe</p></div><span className="count-badge">{people.length} people</span></div>
        {people.length === 0 ? <div className="balance-empty">No participants yet. Add a shared expense from Overview.</div> : <div className="balance-grid">{Object.entries(balances).map(([name, amount]) => <BalanceItem key={name} name={name} amount={amount} money={money}/>)}</div>}
      </section>}
      </>}
      <footer>SPLIT FINANCE <span>Track clearly. Split fairly. Spend smarter.</span></footer>
    </main>
    <MagnificationDock
      className="mobile-nav-dock"
      items={mobileDockItems}
      panelHeight={60}
      dockHeight={76}
      baseItemSize={42}
      magnification={56}
      distance={128}
    />
  </div>;
}
