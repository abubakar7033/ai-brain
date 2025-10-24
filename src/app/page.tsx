'use client'

import { useState, useRef, useEffect, forwardRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useTheme } from 'next-themes'
import { Send, Sun, Moon, Brain, Calculator, Globe, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ScrollArea } from '@/components/ui/scroll-area'
import { supabase } from '@/lib/supabaseClient'
import { cn } from '@/lib/utils'

// Types for messages and events
interface ChatMessage {
  id: string
  type: 'user' | 'assistant' | 'thinking' | 'tool' | 'error'
  content: string
  timestamp: Date
  tool?: string
  progress?: number
  isComplete?: boolean
}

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

const WORKSPACE_ID = '11111111-1111-1111-1111-111111111111'
const THREAD_ID = '22222222-2222-2222-2222-222222222222'

export default function ChatPage() {
  const { theme, setTheme } = useTheme()
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      type: 'assistant',
      content: 'Hello! I\'m your AI assistant. I can help you with calculations, web research, and answer questions. What would you like to explore today?',
      timestamp: new Date(),
      isComplete: true
    }
  ])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentThinkingId, setCurrentThinkingId] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Add message to chat
  const addMessage = (message: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    const newMessage: ChatMessage = {
      ...message,
      id: Date.now().toString(),
      timestamp: new Date()
    }
    setMessages(prev => [...prev, newMessage])
    return newMessage.id
  }

  // Update existing message
  const updateMessage = (id: string, updates: Partial<ChatMessage>) => {
    setMessages(prev => prev.map(msg => 
      msg.id === id ? { ...msg, ...updates } : msg
    ))
  }

  // Send message to AI brain
  const sendMessage = async (message: string) => {
    if (!message.trim() || isLoading) return

    setIsLoading(true)
    setInput('')

    // Add user message
    addMessage({
      type: 'user',
      content: message,
      isComplete: true
    })

    try {
      // Create abort controller for this request
      abortControllerRef.current = new AbortController()

      const response = await fetch('/api/brain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          workspaceId: WORKSPACE_ID,
          threadId: THREAD_ID
        }),
        signal: abortControllerRef.current.signal
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`)
      }

      if (!response.body) {
        throw new Error('No response body received')
      }

      // Process streaming response
      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      while (true) {
        const { done, value } = await reader.read()
        
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        const lines = chunk.split('\n').filter(Boolean)

        for (const line of lines) {
          try {
            const event: StreamEvent = JSON.parse(line)
            handleStreamEvent(event)
          } catch (error) {
            console.warn('Invalid JSON in stream:', line)
          }
        }
      }

    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        console.log('Request aborted')
      } else {
        console.error('Error sending message:', error)
        addMessage({
          type: 'error',
          content: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
          isComplete: true
        })
      }
    } finally {
      setIsLoading(false)
      setCurrentThinkingId(null)
      abortControllerRef.current = null
    }
  }

  // Handle streaming events
  const handleStreamEvent = (event: StreamEvent) => {
    switch (event.event) {
      case 'thinking':
        if (currentThinkingId) {
          updateMessage(currentThinkingId, { content: event.detail || 'Thinking...' })
        } else {
          const id = addMessage({
            type: 'thinking',
            content: event.detail || 'Thinking...',
            isComplete: false
          })
          setCurrentThinkingId(id)
        }
        break

      case 'tool_call':
        if (currentThinkingId) {
          updateMessage(currentThinkingId, { isComplete: true })
          setCurrentThinkingId(null)
        }
        addMessage({
          type: 'tool',
          content: `Using ${event.tool} tool...`,
          tool: event.tool,
          progress: 0,
          isComplete: false
        })
        break

      case 'tool_progress':
        setMessages(prev => prev.map(msg => {
          if (msg.type === 'tool' && !msg.isComplete) {
            return {
              ...msg,
              content: event.message || 'Processing...',
              progress: event.percent || 0
            }
          }
          return msg
        }))
        break

      case 'tool_result':
        setMessages(prev => prev.map(msg => {
          if (msg.type === 'tool' && !msg.isComplete) {
            return {
              ...msg,
              content: `${msg.tool} completed successfully`,
              progress: 100,
              isComplete: true
            }
          }
          return msg
        }))
        break

      case 'say':
        if (currentThinkingId) {
          updateMessage(currentThinkingId, { isComplete: true })
          setCurrentThinkingId(null)
        }
        addMessage({
          type: 'assistant',
          content: event.content || '',
          isComplete: true
        })
        break

      case 'error':
        if (currentThinkingId) {
          updateMessage(currentThinkingId, { isComplete: true })
          setCurrentThinkingId(null)
        }
        addMessage({
          type: 'error',
          content: event.error || 'An error occurred',
          isComplete: true
        })
        break

      case 'final':
        if (currentThinkingId) {
          updateMessage(currentThinkingId, { isComplete: true })
          setCurrentThinkingId(null)
        }
        break
    }
  }

  // Quick action buttons
  const quickActions = [
    {
      icon: Calculator,
      label: 'Calculate',
      message: 'Calculate 15 * 7 + 3'
    },
    {
      icon: Globe,
      label: 'Browse Web',
      message: 'Browse https://example.com and give me a summary'
    },
    {
      icon: Brain,
      label: 'Ask Question',
      message: 'What can you help me with?'
    }
  ]

  return (
    <div className="min-h-screen flex flex-col bg-background transition-colors duration-300">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur supports-[backdrop-filter]:bg-card/50">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center space-x-3">
            <motion.div
              initial={{ rotate: 0 }}
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-blue-600 flex items-center justify-center"
            >
              <Brain className="h-4 w-4 text-white" />
            </motion.div>
            <div>
              <h1 className="text-xl font-bold">AI Orchestration</h1>
              <p className="text-sm text-muted-foreground">Intelligent reasoning with tools</p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <Sun className="h-4 w-4" />
              <Switch
                checked={theme === 'dark'}
                onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
              />
              <Moon className="h-4 w-4" />
            </div>
          </div>
        </div>
      </header>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full">
        <ScrollArea className="flex-1 px-4 py-6">
          <div className="space-y-6">
            <AnimatePresence mode="popLayout">
              {messages.map((message) => (
                <MessageComponent key={message.id} message={message} />
              ))}
            </AnimatePresence>
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Quick Actions */}
        {messages.length === 1 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="px-4 py-4"
          >
            <p className="text-sm text-muted-foreground mb-3 text-center">Quick actions to get started:</p>
            <div className="flex gap-2 justify-center flex-wrap">
              {quickActions.map((action, index) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  onClick={() => sendMessage(action.message)}
                  disabled={isLoading}
                  className="flex items-center gap-2"
                >
                  <action.icon className="h-4 w-4" />
                  {action.label}
                </Button>
              ))}
            </div>
          </motion.div>
        )}

        {/* Input Area */}
        <div className="border-t border-border bg-card/50 backdrop-blur supports-[backdrop-filter]:bg-card/50 p-4">
          <div className="flex gap-2 max-w-4xl mx-auto">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask me anything or request a calculation..."
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  sendMessage(input)
                }
              }}
              disabled={isLoading}
              className="flex-1"
            />
            <Button 
              onClick={() => sendMessage(input)}
              disabled={isLoading || !input.trim()}
              size="icon"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Message Component
const MessageComponent = forwardRef<HTMLDivElement, { message: ChatMessage }>(({ message }, ref) => {
  const [isClient, setIsClient] = useState(false)

  useEffect(() => {
    setIsClient(true)
  }, [])

  const getMessageIcon = () => {
    switch (message.type) {
      case 'user':
        return <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-medium">U</div>
      case 'assistant':
        return <Brain className="h-8 w-8 p-1.5 rounded-full bg-gradient-to-br from-primary to-blue-600 text-white" />
      case 'thinking':
        return <Loader2 className="h-8 w-8 p-1.5 rounded-full bg-yellow-500 text-white animate-spin" />
      case 'tool':
        const ToolIcon = message.tool === 'calculator.compute' ? Calculator : Globe
        return <ToolIcon className="h-8 w-8 p-1.5 rounded-full bg-blue-500 text-white" />
      case 'error':
        return <div className="h-8 w-8 rounded-full bg-red-500 text-white flex items-center justify-center text-sm">!</div>
      default:
        return <Brain className="h-8 w-8 p-1.5 rounded-full bg-muted text-muted-foreground" />
    }
  }

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className={cn(
        "flex gap-3 group",
        message.type === 'user' ? "flex-row-reverse" : "flex-row"
      )}
    >
      <div className="flex-shrink-0">
        {getMessageIcon()}
      </div>
      
      <div className={cn(
        "flex flex-col gap-1 max-w-[70%]",
        message.type === 'user' ? "items-end" : "items-start"
      )}>
        <div className={cn(
          "px-4 py-3 rounded-2xl shadow-sm",
          message.type === 'user' 
            ? "bg-primary text-primary-foreground" 
            : message.type === 'error'
            ? "bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
            : message.type === 'thinking'
            ? "bg-yellow-50 dark:bg-yellow-950 text-yellow-700 dark:text-yellow-300 border border-yellow-200 dark:border-yellow-800"
            : message.type === 'tool'
            ? "bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
            : "bg-muted text-muted-foreground"
        )}>
          <div className="prose prose-sm max-w-none dark:prose-invert">
            {message.content}
          </div>
          
          {/* Progress bar for tool messages */}
          {message.type === 'tool' && message.progress !== undefined && !message.isComplete && (
            <div className="mt-3">
              <div className="flex justify-between text-xs mb-1">
                <span>Progress</span>
                <span>{message.progress}%</span>
              </div>
              <div className="progress-bar">
                <motion.div 
                  className="progress-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${message.progress}%` }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                />
              </div>
            </div>
          )}
          
          {/* Typing indicator for thinking messages */}
          {message.type === 'thinking' && !message.isComplete && (
            <div className="typing-indicator mt-2">
              <div className="typing-dot" style={{ animationDelay: '0ms' }} />
              <div className="typing-dot" style={{ animationDelay: '150ms' }} />
              <div className="typing-dot" style={{ animationDelay: '300ms' }} />
            </div>
          )}
        </div>
        
        <div className="text-xs text-muted-foreground px-1">
          {isClient ? message.timestamp.toLocaleTimeString() : '--:--:--'}
        </div>
      </div>
    </motion.div>
  )
})

MessageComponent.displayName = 'MessageComponent'