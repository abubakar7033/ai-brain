import { z } from 'zod'

// Tool execution modes
export type ToolMode = 'inline' | 'async'

// Base tool interface
export interface Tool {
  name: string
  description: string
  mode: ToolMode
  inputSchema: z.ZodSchema
  outputSchema: z.ZodSchema
  execute?: (input: any) => Promise<any> | any // For inline tools
}

// Tool registry
export const TOOLS: Record<string, Tool> = {
  'calculator.compute': {
    name: 'calculator.compute',
    description: 'Safely evaluates mathematical expressions and returns the result',
    mode: 'inline',
    inputSchema: z.object({
      expression: z.string().describe('Mathematical expression to evaluate (e.g., "2 + 2 * 3")')
    }),
    outputSchema: z.object({
      result: z.number().describe('The calculated result'),
      expression: z.string().describe('The original expression')
    }),
    execute: async (input: { expression: string }) => {
      return evaluateExpression(input.expression)
    }
  },

  'web.browse': {
    name: 'web.browse',
    description: 'Simulates browsing a website and extracting content (6-10 minute async operation)',
    mode: 'async',
    inputSchema: z.object({
      url: z.string().url().describe('URL to browse'),
      extractType: z.enum(['summary', 'content', 'metadata']).default('summary').describe('Type of content to extract')
    }),
    outputSchema: z.object({
      url: z.string().describe('The browsed URL'),
      title: z.string().describe('Page title'),
      summary: z.string().describe('Content summary'),
      extractedData: z.record(z.any()).describe('Additional extracted data'),
      processingTime: z.number().describe('Time taken to process in seconds')
    })
    // Note: No execute function for async tools - handled by worker
  }
}

// Calculator implementation - safe math evaluation
function evaluateExpression(expression: string): { result: number; expression: string } {
  try {
    // Remove whitespace and validate characters
    const cleanExpression = expression.replace(/\s/g, '')
    
    // Only allow numbers, basic operators, parentheses, and decimal points
    const allowedChars = /^[0-9+\-*/().\s]+$/
    if (!allowedChars.test(cleanExpression)) {
      throw new Error('Invalid characters in expression')
    }

    // Prevent potential code injection by using a safer evaluation method
    const result = Function(`"use strict"; return (${cleanExpression})`)()
    
    if (typeof result !== 'number' || !isFinite(result)) {
      throw new Error('Expression did not evaluate to a valid number')
    }

    return {
      result,
      expression
    }
  } catch (error) {
    throw new Error(`Failed to evaluate expression "${expression}": ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

// Tool validation and execution helpers
export class ToolRegistry {
  static getAllTools(): Tool[] {
    return Object.values(TOOLS)
  }

  static getTool(name: string): Tool | undefined {
    return TOOLS[name]
  }

  static validateToolInput(toolName: string, input: any): any {
    const tool = this.getTool(toolName)
    if (!tool) {
      throw new Error(`Tool "${toolName}" not found`)
    }

    try {
      return tool.inputSchema.parse(input)
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new Error(`Invalid input for tool "${toolName}": ${error.errors.map(e => e.message).join(', ')}`)
      }
      throw error
    }
  }

  static async executeInlineTool(toolName: string, input: any): Promise<any> {
    const tool = this.getTool(toolName)
    if (!tool) {
      throw new Error(`Tool "${toolName}" not found`)
    }

    if (tool.mode !== 'inline') {
      throw new Error(`Tool "${toolName}" is not an inline tool`)
    }

    if (!tool.execute) {
      throw new Error(`Tool "${toolName}" has no execute function`)
    }

    const validatedInput = this.validateToolInput(toolName, input)
    const result = await tool.execute(validatedInput)

    try {
      return tool.outputSchema.parse(result)
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new Error(`Tool "${toolName}" returned invalid output: ${error.errors.map(e => e.message).join(', ')}`)
      }
      throw error
    }
  }

  static isAsyncTool(toolName: string): boolean {
    const tool = this.getTool(toolName)
    return tool?.mode === 'async' || false
  }

  static getToolDescription(toolName: string): string {
    const tool = this.getTool(toolName)
    if (!tool) return `Unknown tool: ${toolName}`
    
    return `${tool.name}: ${tool.description} (${tool.mode} execution)`
  }

  static getToolsForLLM(): string {
    return Object.values(TOOLS).map(tool => {
      const inputSchemaStr = JSON.stringify(tool.inputSchema._def, null, 2)
      
      return `Tool: ${tool.name}
Description: ${tool.description}
Mode: ${tool.mode}
Input Schema: ${inputSchemaStr}`
    }).join('\n\n')
  }
}