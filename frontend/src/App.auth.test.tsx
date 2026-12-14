import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Call } from './test/fakeSupabase'

// App with Supabase configured: a fake client stands in for the real one.
const db = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string } },
  profile: { id: 'u1', display_name: 'Dom', username: 'dom_lifts', bio: 'PPL', experience_level: 'intermediate' } as Record<string, unknown>,
  workouts: [] as unknown[],
  workoutsError: null as unknown,
  calls: [] as Call[],
}))

vi.mock('./lib/supabase', async () => {
  const { fakeClient } = await import('./test/fakeSupabase')
  const fake = fakeClient(call => {
    const [first, arg] = call.steps[0] ?? []
    if (call.table === 'workouts' && first === 'select') return { data: db.workouts, error: db.workoutsError }
    if (call.table === 'exercises') return { data: [{ name: 'Bench Press' }, { name: 'Pull-Up' }, { name: 'Squat' }], error: null }
    if (call.table === 'profiles' && first === 'update') {
      db.profile = { ...db.profile, ...(arg as object) }
      return { data: db.profile, error: null }
    }
    if (call.table === 'profiles') return { data: db.profile, error: null }
    return { data: null, error: null }
  })
  db.calls = fake.calls
  const client = Object.assign(fake.client, {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: db.session } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signOut: vi.fn(async () => ({ error: null })),
    },
  })
  return { supabase: client, isSupabaseConfigured: true }
})

import App from './App'
import { supabase } from './lib/supabase'

const client = supabase as unknown as {
  auth: { signOut: ReturnType<typeof vi.fn> }
  rpc: ReturnType<typeof vi.fn>
}
const legDay = {
  id: 'w1', name: 'Leg Day', workout_date: '2026-12-01', duration_minutes: 50, notes: null,
  workout_exercises: [{ id: 'we1', position: 1, exercises: { name: 'Squat' }, workout_sets: [{ id: 's1', set_number: 1, reps: 5, weight: '225.00' }] }],
}
const signIn = () => { db.session = { user: { id: 'u1', email: 'dom@test.com' } } }
const goTo = (label: string) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('button', { name: label }))
const callsTo = (table: string, method: string) => db.calls.filter(call => call.table === table && call.steps[0]?.[0] === method)

describe('app with Supabase auth', () => {
  beforeEach(() => {
    localStorage.clear()
    db.session = null
    db.workouts = []
    db.workoutsError = null
    db.profile = { id: 'u1', display_name: 'Dom', username: 'dom_lifts', bio: 'PPL', experience_level: 'intermediate' }
    db.calls.length = 0
    client.rpc.mockReset()
    client.rpc.mockResolvedValue({ data: null, error: null })
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('shows the log in screen when nobody is signed in', async () => {
    render(<App/>)
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(screen.queryByText('Your fitness at a glance')).not.toBeInTheDocument()
  })

  it('shows the tracker and the real profile when signed in', async () => {
    signIn()
    render(<App/>)
    expect(await screen.findByText('Your fitness at a glance')).toBeInTheDocument()
    expect(await screen.findByText('@dom_lifts')).toBeInTheDocument()
    expect(screen.queryByText(/DEMO MODE/)).not.toBeInTheDocument()

    goTo('Profile')
    expect(screen.getByRole('heading', { name: 'Dom' })).toBeInTheDocument()
    expect(screen.getByText('@dom_lifts · dom@test.com')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Restore samples|Reset demo/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: /Log out/ })[0])
    expect(client.auth.signOut).toHaveBeenCalled()
  })

  it('shows zeros instead of sample workouts for a new account', async () => {
    signIn()
    render(<App/>)
    expect(await screen.findByText('Log a workout to see your volume trend.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Loading your workouts…')).not.toBeInTheDocument())
    expect(screen.queryByText('Push Day')).not.toBeInTheDocument()
    expect(screen.getByText('No workouts yet. Log your first session.')).toBeInTheDocument()
    expect(localStorage.getItem('gwt_demo_workouts_v1')).toBeNull()
  })

  it('loads the user’s workouts from Supabase', async () => {
    signIn()
    db.workouts = [legDay]
    render(<App/>)
    expect(await screen.findByText('Leg Day')).toBeInTheDocument()
    expect(screen.getAllByText('1,125 lb').length).toBeGreaterThan(0)
    expect(callsTo('workouts', 'select')).toHaveLength(1)
  })

  it('shows an error when workouts cannot be loaded', async () => {
    signIn()
    db.workoutsError = { message: 'network down' }
    render(<App/>)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your workouts: network down')
  })

  it('logs a workout through save_workout with exercises from the library', async () => {
    signIn()
    client.rpc.mockResolvedValueOnce({ data: 'new-id', error: null })
    render(<App/>)
    await screen.findByText('Your fitness at a glance')
    fireEvent.click(screen.getAllByRole('button', { name: /Log workout/i })[0])
    const dialog = screen.getByRole('dialog', { name: 'Log a workout' })
    const select = within(dialog).getByRole('combobox', { name: 'Exercise 1' })
    await waitFor(() => expect(within(select).getByRole('option', { name: 'Pull-Up' })).toBeInTheDocument())
    fireEvent.change(select, { target: { value: 'Pull-Up' } })
    fireEvent.change(within(dialog).getByLabelText('Workout name'), { target: { value: 'Back Day' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /Save workout/i }))

    expect(await screen.findByText('Workout saved')).toBeInTheDocument()
    expect(client.rpc).toHaveBeenCalledWith('save_workout', { payload: expect.objectContaining({
      name: 'Back Day',
      exercises: [{ name: 'Pull-Up', sets: [{ reps: 8, weight: 135 }] }],
    }) })
    expect(screen.getByText('Workout history')).toBeInTheDocument()
    expect(screen.getByText('Back Day')).toBeInTheDocument()
  })

  it('keeps the form open with the error when a save fails', async () => {
    signIn()
    client.rpc.mockResolvedValueOnce({ data: null, error: { message: 'exercise 1 has no sets' } })
    render(<App/>)
    await screen.findByText('Your fitness at a glance')
    fireEvent.click(screen.getAllByRole('button', { name: /Log workout/i })[0])
    fireEvent.click(screen.getByRole('button', { name: /Save workout/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save the workout: exercise 1 has no sets')
    expect(screen.getByRole('dialog', { name: 'Log a workout' })).toBeInTheDocument()
  })

  it('edits a logged workout through update_workout', async () => {
    signIn()
    db.workouts = [legDay]
    render(<App/>)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Leg Day' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit workout' })
    expect(within(dialog).getByLabelText('Workout name')).toHaveValue('Leg Day')
    expect(within(dialog).getByRole('spinbutton', { name: 'Weight' })).toHaveValue(225)
    fireEvent.change(within(dialog).getByLabelText('Workout name'), { target: { value: 'Heavy Legs' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /Save workout/i }))

    expect(await screen.findByText('Workout updated')).toBeInTheDocument()
    expect(client.rpc).toHaveBeenCalledWith('update_workout', {
      p_workout_id: 'w1',
      payload: expect.objectContaining({ name: 'Heavy Legs', exercises: [{ name: 'Squat', sets: [{ reps: 5, weight: 225 }] }] }),
    })
    expect(screen.getByText('Heavy Legs')).toBeInTheDocument()
  })

  it('deletes a workout in Supabase', async () => {
    signIn()
    db.workouts = [legDay]
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<App/>)
    await screen.findByText('Leg Day')
    goTo('History')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Leg Day' }))
    expect(await screen.findByText('Workout deleted')).toBeInTheDocument()
    expect(callsTo('workouts', 'delete')[0].steps).toEqual([['delete'], ['eq', 'id', 'w1']])
    expect(screen.queryByText('Leg Day')).not.toBeInTheDocument()
  })

  it('edits the profile', async () => {
    signIn()
    render(<App/>)
    await screen.findByText('@dom_lifts')
    goTo('Profile')
    fireEvent.click(screen.getByRole('button', { name: /Edit profile/ }))
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Dominic' } })
    fireEvent.change(screen.getByLabelText('Bio'), { target: { value: 'Upper/lower split' } })
    fireEvent.change(screen.getByLabelText('Experience level'), { target: { value: 'advanced' } })
    fireEvent.click(screen.getByRole('button', { name: /Save profile/ }))

    expect(await screen.findByRole('heading', { name: 'Dominic' })).toBeInTheDocument()
    expect(screen.getByText('Upper/lower split')).toBeInTheDocument()
    expect(screen.getByText('Advanced')).toBeInTheDocument()
    expect(callsTo('profiles', 'update')[0].steps[0]).toEqual(['update', { display_name: 'Dominic', bio: 'Upper/lower split', experience_level: 'advanced' }])
  })
})
