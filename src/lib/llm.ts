import OpenAI from 'openai'
import { ToolRegistry } from './tools'
import { Message } from './supabaseClient'

// OpenAI client setup
const openai = process.env.OPENAI_API_KEY ? new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
}) : null

// Types for LLM responses
export interface LLMResponse {
  action: 'tool_call' | 'say'
  tool?: string
  input?: any
  response?: string
  reasoning?: string
}

export interface LLMContext {
  messages: Message[]
  workspaceId: string
  threadId: string
}

export class LLMService {
  static async processMessage(
    userMessage: string, 
    context: LLMContext
  ): Promise<LLMResponse> {
    if (openai) {
      return this.processWithOpenAI(userMessage, context)
    } else {
      return this.processWithMock(userMessage, context)
    }
  }

  private static async processWithOpenAI(
    userMessage: string,
    context: LLMContext
  ): Promise<LLMResponse> {
    try {
      const systemPrompt = this.buildAdvancedSystemPrompt()
      const conversationHistory = this.buildConversationHistory(context.messages)
      
      const response = await openai!.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          ...conversationHistory,
          { role: 'user', content: userMessage }
        ],
        temperature: 0.7,
        max_tokens: 1000,
        response_format: { type: "json_object" }
      })

      const choice = response.choices[0]
      const content = choice.message.content

      if (!content) {
        throw new Error('No response content from OpenAI')
      }

      try {
        const parsedResponse = JSON.parse(content) as LLMResponse
        
        // Validate the response structure
        if (!parsedResponse.action || !['tool_call', 'say'].includes(parsedResponse.action)) {
          throw new Error('Invalid action in LLM response')
        }

        // If it's a tool call, validate the tool exists
        if (parsedResponse.action === 'tool_call') {
          if (!parsedResponse.tool || !ToolRegistry.getTool(parsedResponse.tool)) {
            throw new Error(`Invalid or unknown tool: ${parsedResponse.tool}`)
          }
        }

        return parsedResponse
      } catch (parseError) {
        console.error('Failed to parse LLM JSON response:', content)
        // Fallback to direct response
        return {
          action: 'say',
          response: content,
          reasoning: 'LLM provided non-JSON response, treating as direct reply'
        }
      }

    } catch (error) {
      console.error('OpenAI API error:', error)
      return this.getErrorFallback(userMessage)
    }
  }

  private static processWithMock(
    userMessage: string,
    context: LLMContext
  ): LLMResponse {
    const message = userMessage.toLowerCase()
    
    // Enhanced pattern matching for tool selection
    if (this.shouldUseCalculator(message)) {
      const expression = this.extractMathExpression(message)
      
      return {
        action: 'tool_call',
        tool: 'calculator.compute',
        input: { expression },
        reasoning: `I detected a mathematical expression that needs calculation: ${expression}`
      }
    }
    
    if (this.shouldUseBrowser(message)) {
      const url = this.extractURL(message) || 'https://example.com'
      const extractType = this.determineExtractType(message)
      
      return {
        action: 'tool_call',
        tool: 'web.browse',
        input: { url, extractType },
        reasoning: `I need to browse the web to gather information from ${url}`
      }
    }
    
    // Enhanced conversational responses based on context
    const contextualResponse = this.generateContextualResponse(userMessage, context)
    
    return {
      action: 'say',
      response: contextualResponse,
      reasoning: 'Providing a direct conversational response based on the user\'s message and context'
    }
  }

  private static buildAdvancedSystemPrompt(): string {
    const toolsDescription = ToolRegistry.getToolsForLLM()
    
    return `You are an intelligent AI assistant that can think, reason, and use tools effectively. Your goal is to be helpful, accurate, and efficient.

Available tools:
${toolsDescription}

RESPONSE FORMAT: You must respond with valid JSON only. Use this exact structure:

{
  "action": "tool_call" | "say",
  "tool": "calculator.compute" | "web.browse" | null,
  "input": {...} | null,
  "response": "your response text" | null,
  "reasoning": "brief explanation of your decision"
}

DECISION RULES:
1. Use "calculator.compute" for mathematical expressions, calculations, formulas
2. Use "web.browse" for requests about current information, websites, research
3. Use "say" for general conversation, explanations, advice, or when no tools are needed

EXAMPLES:

User: "What is 15 * 7 + 3?"
{
  "action": "tool_call",
  "tool": "calculator.compute", 
  "input": {"expression": "15 * 7 + 3"},
  "reasoning": "Mathematical calculation required"
}

User: "Browse github.com and tell me about it"
{
  "action": "tool_call",
  "tool": "web.browse",
  "input": {"url": "https://github.com", "extractType": "summary"},
  "reasoning": "User wants information about a specific website"
}

User: "Hello, how are you?"
{
  "action": "say",
  "response": "Hello! I'm doing well, thank you for asking. I'm here to help you with calculations, web research, or any questions you might have. How can I assist you today?",
  "reasoning": "Simple greeting requiring conversational response"
}

Remember: Always respond with valid JSON. Be concise but helpful.`
  }

  private static buildConversationHistory(messages: Message[]): Array<{role: 'user' | 'assistant', content: string}> {
    return messages.slice(-6).map(msg => ({
      role: msg.author === 'user' ? 'user' : 'assistant',
      content: msg.content
    }))
  }

  // Enhanced pattern matching helpers
  private static shouldUseCalculator(message: string): boolean {
    const mathKeywords = ['calculate', 'compute', 'math', 'equation', 'solve', 'result of']
    const hasKeyword = mathKeywords.some(keyword => message.includes(keyword))
    const hasMathExpression = /[\d\+\-\*\/\(\)\.\s]{3,}/.test(message)
    const hasOperators = /[\+\-\*\/\(\)]/.test(message)
    
    return hasKeyword || (hasMathExpression && hasOperators)
  }

  private static shouldUseBrowser(message: string): boolean {
    const browseKeywords = ['browse', 'visit', 'check', 'lookup', 'search', 'research', 'website', 'url']
    const hasKeyword = browseKeywords.some(keyword => message.includes(keyword))
    const hasUrl = /https?:\/\/[^\s]+/.test(message)
    const hasDomain = /\w+\.(com|org|net|edu|gov|io|co)/i.test(message)
    
    return hasKeyword || hasUrl || hasDomain
  }

  private static extractMathExpression(message: string): string {
    // Try to find explicit calculation requests
    const calcMatch = message.match(/(?:calculate|compute|solve|result of)\s+(.+?)(?:\?|$|\.)/i)
    if (calcMatch) return calcMatch[1].trim()
    
    // Look for mathematical expressions
    const mathMatch = message.match(/[\d\+\-\*\/\(\)\.\s]{3,}/g)
    if (mathMatch) return mathMatch[0].trim()
    
    // Fallback to a simple expression
    return '2 + 2'
  }

  private static extractURL(message: string): string | null {
    const urlMatch = message.match(/https?:\/\/[^\s]+/i)
    if (urlMatch) return urlMatch[0]
    
    const domainMatch = message.match(/(\w+\.(com|org|net|edu|gov|io|co))/i)
    if (domainMatch) return `https://${domainMatch[1]}`
    
    return null
  }

  private static determineExtractType(message: string): 'summary' | 'content' | 'metadata' {
    if (message.includes('metadata') || message.includes('meta')) return 'metadata'
    if (message.includes('full') || message.includes('complete') || message.includes('all')) return 'content'
    return 'summary'
  }

  private static generateContextualResponse(userMessage: string, context: LLMContext): string {
    const recentMessages = context.messages.slice(-3)
    const hasRecentConversation = recentMessages.length > 0
    
    if (userMessage.match(/^(hi|hello|hey|good (morning|afternoon|evening))/i)) {
      return hasRecentConversation 
        ? "Hello again! How can I continue to help you today?"
        : "Hello! I'm your AI assistant. I can help you with calculations, web research, and answer questions. What would you like to explore?"
    }
    
    if (userMessage.match(/(thank you|thanks|appreciate)/i)) {
      return "You're very welcome! I'm glad I could help. Is there anything else you'd like me to assist you with?"
    }
    
    if (userMessage.match(/(what can you do|capabilities|help)/i)) {
      return "I can help you with:\n• Mathematical calculations and equations\n• Web browsing and research\n• General questions and conversation\n• Real-time tool execution with progress updates\n\nJust ask me anything you'd like help with!"
    }
    
    // Default contextual response
    return `I understand you're asking about "${userMessage}". While I don't have a specific tool for this request, I'm happy to provide information or guidance. Could you be more specific about what you'd like me to help you with?`
  }

  private static getErrorFallback(userMessage: string): LLMResponse {
    return {
      action: 'say',
      response: 'I apologize, but I encountered an issue processing your request. However, I\'m still here to help! Could you please rephrase your question or let me know what you\'d like assistance with?',
      reasoning: 'Fallback response due to LLM processing error'
    }
  }

  static async generateToolResult(toolName: string, toolOutput: any): Promise<string> {
    if (openai) {
      try {
        const response = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: `You are an AI assistant explaining tool results to users. Be clear, helpful, and concise. Focus on the key information and present it in a user-friendly way.`
            },
            {
              role: 'user',
              content: `The ${toolName} tool completed and returned: ${JSON.stringify(toolOutput, null, 2)}

Please explain this result to the user in a natural, helpful way. If it's a calculation, show the result clearly. If it's web browsing, summarize the key findings.`
            }
          ],
          temperature: 0.7,
          max_tokens: 300
        })

        return response.choices[0].message.content || this.getDefaultToolResult(toolName, toolOutput)
      } catch (error) {
        console.error('Error generating tool result explanation:', error)
      }
    }

    return this.getDefaultToolResult(toolName, toolOutput)
  }

  private static getDefaultToolResult(toolName: string, toolOutput: any): string {
    if (toolName === 'calculator.compute') {
      return `The calculation result is: **${toolOutput.result}**\n\nExpression: ${toolOutput.expression}`
    }
    
    if (toolName === 'web.browse') {
      return `I've finished browsing **${toolOutput.url}**.\n\n**${toolOutput.title}**\n\n${toolOutput.summary}\n\nProcessing took ${toolOutput.processingTime?.toFixed(1) || 'N/A'} seconds.`
    }

    return `Tool ${toolName} completed successfully with the following result:\n\n${JSON.stringify(toolOutput, null, 2)}`
  }
}