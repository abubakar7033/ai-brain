#!/usr/bin/env python3

"""
Python test client for the AI Orchestration System

This script demonstrates how to interact with the /api/brain endpoint
from Python using the requests library with streaming support.
"""

import json
import sys
import time
import requests
from typing import Dict, Any, Iterator

# Configuration
API_BASE_URL = "http://localhost:3000"
WORKSPACE_ID = "11111111-1111-1111-1111-111111111111"
THREAD_ID = "22222222-2222-2222-2222-222222222222"

# ANSI color codes for terminal output
class Colors:
    RESET = '\033[0m'
    BOLD = '\033[1m'
    RED = '\033[31m'
    GREEN = '\033[32m'
    YELLOW = '\033[33m'
    BLUE = '\033[34m'
    MAGENTA = '\033[35m'
    CYAN = '\033[36m'

def create_progress_bar(percent: int, width: int = 20) -> str:
    """Create a visual progress bar"""
    filled = int((percent / 100) * width)
    empty = width - filled
    return f"[{'█' * filled}{' ' * empty}]"

def handle_event(event: Dict[str, Any]) -> None:
    """Handle different types of events from the stream"""
    timestamp = time.strftime("%H:%M:%S")
    event_type = event.get('event', 'unknown')
    
    if event_type == 'thinking':
        print(f"{Colors.YELLOW}🤔 [{timestamp}] Thinking:{Colors.RESET} {event.get('detail', '')}")
    
    elif event_type == 'tool_call':
        print(f"{Colors.MAGENTA}🛠️  [{timestamp}] Tool Call:{Colors.RESET} {event.get('tool', '')}")
        if 'input' in event:
            print(f"   {Colors.CYAN}Input:{Colors.RESET} {json.dumps(event['input'], indent=2)}")
    
    elif event_type == 'tool_progress':
        percent = event.get('percent', 0)
        message = event.get('message', '')
        progress_bar = create_progress_bar(percent)
        print(f"{Colors.BLUE}⏳ [{timestamp}] Progress:{Colors.RESET} {progress_bar} {percent}% - {message}")
    
    elif event_type == 'tool_result':
        print(f"{Colors.GREEN}✅ [{timestamp}] Tool Result:{Colors.RESET} {event.get('tool', '')}")
        if 'output' in event:
            print(f"   {Colors.CYAN}Output:{Colors.RESET} {json.dumps(event['output'], indent=2)}")
    
    elif event_type == 'say':
        print(f"{Colors.BOLD}{Colors.GREEN}💬 [{timestamp}] AI Response:{Colors.RESET} {event.get('content', '')}")
    
    elif event_type == 'final':
        print(f"{Colors.BOLD}{Colors.GREEN}🎯 [{timestamp}] Final:{Colors.RESET} {event.get('content', '')}")
    
    elif event_type == 'error':
        print(f"{Colors.RED}❌ [{timestamp}] Error:{Colors.RESET} {event.get('error', '')}")
    
    else:
        print(f"{Colors.CYAN}📦 [{timestamp}] Unknown Event:{Colors.RESET} {json.dumps(event)}")

def stream_events(response: requests.Response) -> Iterator[Dict[str, Any]]:
    """Parse NDJSON stream and yield events"""
    for line in response.iter_lines(decode_unicode=True):
        if line.strip():
            try:
                event = json.loads(line)
                yield event
            except json.JSONDecodeError:
                print(f"{Colors.RED}⚠️  Invalid JSON:{Colors.RESET} {line}")

def send_message(message: str, api_url: str = None) -> None:
    """Send a message to the AI brain and handle streaming response"""
    url = f"{api_url or API_BASE_URL}/api/brain"
    
    print(f"{Colors.BOLD}{Colors.BLUE}🧠 Sending message:{Colors.RESET} \"{message}\"")
    print(f"{Colors.CYAN}📡 Connecting to {url}{Colors.RESET}\n")
    
    payload = {
        "message": message,
        "workspaceId": WORKSPACE_ID,
        "threadId": THREAD_ID
    }
    
    try:
        response = requests.post(
            url,
            json=payload,
            headers={'Content-Type': 'application/json'},
            stream=True,
            timeout=30
        )
        
        response.raise_for_status()
        
        print(f"{Colors.GREEN}✅ Connected! Streaming events:{Colors.RESET}\n")
        
        for event in stream_events(response):
            handle_event(event)
        
        print(f"\n{Colors.YELLOW}📋 Stream completed{Colors.RESET}\n")
        
    except requests.exceptions.RequestException as e:
        print(f"{Colors.RED}❌ Request Error:{Colors.RESET} {e}")
        sys.exit(1)
    except KeyboardInterrupt:
        print(f"\n{Colors.YELLOW}👋 Interrupted by user{Colors.RESET}")
        sys.exit(0)
    except Exception as e:
        print(f"{Colors.RED}💥 Unexpected error:{Colors.RESET} {e}")
        sys.exit(1)

def main():
    """Main execution function"""
    print(f"{Colors.BOLD}{Colors.BLUE}🚀 AI Orchestration System Python Client{Colors.RESET}\n")
    
    # Test scenarios
    test_scenarios = [
        ("Calculator Test", "Calculate 15 * 7 + 3 - 2"),
        ("Web Browse Test", "Browse https://example.com and give me a summary"),
        ("Complex Math", "What is the result of (25 + 15) * 2 / 4?"),
        ("Website Analysis", "Please browse https://github.com and analyze the content"),
        ("General Question", "Hello! How are you doing today?")
    ]
    
    if len(sys.argv) < 2:
        # Interactive mode
        print("Available test scenarios:")
        for i, (name, message) in enumerate(test_scenarios, 1):
            print(f"  {i}. {Colors.CYAN}{name}{Colors.RESET}: \"{message}\"")
        
        print(f"\nUsage:")
        print(f"  {Colors.YELLOW}python test-client.py <scenario_number>{Colors.RESET}")
        print(f"  {Colors.YELLOW}python test-client.py \"Your custom message\"{Colors.RESET}")
        print(f"\nExample:")
        print(f"  {Colors.GREEN}python test-client.py 1{Colors.RESET}")
        print(f"  {Colors.GREEN}python test-client.py \"Calculate 10 + 5\"{Colors.RESET}\n")
        return
    
    input_arg = sys.argv[1]
    
    # Check if input is a scenario number
    try:
        scenario_index = int(input_arg) - 1
        if 0 <= scenario_index < len(test_scenarios):
            scenario_name, message = test_scenarios[scenario_index]
            print(f"{Colors.CYAN}🎬 Running scenario: {scenario_name}{Colors.RESET}")
        else:
            print(f"{Colors.RED}❌ Invalid scenario number. Choose 1-{len(test_scenarios)}{Colors.RESET}")
            return
    except ValueError:
        # Use input as custom message
        message = input_arg
    
    print(f"{Colors.YELLOW}📝 Test Configuration:{Colors.RESET}")
    print(f"   API URL: {API_BASE_URL}")
    print(f"   Workspace ID: {WORKSPACE_ID}")
    print(f"   Thread ID: {THREAD_ID}\n")
    
    send_message(message)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n{Colors.YELLOW}👋 Shutting down gracefully...{Colors.RESET}")
        sys.exit(0)