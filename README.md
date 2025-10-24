# AI Orchestration System — Upgraded

This workspace contains an upgraded AI orchestration system with advanced LLM reasoning and a modern streaming frontend.

Quick start

- Install dependencies: npm install
- Run development server: npm run dev
  - If port 3000 is in use, Next.js will try the next available port (e.g. 3001).
- Run the worker (if you're using the worker queue): npm run worker:dev
- Run TypeScript type-check: npm run type-check

Key features implemented

- LLM reasoning engine with structured JSON outputs (GPT-4 family)
- Streaming chat frontend with TailwindCSS + shadcn/ui and framer-motion animations
- Dark/light theme with next-themes
- Supabase realtime fallback for async tool progress
- BullMQ + Redis for asynchronous tool execution

Where to test

- Open the app in a browser at http://localhost:3001 (or the port printed by Next.js)
- The main API endpoint for reasoning is POST /api/brain

Notes

- If you see TypeScript errors referencing `@tailwind` or `@apply` in CSS files, those are style-lint/type-checker warnings from editors that don't run PostCSS/Tailwind — they do not prevent Next.js from compiling when Tailwind is configured correctly.
- If you run into a missing types error for Node, ensure dev dependencies are installed: `npm install`.

Contact / debugging

- If anything fails to compile or run, run `npm run type-check` and paste the output here so I can help further.
# AI Orchestration System

A lightweight distributed AI orchestration system built with Next.js, Supabase, BullMQ, and Redis. The system provides a `/api/brain` route that performs reasoning, uses both inline and async tools, and streams real-time NDJSON events back to clients.

## 🏗️ Architecture

- **Vercel App (Next.js)**: Main API with streaming endpoint
- **Render Worker**: Async tool processing service
- **Supabase**: Database and real-time event streaming
- **Redis**: Job queue management
- **OpenAI**: LLM reasoning (with mock fallback)

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- Redis instance
- Supabase project
- OpenAI API key (optional)

### 1. Environment Setup

Copy the environment template:

```bash
cp .env.example .env.local
```

Fill in your credentials:

```env
# Supabase Configuration
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Redis Configuration  
REDIS_URL=redis://localhost:6379

# OpenAI Configuration (optional)
OPENAI_API_KEY=sk-your-openai-key

# Node Environment
NODE_ENV=development
```

### 2. Database Setup

Run the SQL schema in your Supabase SQL editor:

```sql
-- Copy and run the contents of supabase-schema.sql
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Start Local Development

Terminal 1 - Next.js API:
```bash
npm run dev
```

Terminal 2 - Worker Service:
```bash
npm run worker:dev
```

### 5. Test the API

```bash
curl -X POST http://localhost:3000/api/brain \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Calculate 15 * 7 + 3",
    "workspaceId": "11111111-1111-1111-1111-111111111111",
    "threadId": "22222222-2222-2222-2222-222222222222"
  }'
```

## 📡 API Reference

### POST /api/brain

Processes messages with AI reasoning and tool execution.

**Request Body:**
```json
{
  "message": "Your message here",
  "workspaceId": "uuid",
  "threadId": "uuid"
}
```

**Response:** NDJSON stream with events:

```jsonl
{"event":"thinking","detail":"Analyzing your message..."}
{"event":"tool_call","tool":"calculator.compute","input":{"expression":"15 * 7 + 3"}}
{"event":"tool_result","tool":"calculator.compute","output":{"result":108,"expression":"15 * 7 + 3"}}
{"event":"say","content":"The calculation result is: 108"}
{"event":"final","content":"Processing complete"}
```

## 🛠️ Available Tools

### 1. Calculator (Inline)
- **Name**: `calculator.compute`
- **Mode**: Inline execution
- **Purpose**: Safe mathematical expression evaluation

**Example:**
```json
{
  "message": "What is 25 * 4 + 10?",
  "workspaceId": "uuid",
  "threadId": "uuid"
}
```

### 2. Web Browse (Async)
- **Name**: `web.browse`
- **Mode**: Async execution (6-10 minutes simulated)
- **Purpose**: Website content extraction and analysis

**Example:**
```json
{
  "message": "Browse https://example.com and summarize the content",
  "workspaceId": "uuid",
  "threadId": "uuid"
}
```

## 🔄 Event Stream Types

| Event | Description | Fields |
|-------|-------------|--------|
| `thinking` | AI reasoning progress | `detail` |
| `tool_call` | Tool execution started | `tool`, `input` |
| `tool_progress` | Async tool progress | `percent`, `message` |
| `tool_result` | Tool execution completed | `tool`, `output` |
| `say` | AI response to user | `content` |
| `final` | Processing completed | `content` |
| `error` | Error occurred | `error` |

## 🏭 Production Deployment

### Vercel (Next.js API)

1. Connect your repository to Vercel
2. Add environment variables in Vercel dashboard
3. Deploy automatically on push to main

**Required Environment Variables:**
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `REDIS_URL`
- `OPENAI_API_KEY` (optional)

### Render (Worker Service)

1. Create a new Web Service on Render
2. Connect your repository
3. Set build command: `npm install`
4. Set start command: `npm run worker`
5. Add environment variables

**Required Environment Variables:**
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `REDIS_URL`

### Redis Setup

**Option 1: Redis Cloud**
1. Create account at redis.com
2. Create new database
3. Copy connection URL to `REDIS_URL`

**Option 2: Railway/Upstash**
1. Create Redis instance
2. Copy connection details

## 🔧 Configuration

### Queue Configuration

Located in `src/lib/queue.ts`:

```typescript
// Adjust concurrency and retry settings
const queueOptions = {
  defaultJobOptions: {
    removeOnComplete: 50,
    removeOnFail: 20,
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 }
  }
}
```

### Worker Configuration

Located in `worker/index.ts`:

```typescript
// Adjust worker concurrency
const workerOptions = {
  concurrency: 5, // Process 5 jobs simultaneously
}
```

## 📊 Monitoring

### Queue Dashboard

Access BullMQ dashboard (if enabled):
```bash
# Add bull-board for queue monitoring
npm install @bull-board/api @bull-board/hapi
```

### Health Checks

Check Redis connection:
```bash
curl http://localhost:3000/api/health/redis
```

Check queue status:
```bash
curl http://localhost:3000/api/health/queue
```

## 🧪 Testing

### Unit Tests

```bash
npm test
```

### Manual Testing

Use the provided example client:

```bash
node examples/test-client.js
```

### Load Testing

```bash
# Install artillery
npm install -g artillery

# Run load test
artillery run examples/load-test.yml
```

## 🐛 Troubleshooting

### Common Issues

**1. Redis Connection Failed**
- Check Redis URL format
- Verify Redis instance is running
- Check firewall/network settings

**2. Supabase RLS Errors**
- Verify service role key has bypass RLS
- Check table policies in Supabase dashboard

**3. Worker Not Processing Jobs**
- Check Redis connection in worker logs
- Verify queue name matches
- Check worker error logs

**4. NDJSON Stream Interrupted**
- Check network stability
- Verify client timeout settings
- Check server memory usage

### Debug Mode

Enable detailed logging:

```env
NODE_ENV=development
DEBUG=bullmq:*
```

### Log Analysis

Worker logs show:
- Job processing status
- Error details
- Performance metrics

API logs show:
- Request processing
- Tool execution times
- Stream event details

## 📚 API Examples

### JavaScript Client

```javascript
async function sendMessage(message, workspaceId, threadId) {
  const response = await fetch('/api/brain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, workspaceId, threadId })
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    const chunk = decoder.decode(value);
    const lines = chunk.split('\n').filter(Boolean);
    
    for (const line of lines) {
      try {
        const event = JSON.parse(line);
        console.log('Event:', event);
      } catch (e) {
        console.log('Raw:', line);
      }
    }
  }
}
```

### Python Client

```python
import requests
import json

def send_message(message, workspace_id, thread_id):
    response = requests.post(
        'http://localhost:3000/api/brain',
        json={
            'message': message,
            'workspaceId': workspace_id,
            'threadId': thread_id
        },
        stream=True
    )
    
    for line in response.iter_lines():
        if line:
            try:
                event = json.loads(line.decode('utf-8'))
                print(f"Event: {event}")
            except json.JSONDecodeError:
                print(f"Raw: {line.decode('utf-8')}")
```

## 🔐 Security

### Environment Variables
- Never commit `.env.local` to version control
- Use different credentials for development/production
- Rotate API keys regularly

### Supabase Security
- Enable Row Level Security (RLS)
- Use service role key only in server environments
- Configure proper CORS settings

### Input Validation
- All inputs are validated with Zod schemas
- Math expressions are safely evaluated
- URLs are validated before processing

## 📈 Performance

### Optimization Tips

1. **Redis Connection Pooling**: Configure connection limits
2. **Supabase Connection**: Use connection pooling
3. **Worker Scaling**: Increase concurrency for high load
4. **Job Cleanup**: Regular cleanup of completed jobs

### Scaling Considerations

- **Horizontal Scaling**: Deploy multiple worker instances
- **Database Scaling**: Use Supabase read replicas
- **Redis Scaling**: Use Redis Cluster for high availability
- **CDN**: Use Vercel Edge Functions for global distribution

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details.

---

For more information or support, please open an issue in the repository.