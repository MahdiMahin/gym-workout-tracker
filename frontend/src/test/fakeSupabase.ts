import { vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

export type Result = { data: unknown; error: unknown }
export type Call = { table: string; steps: [string, ...unknown[]][] }

// A stand-in for the Supabase query builder: every method records itself and
// returns the builder; awaiting it resolves to what `respond` returns for that call.
export function fakeClient(respond: (call: Call) => Result | Promise<Result> = () => ({ data: [], error: null })) {
  const calls: Call[] = []
  const builder = (table: string) => {
    const call: Call = { table, steps: [] }
    calls.push(call)
    const chain: Record<string, unknown> = {}
    for (const method of ['select', 'insert', 'update', 'delete', 'eq', 'order', 'single', 'maybeSingle']) {
      chain[method] = (...args: unknown[]) => { call.steps.push([method, ...args]); return chain }
    }
    chain.then = (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve().then(() => respond(call)).then(resolve, reject)
    return chain
  }
  const rpc = vi.fn<(name: string, args?: unknown) => Promise<Result>>(async () => ({ data: null, error: null }))
  const client = { from: vi.fn(builder), rpc }
  return { client: client as unknown as SupabaseClient, calls, rpc, from: client.from }
}

export const stepsOf = (call: Call | undefined) => call?.steps.map(step => step[0])
