#!/usr/bin/env node

/**
 * Test client for the AI Orchestration System
 * 
 * This script demonstrates how to interact with the /api/brain endpoint
 * and handle NDJSON streaming responses.
 */

const { Readable } = require('stream')

// Configuration
const API_BASE_URL = process.env.API_URL || 'http://localhost:3000'
const WORKSPACE_ID = '11111111-1111-1111-1111-111111111111'
const THREAD_ID = '22222222-2222-2222-2222-222222222222'

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
}

/**
 * Send a message to the AI brain and handle streaming response
 */
async function sendMessage(message) {
  console.log(`${colors.bright}${colors.blue}🧠 Sending message:${colors.reset} "${message}"`)
  console.log(`${colors.cyan}📡 Connecting to ${API_BASE_URL}/api/brain${colors.reset}\n`)

  try {
    const response = await fetch(`${API_BASE_URL}/api/brain`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message,
        workspaceId: WORKSPACE_ID,
        threadId: THREAD_ID
      })
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    if (!response.body) {
      throw new Error('No response body received')
    }

    // Handle NDJSON streaming
    const reader = response.body.getReader()
    const decoder = new TextDecoder()

    console.log(`${colors.green}✅ Connected! Streaming events:${colors.reset}\n`)

    while (true) {
      const { done, value } = await reader.read()
      
      if (done) {
        console.log(`\n${colors.yellow}📋 Stream completed${colors.reset}\n`)
        break
      }

      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n').filter(Boolean)

      for (const line of lines) {
        try {
          const event = JSON.parse(line)
          handleEvent(event)
        } catch (error) {
          console.log(`${colors.red}⚠️  Invalid JSON:${colors.reset} ${line}`)
        }
      }
    }

  } catch (error) {
    console.error(`${colors.red}❌ Error:${colors.reset} ${error.message}`)
    process.exit(1)
  }
}

/**
 * Handle different types of events from the stream
 */
function handleEvent(event) {
  const timestamp = new Date().toLocaleTimeString()
  
  switch (event.event) {
    case 'thinking':
      console.log(`${colors.yellow}🤔 [${timestamp}] Thinking:${colors.reset} ${event.detail}`)
      break
      
    case 'tool_call':
      console.log(`${colors.magenta}🛠️  [${timestamp}] Tool Call:${colors.reset} ${event.tool}`)
      console.log(`   ${colors.cyan}Input:${colors.reset} ${JSON.stringify(event.input, null, 2)}`)
      break
      
    case 'tool_progress':
      const progressBar = createProgressBar(event.percent || 0)
      console.log(`${colors.blue}⏳ [${timestamp}] Progress:${colors.reset} ${progressBar} ${event.percent}% - ${event.message}`)
      break
      
    case 'tool_result':
      console.log(`${colors.green}✅ [${timestamp}] Tool Result:${colors.reset} ${event.tool}`)
      console.log(`   ${colors.cyan}Output:${colors.reset} ${JSON.stringify(event.output, null, 2)}`)
      break
      
    case 'say':
      console.log(`${colors.bright}${colors.green}💬 [${timestamp}] AI Response:${colors.reset} ${event.content}`)
      break
      
    case 'final':
      console.log(`${colors.bright}${colors.green}🎯 [${timestamp}] Final:${colors.reset} ${event.content}`)
      break
      
    case 'error':
      console.log(`${colors.red}❌ [${timestamp}] Error:${colors.reset} ${event.error}`)
      break
      
    default:
      console.log(`${colors.cyan}📦 [${timestamp}] Unknown Event:${colors.reset} ${JSON.stringify(event)}`)
  }
}

/**
 * Create a visual progress bar
 */
function createProgressBar(percent, width = 20) {
  const filled = Math.round((percent / 100) * width)
  const empty = width - filled
  return `[${'█'.repeat(filled)}${' '.repeat(empty)}]`
}

/**
 * Test scenarios
 */
const testScenarios = [
  {
    name: 'Calculator Test',
    message: 'Calculate 15 * 7 + 3 - 2'
  },
  {
    name: 'Web Browse Test',
    message: 'Browse https://example.com and give me a summary'
  },
  {
    name: 'Complex Math',
    message: 'What is the result of (25 + 15) * 2 / 4?'
  },
  {
    name: 'Website Analysis',
    message: 'Please browse https://github.com and analyze the content'
  },
  {
    name: 'General Question',
    message: 'Hello! How are you doing today?'
  }
]

/**
 * Main execution
 */
async function main() {
  console.log(`${colors.bright}${colors.blue}🚀 AI Orchestration System Test Client${colors.reset}\n`)
  
  const args = process.argv.slice(2)
  
  if (args.length === 0) {
    // Interactive mode
    console.log('Available test scenarios:')
    testScenarios.forEach((scenario, index) => {
      console.log(`  ${index + 1}. ${colors.cyan}${scenario.name}${colors.reset}: "${scenario.message}"`)
    })
    
    console.log(`\nUsage:`)
    console.log(`  ${colors.yellow}node test-client.js <scenario_number>${colors.reset}`)
    console.log(`  ${colors.yellow}node test-client.js "Your custom message"${colors.reset}`)
    console.log(`\nExample:`)
    console.log(`  ${colors.green}node test-client.js 1${colors.reset}`)
    console.log(`  ${colors.green}node test-client.js "Calculate 10 + 5"${colors.reset}\n`)
    return
  }
  
  let message
  const input = args[0]
  
  // Check if input is a scenario number
  const scenarioIndex = parseInt(input) - 1
  if (!isNaN(scenarioIndex) && testScenarios[scenarioIndex]) {
    const scenario = testScenarios[scenarioIndex]
    console.log(`${colors.cyan}🎬 Running scenario: ${scenario.name}${colors.reset}`)
    message = scenario.message
  } else {
    // Use input as custom message
    message = input
  }
  
  console.log(`${colors.yellow}📝 Test Configuration:${colors.reset}`)
  console.log(`   API URL: ${API_BASE_URL}`)
  console.log(`   Workspace ID: ${WORKSPACE_ID}`)
  console.log(`   Thread ID: ${THREAD_ID}\n`)
  
  await sendMessage(message)
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log(`\n${colors.yellow}👋 Shutting down gracefully...${colors.reset}`)
  process.exit(0)
})

// Check if fetch is available (Node 18+)
if (typeof fetch === 'undefined') {
  console.error(`${colors.red}❌ Error: fetch is not available. Please use Node.js 18+ or install node-fetch${colors.reset}`)
  process.exit(1)
}

// Run the main function
main().catch(error => {
  console.error(`${colors.red}💥 Unexpected error:${colors.reset} ${error.message}`)
  process.exit(1)
})