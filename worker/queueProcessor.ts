import { Job } from 'bullmq'
import { AsyncToolJob } from '../src/lib/queue'
import { DatabaseService } from '../src/lib/supabaseClient'

// Base class for tool processors
export abstract class ToolProcessor {
  abstract toolName: string
  
  abstract process(job: Job<AsyncToolJob>): Promise<any>
  
  protected async sendProgress(
    threadId: string, 
    percent: number, 
    message: string, 
    additionalData?: Record<string, any>
  ): Promise<void> {
    await DatabaseService.addToolEvent({
      thread_id: threadId,
      type: 'tool_progress',
      payload: {
        percent,
        message,
        tool: this.toolName,
        ...additionalData
      }
    })
  }
  
  protected async sendResult(
    threadId: string, 
    result: any, 
    jobId: string | number
  ): Promise<void> {
    await DatabaseService.addToolEvent({
      thread_id: threadId,
      type: 'tool_result',
      payload: {
        tool: this.toolName,
        output: result,
        jobId: jobId.toString(),
        completedAt: new Date().toISOString()
      }
    })
  }
  
  protected async sendError(
    threadId: string, 
    error: Error, 
    jobId: string | number
  ): Promise<void> {
    await DatabaseService.addToolEvent({
      thread_id: threadId,
      type: 'tool_result',
      payload: {
        tool: this.toolName,
        error: error.message,
        jobId: jobId.toString(),
        failedAt: new Date().toISOString()
      }
    })
  }

  // Public methods for external access
  public async sendResultPublic(
    threadId: string, 
    result: any, 
    jobId: string | number
  ): Promise<void> {
    return this.sendResult(threadId, result, jobId)
  }
  
  public async sendErrorPublic(
    threadId: string, 
    error: Error, 
    jobId: string | number
  ): Promise<void> {
    return this.sendError(threadId, error, jobId)
  }
}

// Web Browse tool processor
export class WebBrowseProcessor extends ToolProcessor {
  toolName = 'web.browse'
  
  async process(job: Job<AsyncToolJob>): Promise<any> {
    const { threadId, input } = job.data
    const { url, extractType = 'summary' } = input
    
    const startTime = Date.now()
    
    // Simulate realistic web browsing duration (6-10 minutes compressed to 6-10 seconds for demo)
    const phases = [
      { name: 'Connecting to website...', duration: 0.15 },
      { name: 'Loading page content...', duration: 0.20 },
      { name: 'Parsing HTML structure...', duration: 0.15 },
      { name: 'Extracting relevant data...', duration: 0.20 },
      { name: 'Processing content...', duration: 0.15 },
      { name: 'Generating summary...', duration: 0.15 }
    ]
    
    let totalProgress = 0
    
    for (const phase of phases) {
      const phaseProgress = phase.duration * 100
      const steps = Math.ceil(phaseProgress / 5) // Progress in 5% increments
      
      for (let i = 0; i < steps; i++) {
        const currentPhaseProgress = (i + 1) / steps * phaseProgress
        totalProgress = Math.min(100, totalProgress + currentPhaseProgress / phases.length)
        
        await this.sendProgress(
          threadId,
          Math.floor(totalProgress),
          phase.name,
          { url, extractType }
        )
        
        // Update job progress for BullMQ dashboard
        await job.updateProgress(Math.floor(totalProgress))
        
        // Realistic delay between progress updates
        await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300))
      }
    }
    
    // Final progress update
    await this.sendProgress(threadId, 100, 'Finalizing results...', { url, extractType })
    await job.updateProgress(100)
    
    // Generate realistic mock result
    const processingTime = (Date.now() - startTime) / 1000
    const domain = new URL(url).hostname
    
    const result = {
      url,
      title: this.generateMockTitle(domain),
      summary: this.generateMockSummary(url, extractType),
      extractedData: {
        domain,
        extractType,
        wordCount: Math.floor(Math.random() * 2000) + 500,
        images: Math.floor(Math.random() * 20) + 5,
        links: Math.floor(Math.random() * 50) + 10,
        lastUpdated: new Date().toISOString(),
        contentQuality: this.getRandomContentQuality(),
        language: 'en',
        loadTime: Math.random() * 3 + 1, // 1-4 seconds
        responseCode: 200,
        contentType: 'text/html',
        meta: {
          description: `A comprehensive analysis of ${domain}`,
          keywords: this.generateMockKeywords(domain),
          author: 'Web Content Team'
        }
      },
      processingTime
    }
    
    return result
  }
  
  private generateMockTitle(domain: string): string {
    const templates = [
      `Welcome to ${domain} - Your Digital Destination`,
      `${domain} - Innovation and Excellence`,
      `Discover ${domain} - Where Ideas Come to Life`,
      `${domain} Official Website - Connecting People`,
      `The Ultimate ${domain} Experience`
    ]
    return templates[Math.floor(Math.random() * templates.length)]
  }
  
  private generateMockSummary(url: string, extractType: string): string {
    const domain = new URL(url).hostname
    
    const summaries = {
      summary: `This website (${domain}) provides comprehensive information and services. The content is well-structured and user-friendly, offering valuable insights and resources. The site demonstrates strong design principles and effective content organization.`,
      content: `Full content extraction from ${domain} reveals detailed information across multiple sections. The website contains rich media, interactive elements, and comprehensive documentation. Content quality is high with regular updates and professional presentation.`,
      metadata: `Metadata analysis of ${domain} shows optimized SEO structure, proper heading hierarchy, and well-defined content categories. The site follows web standards and best practices for accessibility and performance.`
    }
    
    return summaries[extractType as keyof typeof summaries] || summaries.summary
  }
  
  private getRandomContentQuality(): string {
    const qualities = ['excellent', 'good', 'fair']
    const weights = [0.4, 0.5, 0.1] // Bias toward higher quality
    
    const random = Math.random()
    let cumulative = 0
    
    for (let i = 0; i < qualities.length; i++) {
      cumulative += weights[i]
      if (random <= cumulative) {
        return qualities[i]
      }
    }
    
    return qualities[0]
  }
  
  private generateMockKeywords(domain: string): string[] {
    const baseKeywords = ['web', 'digital', 'online', 'service', 'platform']
    const domainKeywords = domain.split('.')[0].split('-')
    
    return [...baseKeywords, ...domainKeywords].slice(0, 8)
  }
}

// Tool processor registry
export const TOOL_PROCESSORS: Record<string, ToolProcessor> = {
  'web.browse': new WebBrowseProcessor()
}

// Process a job using the appropriate processor
export async function processToolJob(job: Job<AsyncToolJob>): Promise<void> {
  const { toolName, threadId } = job.data
  const processor = TOOL_PROCESSORS[toolName]
  
  if (!processor) {
    throw new Error(`No processor found for tool: ${toolName}`)
  }
  
  try {
    const result = await processor.process(job)
    await processor.sendResultPublic(threadId, result, job.id!)
  } catch (error) {
    const errorObj = error instanceof Error ? error : new Error('Unknown error')
    await processor.sendErrorPublic(threadId, errorObj, job.id!)
    throw error
  }
}