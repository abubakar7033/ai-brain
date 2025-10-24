#!/usr/bin/env tsx

import { Worker, Job } from 'bullmq'
import { AsyncToolJob, workerOptions, QUEUE_NAMES } from '../src/lib/queue'
import { processToolJob } from './queueProcessor'

console.log('🚀 Starting AI Orchestration Worker...')

// Create and start the worker
const worker = new Worker(
  QUEUE_NAMES.ASYNC_TOOLS,
  async (job: Job<AsyncToolJob>) => {
    await processToolJob(job)
  },
  workerOptions
)

// Worker event handlers
worker.on('ready', () => {
  console.log('🎯 Worker is ready and waiting for jobs')
})

worker.on('active', (job: Job) => {
  console.log(`🔄 Job ${job.id} started`)
})

worker.on('completed', (job: Job) => {
  console.log(`✅ Job ${job.id} completed`)
})

worker.on('failed', (job: Job | undefined, err: Error) => {
  console.error(`❌ Job ${job?.id || 'unknown'} failed:`, err.message)
})

worker.on('error', (err: Error) => {
  console.error('💥 Worker error:', err)
})

worker.on('stalled', (jobId: string) => {
  console.warn(`⚠️  Job ${jobId} stalled`)
})

// Graceful shutdown
const gracefulShutdown = async (signal: string) => {
  console.log(`\n📡 Received ${signal}, shutting down gracefully...`)
  
  try {
    await worker.close()
    console.log('🛑 Worker stopped')
    process.exit(0)
  } catch (error) {
    console.error('💥 Error during shutdown:', error)
    process.exit(1)
  }
}

// Handle shutdown signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
process.on('SIGINT', () => gracefulShutdown('SIGINT'))

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error)
  gracefulShutdown('uncaughtException')
})

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason)
  gracefulShutdown('unhandledRejection')
})

console.log('🎬 Worker started successfully!')
console.log(`📊 Concurrency: ${workerOptions.concurrency}`)
console.log(`🔄 Processing jobs from queue: ${QUEUE_NAMES.ASYNC_TOOLS}`)
console.log('⏳ Waiting for jobs...\n')