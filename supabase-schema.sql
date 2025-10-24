-- AI Orchestration System Database Schema
-- Run this SQL in your Supabase SQL editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Workspaces table
CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Threads table
CREATE TABLE IF NOT EXISTS threads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Messages table
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  thread_id UUID REFERENCES threads(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK (author IN ('user', 'assistant')),
  content TEXT NOT NULL,
  meta JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Tool events table
CREATE TABLE IF NOT EXISTS tool_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  thread_id UUID REFERENCES threads(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('tool_progress', 'tool_result', 'tool_call')),
  payload JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_threads_workspace_id ON threads(workspace_id);
CREATE INDEX IF NOT EXISTS idx_messages_thread_id ON messages(thread_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages(created_at);
CREATE INDEX IF NOT EXISTS idx_tool_events_thread_id ON tool_events(thread_id);
CREATE INDEX IF NOT EXISTS idx_tool_events_created_at ON tool_events(created_at);

-- Row Level Security (RLS) policies
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE tool_events ENABLE ROW LEVEL SECURITY;

-- Basic policies (adjust based on your auth requirements)
-- For now, allow all operations for authenticated users
CREATE POLICY "Allow all operations for authenticated users" ON workspaces FOR ALL USING (true);
CREATE POLICY "Allow all operations for authenticated users" ON threads FOR ALL USING (true);
CREATE POLICY "Allow all operations for authenticated users" ON messages FOR ALL USING (true);
CREATE POLICY "Allow all operations for authenticated users" ON tool_events FOR ALL USING (true);

-- Realtime subscriptions
ALTER PUBLICATION supabase_realtime ADD TABLE tool_events;

-- Sample data for testing
INSERT INTO workspaces (id, name) VALUES 
  ('11111111-1111-1111-1111-111111111111', 'Default Workspace')
ON CONFLICT (id) DO NOTHING;

INSERT INTO threads (id, workspace_id, title) VALUES 
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Test Thread')
ON CONFLICT (id) DO NOTHING;