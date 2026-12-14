import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, CalendarDays,
  Check, ChevronDown, ChevronRight, Dumbbell, Flame,
  Home, ListChecks, LogOut, Menu, Moon, Pencil, Plus, Search, Settings2, Target, Trash2,
  TrendingUp, UserRound, Weight, X,
} from 'lucide-react'
import { formatDate, seedWorkouts, todayISO, workoutSetCount, workoutVolume } from './data'
import type { Exercise, Workout } from './data'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { AuthProvider } from './lib/AuthProvider'
import { useAuth } from './lib/auth-context'
import type { Profile, ProfilePatch } from './lib/auth-context'
import { errorMessage, fetchExerciseNames } from './lib/workoutsApi'
import { useWorkoutStore } from './useWorkoutStore'
import { initials } from './lib/username'
import { AuthScreen } from './AuthScreen'
import { WorkoutCalendar, PersonalRecords } from './TrainingPanels'
import { ExerciseProgress } from './ExerciseProgress'
import { downloadWorkoutCSV } from './workoutExport'

type Page = 'dashboard' | 'workouts' | 'history' | 'progress' | 'profile'
type NavItem = { id: Page; label: string; icon: typeof Home }
const navItems: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'workouts', label: 'My Workouts', icon: Dumbbell },
  { id: 'history', label: 'History', icon: CalendarDays },
  { id: 'progress', label: 'Progress', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: UserRound },
]
// The signed-in user, when Supabase is configured. Without it the app runs as the local demo.
type Account = {
  client: SupabaseClient
  name: string; username: string | null; email: string; bio: string | null; experienceLevel: string | null
  profile: Profile | null
  onSignOut: () => void
  onSaveProfile: (patch: ProfilePatch) => Promise<void>
}
// Exercise choices in demo mode; signed-in users get the library from Supabase.
const EXERCISES = ['Bench Press', 'Incline Dumbbell Press', 'Squat', 'Deadlift', 'Lat Pulldown', 'Seated Row', 'Lateral Raises', 'Bicep Curl', 'Tricep Pushdown', 'Leg Press', 'Overhead Press', 'Cable Fly']
const uid = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto 
  ? crypto.randomUUID()
  : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`

function IconButton({ children, onClick, title }: { children: ReactNode; onClick: () => void; title: string }) {
  return <button className="icon-btn" type="button" title={title} aria-label={title} onClick={onClick}>{children}</button>
}
type WorkoutFormProps = {
  initial?: Workout
  exerciseNames: string[]
  onSave: (workout: Workout) => Promise<void>
  onCancel: () => void
}
// Logs a new workout, or edits `initial` when it is given.
function WorkoutForm({ initial, exerciseNames, onSave, onCancel }: WorkoutFormProps) {
  const [name, setName] = useState(initial?.name ?? 'New Workout')
  const [date, setDate] = useState(initial?.date ?? todayISO())
  const [duration, setDuration] = useState(initial ? String(initial.duration) : '45')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [exercises, setExercises] = useState<Exercise[]>(() => initial
    ? initial.exercises.map(ex => ({ ...ex, sets: ex.sets.map(set => ({ ...set })) }))
    : [{ id: uid(), name: 'Bench Press', sets: [{ id: uid(), reps: 8, weight: 135 }] }])
  // Keep a logged exercise selectable even if it is not in the current list
  const optionsFor = (current: string) => exerciseNames.includes(current) ? exerciseNames : [current, ...exerciseNames]
  const patchSet = (exerciseId: string, setId: string, field: 'reps' | 'weight', value: string) =>
    setExercises(previous => previous.map(ex => ex.id === exerciseId ? {
      ...ex, sets: ex.sets.map(set => set.id === setId ? { ...set, [field]: value.trim() === '' ? NaN : Number(value) } : set),
    } : ex))
  const addSet = (exerciseId: string) => setExercises(previous => previous.map(ex => ex.id === exerciseId ? {
    ...ex, sets: [...ex.sets, { id: uid(), reps: 8, weight: 0 }],
  } : ex))
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onCancel() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading"><div><span className="eyebrow">WORKOUT BUILDER</span><h2 id="modal-title">{initial ? 'Edit workout' : 'Log a workout'}</h2></div><IconButton title="Close" onClick={onCancel}><X size={19}/></IconButton></div>
        <form noValidate onSubmit={async event => {
          event.preventDefault()
          if (saving) return
          if (!name.trim() || !date) {
            setFormError('Enter a workout name and date.')
            return
          }
          const minutes = Number(duration)
          if (!duration.trim() || !Number.isInteger(minutes) || minutes < 0 || minutes > 1000) {
            setFormError("Enter a whole number of minutes from 0 to 1000.")
            return
          }
          if (exercises.length === 0 || exercises.some(ex => !ex.name.trim() || ex.sets.length === 0)) {
            setFormError('Add at least one exercise with a set.')
            return
          }
          if (exercises.some(ex => ex.sets.some(set => !Number.isInteger(set.reps) || set.reps <= 0 || set.reps > 10000 || !Number.isFinite(set.weight) || set.weight < 0 || set.weight > 100000))) {
            setFormError('Each set needs positive whole-number reps and a weight of 0 lb or more.')
            return
          }
          setFormError('')
          setSaving(true)
          try {
            await onSave({ id: initial?.id ?? uid(), name: name.trim(), date, duration: minutes, notes, exercises })
          } catch (caught) {
            setFormError(`Could not save the workout: ${errorMessage(caught)}`)
            setSaving(false)
          }
        }}>
          <div className="form-grid">
            <label className="field">Workout name<input required value={name} maxLength={80} onChange={e => setName(e.target.value)}/></label>
            <label className="field">Date<input required type="date" value={date} onChange={e => setDate(e.target.value)}/></label>
            <label className="field">Duration (minutes)<input required type="number" min="0" max="1000" value={duration} onChange={e => setDuration(e.target.value)}/></label>
          </div>
          <div className="form-section-head"><h3>Exercises</h3><button className="text-action" type="button" onClick={() => setExercises(prev => [...prev, { id: uid(), name: 'Lat Pulldown', sets: [{ id: uid(), reps: 10, weight: 0 }] }])}><Plus size={16}/> Add exercise</button></div>
          {exercises.map((exercise, index) => (
            <div className="exercise-editor" key={exercise.id}>
              <div className="editor-top"><span className="exercise-index">{String(index + 1).padStart(2, '0')}</span>
                <select aria-label={`Exercise ${index + 1}`} value={exercise.name} onChange={e => setExercises(prev => prev.map(ex => ex.id === exercise.id ? { ...ex, name: e.target.value } : ex))}>
                  {optionsFor(exercise.name).map(option => <option key={option}>{option}</option>)}
                </select>
                <IconButton title="Remove exercise" onClick={() => setExercises(prev => prev.filter(ex => ex.id !== exercise.id))}><Trash2 size={16}/></IconButton>
              </div>
              <div className="set-head"><span>SET</span><span>REPS</span><span>WEIGHT (LB)</span><span></span></div>
              {exercise.sets.map((set, setIndex) => <div className="set-row" key={set.id}>
                <span className="set-number">{setIndex + 1}</span>
                <input aria-label="Reps" type="number" min="1" step="1" max="10000" value={Number.isNaN(set.reps) ? '' : set.reps} onChange={e => patchSet(exercise.id, set.id, 'reps', e.target.value)}/>
                <input aria-label="Weight" type="number" min="0" step="any" max="100000" value={Number.isNaN(set.weight) ? '' : set.weight} onChange={e => patchSet(exercise.id, set.id, 'weight', e.target.value)}/>
                <IconButton title="Remove set" onClick={() => setExercises(prev => prev.map(ex => ex.id === exercise.id ? { ...ex, sets: ex.sets.filter(item => item.id !== set.id) } : ex))}><X size={16}/></IconButton>
              </div>)}
              <button className="add-set" type="button" onClick={() => addSet(exercise.id)}><Plus size={15}/> Add set</button>
            </div>
          ))}
          <label className="field">Notes (optional)<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="How did the session feel?"/></label>
          {formError && <p role="alert" className="form-error">{formError}</p>}
          <div className="modal-footer"><button className="btn btn-ghost" type="button" onClick={onCancel}>Cancel</button><button className="btn btn-primary" type="submit" disabled={exercises.length === 0 || saving}><Check size={17}/> {saving ? 'Saving…' : 'Save workout'}</button></div>
        </form>
      </div>
    </div>
  )
}
function VolumeChart({ workouts }: { workouts: Workout[] }) {
  const sorted = [...workouts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7).reverse()
  const values = sorted.map(workoutVolume)
  const max = Math.max(...values, 1)
  return <div className="chart"><div className="chart-grid"><span>{Math.round(max).toLocaleString()}</span><span>{Math.round(max/2).toLocaleString()}</span><span>0</span></div><div className="bars">
    {sorted.length === 0 ? <div className="empty-chart">Log a workout to see your volume trend.</div> : sorted.map((workout, i) =>
      <div className="bar-column" key={workout.id} role="img" aria-label={`${workout.name}, ${formatDate(workout.date)}, ${values[i].toLocaleString()} lb`} title={`${workout.name}: ${workoutVolume(workout).toLocaleString()} lb`}>
        <div className={i === sorted.length - 1 ? 'bar active' : 'bar'} style={{height: `${(values[i] / max) * 100}%`}}/>
        <span>{new Date(workout.date + 'T12:00:00').toLocaleDateString('en-US', {month:'short',day:'numeric'})}</span>
      </div>)}
  </div></div>
}
function WorkoutRow({ workout, onEdit, onDelete, showDelete = false }: { workout: Workout; onEdit?: (workout: Workout) => void; onDelete?: (id: string) => void; showDelete?: boolean }) {
  return <div className="workout-row">
    <div className="workout-symbol"><Dumbbell size={20}/></div>
    <div className="workout-main"><strong>{workout.name}</strong><span>{formatDate(workout.date)} · {workout.exercises.length} exercises</span></div>
    <div className="workout-volume"><strong>{workoutVolume(workout).toLocaleString()} lb</strong><span>{workout.duration} min · {workoutSetCount(workout)} sets</span></div>
    {onEdit && <IconButton title={`Edit ${workout.name}`} onClick={() => onEdit(workout)}><Pencil size={16}/></IconButton>}
    {showDelete && <IconButton title={`Delete ${workout.name}`} onClick={() => onDelete?.(workout.id)}><Trash2 size={17}/></IconButton>}
  </div>
}
const LEVELS = ['beginner', 'intermediate', 'advanced'] as const
// Edits the profile fields stored in Supabase (display name, bio, experience level)
function ProfileEditor({ account, onSaved }: { account: Account; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [bio, setBio] = useState('')
  const [level, setLevel] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const start = () => {
    setDisplayName(account.profile?.display_name ?? '')
    setBio(account.profile?.bio ?? '')
    setLevel(account.profile?.experience_level ?? '')
    setError('')
    setOpen(true)
  }
  if (!open) return <section className="panel settings-panel"><div className="setting-line"><div><strong>Profile details</strong><span>Display name, bio and experience level</span></div><button className="btn btn-outline" onClick={start}><Pencil size={15}/> Edit profile</button></div></section>
  return <section className="panel settings-panel"><div className="panel-heading"><div><h3>Edit profile</h3><p>Shown on your profile and in the sidebar</p></div></div>
    <form noValidate onSubmit={async event => {
      event.preventDefault()
      if (saving) return
      setError('')
      setSaving(true)
      try {
        await account.onSaveProfile({
          display_name: displayName,
          bio,
          experience_level: (LEVELS as readonly string[]).includes(level) ? level as Profile['experience_level'] : null,
        })
        setOpen(false)
        onSaved()
      } catch (caught) {
        setError(`Could not save your profile: ${errorMessage(caught)}`)
      } finally {
        setSaving(false)
      }
    }}>
      <label className="field">Display name<input value={displayName} maxLength={60} onChange={e => setDisplayName(e.target.value)}/></label>
      <label className="field">Bio<textarea rows={3} value={bio} maxLength={280} onChange={e => setBio(e.target.value)} placeholder="Training split, goals, favorite lift…"/></label>
      <label className="field">Experience level<select value={level} onChange={e => setLevel(e.target.value)}><option value="">Not set</option>{LEVELS.map(option => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>)}</select></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="modal-footer"><button className="btn btn-ghost" type="button" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-primary" type="submit" disabled={saving}><Check size={17}/> {saving ? 'Saving…' : 'Save profile'}</button></div>
    </form>
  </section>
}
function Tracker({ account }: { account?: Account }) {
  const [page, setPage] = useState<Page>('dashboard')
  const client = account?.client ?? null
  const store = useWorkoutStore(client)
  const workouts = store.workouts
  const [exerciseNames, setExerciseNames] = useState<string[]>(EXERCISES)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Workout | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [dark, setDark] = useState(true)
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!client) return
    let active = true
    // Keeps the built-in list if the library can't be loaded
    fetchExerciseNames(client)
      .then(names => { if (active && names.length) setExerciseNames(names) })
      .catch(() => undefined)
    return () => { active = false }
  }, [client])
  useEffect(() => { document.documentElement.classList.toggle('light', !dark) }, [dark])
  const sorted = useMemo(() => [...workouts].sort((a,b) => b.date.localeCompare(a.date)), [workouts])
  const totalVolume = workouts.reduce((sum, workout) => sum + workoutVolume(workout), 0)
  const allExercises = workouts.flatMap(w => w.exercises)
  const totalSets = allExercises.reduce((sum, ex) => sum + ex.sets.length, 0)
  const bestWeight = Math.max(0, ...allExercises.flatMap(ex => ex.sets.map(set => set.weight)))
  const filtered = sorted.filter(w => w.name.toLowerCase().includes(query.toLowerCase()) || w.exercises.some(ex => ex.name.toLowerCase().includes(query.toLowerCase())))
  const closeForm = () => { setShowForm(false); setEditing(null) }
  const startEdit = (workout: Workout) => { setEditing(workout); setShowForm(true) }
  // Errors are shown inside the form, which stays open so nothing typed is lost
  const record = async (workout: Workout) => {
    if (editing) {
      await store.update(workout)
      setToast('Workout updated')
    } else {
      await store.add(workout)
      setPage('history')
      setToast(account ? 'Workout saved' : 'Workout saved to this browser')
    }
    closeForm()
  }
  const remove = async (id: string) => {
    if (!window.confirm('Delete this workout?')) return
    try {
      await store.remove(id)
      setToast('Workout deleted')
    } catch (caught) {
      setToast(`Could not delete the workout: ${errorMessage(caught)}`)
    }
  }
  const go = (next: Page) => { setPage(next); setMobileOpen(false); setQuery('') }
  const titles: Record<Page, { title: string; eyebrow: string; description: string }> = {
    dashboard: { title: 'Your fitness at a glance', eyebrow: 'OVERVIEW', description: 'Every rep counts. Keep the momentum going.' },
    workouts: { title: 'My workouts', eyebrow: 'TRAINING', description: 'Build a session and track every set.' },
    history: { title: 'Workout history', eyebrow: 'ACTIVITY LOG', description: 'A record of the work you have put in.' },
    progress: { title: 'Track your progress', eyebrow: 'ANALYTICS', description: 'Your effort, translated into numbers.' },
    profile: { title: 'Your profile', eyebrow: 'ACCOUNT', description: 'Preferences and project information.' },
  }
  return <div className="app-shell">
    <aside className={mobileOpen ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><div className="brand-mark"><Dumbbell size={21} strokeWidth={2.8}/></div><div><strong>REP<span>LOG</span></strong><small>GYM WORKOUT TRACKER</small></div><button className="mobile-close" aria-label="Close menu" onClick={() => setMobileOpen(false)}><X size={20}/></button></div>
      <div className="sidebar-caption">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">{navItems.map(item => <button key={item.id} className={page === item.id ? 'nav-link selected' : 'nav-link'} onClick={() => go(item.id)}><item.icon size={19}/><span>{item.label}</span>{page === item.id && <span className="nav-active-dot"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-tip"><div className="tip-icon"><Flame size={18}/></div><strong>Stay consistent</strong><p>Small progress every session adds up to big results.</p><button onClick={() => setShowForm(true)}>Log a session <ArrowRight size={15}/></button></div>{account
        ? <div className="sidebar-account"><div className="avatar">{initials(account.name)}</div><div className="account-text"><strong>{account.name}</strong><span>{account.username ? `@${account.username}` : account.email}</span></div><IconButton title="Log out" onClick={account.onSignOut}><LogOut size={16}/></IconButton></div>
        : <div className="sidebar-account"><div className="avatar">GT</div><div><strong>Demo Athlete</strong><span>Local demo account</span></div><ChevronDown size={16}/></div>}</div>
    </aside>
    {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)}/>}
    <div className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={21}/></button><span className="breadcrumb">Workspace</span><ChevronRight size={15}/><strong>{navItems.find(item => item.id === page)?.label}</strong></div><div className="top-actions">{!account && <span className="demo-pill"><span/> DEMO MODE</span>}<IconButton title="Toggle light/dark mode" onClick={() => setDark(p => !p)}><Moon size={19}/></IconButton><div className="avatar small">{account ? initials(account.name) : 'GT'}</div></div></header>
      <main className="content">
        <div className="page-header"><div><span className="eyebrow">{titles[page].eyebrow}</span><h1>{titles[page].title}</h1><p>{titles[page].description}</p></div>{page !== 'profile' && <button className="btn btn-primary" onClick={() => setShowForm(true)}><Plus size={18}/> Log workout</button>}</div>
        {store.loading && <p className="helper-note" role="status">Loading your workouts…</p>}
        {store.error && <p className="form-error" role="alert">Could not load your workouts: {store.error}</p>}
        {page === 'dashboard' && <>
          <div className="welcome-banner"><div><span className="eyebrow">YOUR TRAINING JOURNEY</span><h2>Stronger every session.</h2><p>Show up, put in the work, and keep building a better you.</p><button className="btn btn-banner" onClick={() => setShowForm(true)}>Start a workout <ArrowUpRight size={17}/></button></div><div className="banner-art" aria-hidden="true"><div className="banner-ring ring-a"/><div className="banner-ring ring-b"/><Dumbbell size={112} strokeWidth={1.15}/></div></div>
          <div className="stats-grid"><div className="stat-card"><div className="stat-icon green"><Dumbbell size={20}/></div><span>Total Workouts</span><strong>{workouts.length}</strong><small><TrendingUp size={13}/> Sessions logged</small></div><div className="stat-card"><div className="stat-icon blue"><Activity size={20}/></div><span>Total Volume</span><strong>{totalVolume.toLocaleString()} <em>lb</em></strong><small><ArrowUpRight size={13}/> Weight × reps</small></div><div className="stat-card"><div className="stat-icon orange"><ListChecks size={20}/></div><span>Total Sets</span><strong>{totalSets}</strong><small><Check size={13}/> Across all sessions</small></div><div className="stat-card"><div className="stat-icon purple"><Weight size={20}/></div><span>Heaviest Set</span><strong>{bestWeight} <em>lb</em></strong><small><ArrowDownRight size={13}/> Highest logged weight</small></div></div>
          <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><div><h3>Training volume</h3><p>Volume lifted per workout</p></div><span className="period-tag">Last 7 sessions</span></div><VolumeChart workouts={workouts}/></section><section className="panel summary-panel"><div className="panel-heading"><div><h3>Quick overview</h3><p>Your training totals</p></div><Target size={19} className="muted"/></div><div className="summary-stat"><span>Exercises logged</span><strong>{allExercises.length}</strong></div><div className="summary-stat"><span>Average duration</span><strong>{workouts.length ? Math.round(workouts.reduce((sum,w) => sum + w.duration,0) / workouts.length) : 0} min</strong></div><div className="summary-stat"><span>Training sessions</span><strong>{workouts.length}</strong></div><div className="summary-foot"><span className="status-dot"/> {account ? 'Workouts are saved to your account' : 'Demo data stored locally'}</div></section></div>
          <section className="panel recent-panel"><div className="panel-heading"><div><h3>Recent workouts</h3><p>Your latest training sessions</p></div><button className="text-action" onClick={() => go('history')}>View all <ArrowRight size={16}/></button></div>{sorted.length ? sorted.slice(0,3).map(workout => <WorkoutRow key={workout.id} workout={workout} onEdit={startEdit}/>) : <div className="empty-state">No workouts yet. Log your first session.</div>}</section>
        </>}
        {page === 'workouts' && <><div className="page-feature"><div className="feature-icon"><Plus size={24}/></div><div><h3>Ready for your next session?</h3><p>Build a workout, add exercises, and record each set in one place.</p></div><button className="btn btn-primary" onClick={() => setShowForm(true)}>New workout <ArrowRight size={17}/></button></div><section className="panel"><div className="panel-heading"><div><h3>Recent training sessions</h3><p>Pick up where you left off</p></div></div>{sorted.map(workout => <WorkoutRow key={workout.id} workout={workout} onEdit={startEdit}/>)}{!sorted.length && <div className="empty-state">Your sessions will appear here.</div>}</section><div className="helper-note"><Settings2 size={17}/> Workout templates and exercise-library search are planned for future sprints.</div></>}
        {page === 'history' && <><WorkoutCalendar workouts={workouts}/><section className="panel"><div className="panel-heading"><div><h3>All sessions</h3><p>{filtered.length} matching workouts</p></div><button className="btn btn-outline" type="button" disabled={sorted.length === 0} onClick={() => downloadWorkoutCSV(sorted)}>Export CSV</button><label className="search"><Search size={17}/><input placeholder="Search workouts..." value={query} onChange={e => setQuery(e.target.value)}/></label></div>{filtered.map(workout => <WorkoutRow key={workout.id} workout={workout} onEdit={startEdit} onDelete={remove} showDelete/>)}{!filtered.length && <div className="empty-state">No matching workouts found.</div>}</section></>}
        {page === 'progress' && <><ExerciseProgress workouts={workouts}/><PersonalRecords workouts={workouts}/><div className="stats-grid compact"><div className="stat-card"><div className="stat-icon green"><TrendingUp size={20}/></div><span>Lifetime Volume</span><strong>{totalVolume.toLocaleString()} <em>lb</em></strong></div><div className="stat-card"><div className="stat-icon blue"><ListChecks size={20}/></div><span>Sets Completed</span><strong>{totalSets}</strong></div><div className="stat-card"><div className="stat-icon orange"><Dumbbell size={20}/></div><span>Workouts Logged</span><strong>{workouts.length}</strong></div></div><section className="panel"><div className="panel-heading"><div><h3>Volume by workout</h3><p>See how your training adds up</p></div><span className="period-tag">Recent sessions</span></div><VolumeChart workouts={workouts}/></section><div className="helper-note"><Activity size={17}/> {account ? 'Charts use the workouts saved to your account.' : 'Charts use demo data until Supabase integration is enabled.'}</div></>}
        {page === 'profile' && <>{account
          ? <><section className="panel profile-card"><div className="profile-avatar">{initials(account.name)}</div><div><span className="eyebrow">ATHLETE PROFILE</span><h2>{account.name}</h2><p>{account.username ? `@${account.username}` : 'No username set'} · {account.email}</p>{account.experienceLevel && <p className="profile-level">{account.experienceLevel[0].toUpperCase() + account.experienceLevel.slice(1)}</p>}{account.bio && <p>{account.bio}</p>}</div><button className="btn btn-outline profile-logout" onClick={account.onSignOut}><LogOut size={16}/> Log out</button></section><ProfileEditor account={account} onSaved={() => setToast('Profile updated')}/></>
          : <section className="panel profile-card"><div className="profile-avatar">GT</div><div><span className="eyebrow">ATHLETE PROFILE</span><h2>Demo Athlete</h2><p>Sign-in and account profiles will be enabled when Supabase authentication is configured.</p></div></section>}<section className="panel settings-panel"><div className="panel-heading"><div><h3>Application settings</h3><p>Customize your experience</p></div></div><div className="setting-line"><div><strong>Dark mode</strong><span>Switch the website appearance</span></div><button className={dark ? 'toggle on' : 'toggle'} aria-label="Toggle dark mode" aria-pressed={dark} onClick={() => setDark(v => !v)}><span/></button></div>{!account && <div className="setting-line"><div><strong>Demo workouts</strong><span>Restore example workouts on this browser</span></div><button className="btn btn-outline" onClick={() => {store.replaceAll(seedWorkouts);setToast('Demo workouts restored')}}>Reset demo</button></div>}<div className="setting-line"><div><strong>Supabase configuration</strong><span>{isSupabaseConfigured ? 'Your account and workouts are stored in Supabase' : 'Not configured — running in demo mode'}</span></div><span className="period-tag">{isSupabaseConfigured ? 'Client ready' : 'Pending'}</span></div></section></>}
        <footer className="footer"><span>REPLOG · Gym Workout Tracker</span><span>CSC456 team project</span></footer>
      </main>
    </div>
    {toast && <div className="toast" role="status">{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16}/></button></div>}
    {showForm && <WorkoutForm initial={editing ?? undefined} exerciseNames={exerciseNames} onSave={record} onCancel={closeForm}/>}
  </div>
}

// Signed in: the tracker. Signed out: the log in / sign up screen.
function AuthGate() {
  const { client, session, profile, loading, signOut, updateProfile } = useAuth()
  if (loading) return <div className="auth-shell"><p className="auth-loading" role="status">Loading…</p></div>
  if (!session) return <AuthScreen client={client}/>
  const email = session.user.email ?? ''
  return <Tracker account={{
    client,
    profile,
    onSaveProfile: updateProfile,
    name: profile?.display_name || profile?.username || email.split('@')[0],
    username: profile?.username ?? null,
    email,
    bio: profile?.bio ?? null,
    experienceLevel: profile?.experience_level ?? null,
    onSignOut: () => { signOut().catch(() => undefined) },
  }}/>
}

// Without Supabase env vars (tests, local demo) the app runs in demo mode with no login.
function App() {
  if (!supabase) return <Tracker/>
  return <AuthProvider client={supabase}><AuthGate/></AuthProvider>
}
export default App
