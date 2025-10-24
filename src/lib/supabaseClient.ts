import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL! 
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY! 
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
  throw new Error('Missing Supabase environment variables')
}

// Client for regular operations (respects RLS)
export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Admin client for service operations (bypasses RLS)
export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

// Types for database tables
export interface Workspace {
  id: string
  name: string
  created_at: string
}

export interface Thread {
  id: string
  workspace_id: string
  title: string
  created_at: string
}

export interface Message {
  id: string
  thread_id: string
  author: 'user' | 'assistant'
  content: string
  meta?: Record<string, any>
  created_at: string
}

export interface ToolEvent {
  id: string
  thread_id: string
  type: 'tool_progress' | 'tool_result' | 'tool_call'
  payload: Record<string, any>
  created_at: string
}

// Database helper functions
export class DatabaseService {
  static async getThreadContext(threadId: string, limit = 10) {
    const { data: messages, error } = await supabase
      .from('messages')
      .select('*')
      .eq('thread_id', threadId)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) throw error
    return messages?.reverse() || []
  }

  static async addMessage(message: Omit<Message, 'id' | 'created_at'>) {
    const { data, error } = await supabase
      .from('messages')
      .insert(message)
      .select()
      .single()

    if (error) throw error
    return data
  }

  static async addToolEvent(event: Omit<ToolEvent, 'id' | 'created_at'>) {
    const { data, error } = await supabaseAdmin
      .from('tool_events')
      .insert(event)
      .select()
      .single()

    if (error) throw error
    
    // Broadcast to realtime channel
    await supabaseAdmin.channel(`thread:${event.thread_id}`)
      .send({
        type: 'broadcast',
        event: 'tool_event',
        payload: data
      })

    return data
  }

  static async subscribeToToolEvents(threadId: string, callback: (event: ToolEvent) => void) {
    return supabase.channel(`thread:${threadId}`)
      .on('broadcast', { event: 'tool_event' }, (payload: any) => {
        callback(payload.payload)
      })
      .subscribe()
  }
}