import { createContext, useContext } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'

export type Profile = {
  id: string
  display_name: string | null
  username: string | null
  bio: string | null
  experience_level: 'beginner' | 'intermediate' | 'advanced' | null
}

// The profile fields a user can edit on the Profile page
export type ProfilePatch = Pick<Profile, 'display_name' | 'bio' | 'experience_level'>

export type AuthState = {
  client: SupabaseClient
  session: Session | null
  profile: Profile | null
  loading: boolean
  signOut: () => Promise<void>
  updateProfile: (patch: ProfilePatch) => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
