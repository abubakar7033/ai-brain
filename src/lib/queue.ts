import { Queue, Worker, Job, QueueOptions, WorkerOptions } from 'bullmq'
import Redis from 'ioredis'

// Redis connection configuration
const redisConfig = {
  host: process.env.REDIS_URL ? new URL(process.env.REDIS_URL).hostname : 'localhost',
  port: process.env.REDIS_URL ? parseInt(new URL(process.env.REDIS_URL).port) : 6379,
  password: process.env.REDIS_URL ? new URL(process.env.REDIS_URL).password : undefined,
  maxRetriesPerRequest: 3,
  retryDelayOnFailover: 100,
  lazyConnect: true
}

// Create Redis connection
export const redis = new Redis(redisConfig)

// Queue configuration
const queueOptions: QueueOptions = {
  connection: redisConfig,
  defaultJobOptions: {
    removeOnComplete: 50,
    removeOnFail: 20,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
  },
}

// Create the async tools queue
export const asyncToolsQueue = new Queue('async-tools', queueOptions)

// Job data types
export interface AsyncToolJob {
  toolName: string
  threadId: string
  workspaceId: string
  input: any
  timestamp: number
}

// Queue service for managing async tool jobs
export class QueueService {
  static async enqueueAsyncTool(jobData: Omit<AsyncToolJob, 'timestamp'>): Promise<Job> {
    const job = await asyncToolsQueue.add(
      jobData.toolName,
      {
        ...jobData,
        timestamp: Date.now()
      },
      {
        // Add job-specific options
        attempts: 3,
        delay: 0, // No delay for immediate processing
        removeOnComplete: 10,
        removeOnFail: 5
      }
    )

    console.log(`Enqueued async tool job: ${job.id} for tool: ${jobData.toolName}`)
    return job
  }

  static async getJob(jobId: string): Promise<Job | undefined> {
    return await asyncToolsQueue.getJob(jobId)
  }

  static async getJobState(jobId: string): Promise<string | 'unknown'> {
    const job = await this.getJob(jobId)
    if (!job) return 'unknown'
    return await job.getState()
  }

  static async getQueueStats() {
    const waiting = await asyncToolsQueue.getWaiting()
    const active = await asyncToolsQueue.getActive()
    const completed = await asyncToolsQueue.getCompleted()
    const failed = await asyncToolsQueue.getFailed()

    return {
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length,
      total: waiting.length + active.length + completed.length + failed.length
    }
  }

  static async clearQueue() {
    await asyncToolsQueue.drain()
    console.log('Queue cleared')
  }

  static async pauseQueue() {
    await asyncToolsQueue.pause()
    console.log('Queue paused')
  }

  static async resumeQueue() {
    await asyncToolsQueue.resume()
    console.log('Queue resumed')
  }
}

// Worker configuration for the processor
export const workerOptions: WorkerOptions = {
  connection: redisConfig,
  concurrency: 5, // Process up to 5 jobs concurrently
}

// Utility functions for Redis health checks
export class RedisService {
  static async checkConnection(): Promise<boolean> {
    try {
      await redis.ping()
      return true
    } catch (error) {
      console.error('Redis connection failed:', error)
      return false
    }
  }

  static async getRedisInfo() {
    try {
      const info = await redis.info()
      return {
        connected: true,
        info: info
      }
    } catch (error) {
      return {
        connected: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    }
  }

  static async flushAll() {
    try {
      await redis.flushall()
      console.log('Redis flushed successfully')
    } catch (error) {
      console.error('Failed to flush Redis:', error)
      throw error
    }
  }
}

// Export types and constants
export const QUEUE_NAMES = {
  ASYNC_TOOLS: 'async-tools'
} as const

export const JOB_TYPES = {
  WEB_BROWSE: 'web.browse'
} as const

// Graceful shutdown helper
export const gracefulShutdown = async () => {
  console.log('Shutting down gracefully...')
  
  try {
    await asyncToolsQueue.close()
    await redis.disconnect()
    console.log('Queue and Redis connections closed')
  } catch (error) {
    console.error('Error during shutdown:', error)
  }
}

// Handle process termination
process.on('SIGTERM', gracefulShutdown)
process.on('SIGINT', gracefulShutdown)