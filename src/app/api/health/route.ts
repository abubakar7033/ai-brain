import { NextRequest } from 'next/server'
import { RedisService, QueueService } from '@/lib/queue'
import { supabase } from '@/lib/supabaseClient'

export async function GET() {
  const checks = {
    timestamp: new Date().toISOString(),
    status: 'healthy',
    checks: {
      redis: { status: 'unknown', latency: 0, error: undefined as string | undefined },
      supabase: { status: 'unknown', latency: 0, error: undefined as string | undefined },
      queue: { status: 'unknown', stats: null as any, error: undefined as string | undefined }
    }
  }

  // Check Redis connection
  try {
    const redisStart = Date.now()
    const redisHealthy = await RedisService.checkConnection()
    checks.checks.redis = {
      status: redisHealthy ? 'healthy' : 'unhealthy',
      latency: Date.now() - redisStart,
      error: undefined
    }
  } catch (error) {
    checks.checks.redis = {
      status: 'error',
      latency: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }

  // Check Supabase connection
  try {
    const supabaseStart = Date.now()
    const { error } = await supabase.from('workspaces').select('count').limit(1)
    checks.checks.supabase = {
      status: error ? 'unhealthy' : 'healthy',
      latency: Date.now() - supabaseStart,
      error: error?.message
    }
  } catch (error) {
    checks.checks.supabase = {
      status: 'error',
      latency: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }

  // Check queue status
  try {
    const stats = await QueueService.getQueueStats()
    checks.checks.queue = {
      status: 'healthy',
      stats,
      error: undefined
    }
  } catch (error) {
    checks.checks.queue = {
      status: 'error',
      stats: null,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }

  // Determine overall status
  const hasErrors = Object.values(checks.checks).some(check => 
    check.status === 'error' || check.status === 'unhealthy'
  )
  
  checks.status = hasErrors ? 'unhealthy' : 'healthy'

  return Response.json(checks, {
    status: hasErrors ? 503 : 200,
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    }
  })
}