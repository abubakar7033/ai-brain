import { NextRequest } from 'next/server'
import { z } from 'zod'
import { DatabaseService, ToolEvent } from '@/lib/supabaseClient'
import { LLMService, LLMContext, LLMResponse } from '@/lib/llm'
import { ToolRegistry } from '@/lib/tools'
import { QueueService } from '@/lib/queue'

// Request schema validation
const RequestSchema = z.object({
  message: z.string().min(1, 'Message cannot be empty'),
  workspaceId: z.string().uuid('Invalid workspace ID'),
  threadId: z.string().uuid('Invalid thread ID')
})

// NDJSON event types
interface StreamEvent {
  event: 'thinking' | 'tool_call' | 'tool_progress' | 'tool_result' | 'say' | 'final' | 'error'
  detail?: string
  tool?: string
  input?: any
  output?: any
  content?: string
  percent?: number
  message?: string
  error?: string
  reasoning?: string
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder()
  let realtimeSubscription: any = null

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // Parse and validate request
        const body = await request.json()
        const { message, workspaceId, threadId } = RequestSchema.parse(body)

        // Helper function to send NDJSON events
        const sendEvent = (event: StreamEvent) => {
          const data = encoder.encode(JSON.stringify(event) + '\n')
          controller.enqueue(data)
        }

        // Add user message to database
        await DatabaseService.addMessage({
          thread_id: threadId,
          author: 'user',
          content: message
        })

        // Get conversation context
        sendEvent({ event: 'thinking', detail: 'Retrieving conversation context...' })
        const messages = await DatabaseService.getThreadContext(threadId, 10)
        const context: LLMContext = { messages, workspaceId, threadId }

        // Start reasoning loop
        let conversationComplete = false
        let reasoningLoop = 0
        const maxReasoningLoops = 5 // Prevent infinite loops

        while (!conversationComplete && reasoningLoop < maxReasoningLoops) {
          reasoningLoop++
          
          // Process with LLM
          sendEvent({ event: 'thinking', detail: `Processing your request (step ${reasoningLoop})...` })
          const llmResponse: LLMResponse = await LLMService.processMessage(message, context)

          if (llmResponse.reasoning) {
            sendEvent({ event: 'thinking', detail: llmResponse.reasoning })
          }

          if (llmResponse.action === 'tool_call') {
            // Handle tool execution
            const { tool: toolName, input: toolInput } = llmResponse
            
            if (!toolName || !toolInput) {
              throw new Error('Invalid tool call from LLM - missing tool name or input')
            }

            sendEvent({
              event: 'tool_call',
              tool: toolName,
              input: toolInput
            })

            // Add tool event to database
            await DatabaseService.addToolEvent({
              thread_id: threadId,
              type: 'tool_call',
              payload: { tool: toolName, input: toolInput }
            })

            if (ToolRegistry.isAsyncTool(toolName)) {
              // Handle async tool - this will complete the conversation when done
              await handleAsyncTool(toolName, toolInput, threadId, workspaceId, sendEvent, controller)
              conversationComplete = true
            } else {
              // Handle inline tool
              const toolResult = await handleInlineTool(toolName, toolInput, threadId, sendEvent)
              
              // Continue reasoning with tool result - update context
              const toolResultMessage = await LLMService.generateToolResult(toolName, toolResult)
              
              // Add the tool result as context for the next iteration
              await DatabaseService.addMessage({
                thread_id: threadId,
                author: 'assistant',
                content: toolResultMessage,
                meta: { toolUsed: toolName, toolResult }
              })

              // Refresh context for next iteration
              const updatedMessages = await DatabaseService.getThreadContext(threadId, 10)
              context.messages = updatedMessages

              // Send the tool result response
              sendEvent({
                event: 'say',
                content: toolResultMessage
              })

              // For inline tools, we can consider this complete unless LLM wants to continue
              conversationComplete = true
            }

          } else if (llmResponse.action === 'say') {
            // Direct response - conversation complete
            const responseContent = llmResponse.response || 'I understand your request.'
            
            sendEvent({
              event: 'say',
              content: responseContent
            })

            // Add assistant message to database
            await DatabaseService.addMessage({
              thread_id: threadId,
              author: 'assistant',
              content: responseContent
            })

            conversationComplete = true
          }
        }

        if (reasoningLoop >= maxReasoningLoops) {
          sendEvent({
            event: 'error',
            error: 'Maximum reasoning loops exceeded. Please try rephrasing your request.'
          })
        }

        sendEvent({ event: 'final', content: 'Processing complete' })

      } catch (error) {
        console.error('Error in /api/brain:', error)
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
        
        const errorEvent = encoder.encode(JSON.stringify({
          event: 'error',
          error: errorMessage
        }) + '\n')
        controller.enqueue(errorEvent)
      } finally {
        // Clean up realtime subscription
        if (realtimeSubscription) {
          realtimeSubscription.unsubscribe()
        }
        controller.close()
      }
    },

    cancel() {
      if (realtimeSubscription) {
        realtimeSubscription.unsubscribe()
      }
    }
  })

  // Handle inline tools
  async function handleInlineTool(
    toolName: string,
    toolInput: any,
    threadId: string,
    sendEvent: (event: StreamEvent) => void
  ): Promise<any> {
    try {
      sendEvent({ event: 'thinking', detail: `Executing ${toolName}...` })
      
      const result = await ToolRegistry.executeInlineTool(toolName, toolInput)
      
      sendEvent({
        event: 'tool_result',
        tool: toolName,
        output: result
      })

      // Add tool result to database
      await DatabaseService.addToolEvent({
        thread_id: threadId,
        type: 'tool_result',
        payload: { tool: toolName, output: result }
      })

      return result

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Tool execution failed'
      sendEvent({
        event: 'error',
        error: `Tool ${toolName} failed: ${errorMessage}`
      })
      throw error
    }
  }

  // Handle async tools
  async function handleAsyncTool(
    toolName: string,
    toolInput: any,
    threadId: string,
    workspaceId: string,
    sendEvent: (event: StreamEvent) => void,
    controller: ReadableStreamDefaultController
  ) {
    try {
      // Enqueue the job
      sendEvent({ event: 'thinking', detail: `Starting ${toolName} (this may take several minutes)...` })
      
      const job = await QueueService.enqueueAsyncTool({
        toolName,
        threadId,
        workspaceId,
        input: toolInput
      })

      sendEvent({ event: 'thinking', detail: `Job ${job.id} queued successfully. Waiting for worker to process...` })

      // Subscribe to realtime events for this thread
      realtimeSubscription = await DatabaseService.subscribeToToolEvents(
        threadId,
        async (toolEvent: ToolEvent) => {
          if (toolEvent.type === 'tool_progress') {
            sendEvent({
              event: 'tool_progress',
              percent: toolEvent.payload.percent,
              message: toolEvent.payload.message
            })
          } else if (toolEvent.type === 'tool_result') {
            sendEvent({
              event: 'tool_result',
              tool: toolEvent.payload.tool,
              output: toolEvent.payload.output
            })

            // Generate and send natural language response
            try {
              const responseContent = await LLMService.generateToolResult(
                toolEvent.payload.tool, 
                toolEvent.payload.output
              )
              
              sendEvent({
                event: 'say',
                content: responseContent
              })

              // Add assistant message to database
              await DatabaseService.addMessage({
                thread_id: threadId,
                author: 'assistant',
                content: responseContent,
                meta: { 
                  toolUsed: toolEvent.payload.tool, 
                  toolResult: toolEvent.payload.output,
                  jobId: job.id 
                }
              })

              // Send final event
              sendEvent({ event: 'final', content: 'Async tool processing complete' })

            } catch (error) {
              console.error('Error generating tool result response:', error)
              sendEvent({
                event: 'say',
                content: 'Tool completed successfully, but I had trouble generating a detailed response.'
              })
              sendEvent({ event: 'final', content: 'Processing complete with warnings' })
            }
          }
        }
      )

      sendEvent({ event: 'thinking', detail: 'Monitoring tool progress...' })

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to start async tool'
      sendEvent({
        event: 'error',
        error: `Async tool ${toolName} failed to start: ${errorMessage}`
      })
    }
  }

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  })
}

// Handle preflight requests
export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  })
}