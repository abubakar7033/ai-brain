#!/usr/bin/env node

/**
 * Setup script for AI Orchestration System
 * 
 * This script helps users set up their environment and verify configuration.
 */

const fs = require('fs')
const path = require('path')

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
}

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`)
}

function checkEnvironment() {
  log('🔧 Checking environment configuration...', 'blue')
  
  const envPath = path.join(process.cwd(), '.env.local')
  const envExamplePath = path.join(process.cwd(), '.env.example')
  
  if (!fs.existsSync(envPath)) {
    log('⚠️  .env.local not found', 'yellow')
    
    if (fs.existsSync(envExamplePath)) {
      log('📋 Copying .env.example to .env.local', 'cyan')
      fs.copyFileSync(envExamplePath, envPath)
      log('✅ Created .env.local', 'green')
      log('🔑 Please update the environment variables in .env.local', 'yellow')
    } else {
      log('❌ .env.example not found', 'red')
      return false
    }
  } else {
    log('✅ .env.local exists', 'green')
  }
  
  // Check for required environment variables
  const envContent = fs.readFileSync(envPath, 'utf8')
  const requiredVars = [
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY', 
    'SUPABASE_SERVICE_ROLE_KEY',
    'REDIS_URL'
  ]
  
  const missingVars = []
  
  for (const varName of requiredVars) {
    const regex = new RegExp(`^${varName}=.+`, 'm')
    if (!regex.test(envContent) || envContent.includes(`${varName}=your_`)) {
      missingVars.push(varName)
    }
  }
  
  if (missingVars.length > 0) {
    log('⚠️  Missing or placeholder environment variables:', 'yellow')
    missingVars.forEach(varName => {
      log(`   - ${varName}`, 'yellow')
    })
    log('🔑 Please update these variables in .env.local', 'yellow')
    return false
  }
  
  log('✅ Environment configuration looks good', 'green')
  return true
}

function checkDependencies() {
  log('\n📦 Checking dependencies...', 'blue')
  
  const packageJsonPath = path.join(process.cwd(), 'package.json')
  if (!fs.existsSync(packageJsonPath)) {
    log('❌ package.json not found', 'red')
    return false
  }
  
  const nodeModulesPath = path.join(process.cwd(), 'node_modules')
  if (!fs.existsSync(nodeModulesPath)) {
    log('⚠️  node_modules not found. Run: npm install', 'yellow')
    return false
  }
  
  log('✅ Dependencies installed', 'green')
  return true
}

function checkDatabase() {
  log('\n🗄️  Database setup...', 'blue')
  
  const schemaPath = path.join(process.cwd(), 'supabase-schema.sql')
  if (!fs.existsSync(schemaPath)) {
    log('❌ supabase-schema.sql not found', 'red')
    return false
  }
  
  log('✅ Database schema file exists', 'green')
  log('📋 Remember to run the SQL schema in your Supabase dashboard', 'cyan')
  return true
}

function printNextSteps() {
  log('\n🚀 Next Steps:', 'bright')
  log('1. Update environment variables in .env.local', 'cyan')
  log('2. Run the SQL schema in your Supabase SQL editor', 'cyan')
  log('3. Start Redis (locally or use cloud service)', 'cyan')
  log('4. Start the development server: npm run dev', 'cyan')
  log('5. Start the worker: npm run worker:dev', 'cyan')
  log('6. Test the API: npm run test:client 1', 'cyan')
  
  log('\n📚 Useful Commands:', 'bright')
  log('• npm run dev          - Start Next.js development server', 'green')
  log('• npm run worker:dev   - Start worker in development mode', 'green')
  log('• npm run test:client  - Test the API with sample messages', 'green')
  log('• npm run test:health  - Check system health', 'green')
  log('• npm run type-check   - Run TypeScript type checking', 'green')
  
  log('\n🌐 URLs:', 'bright')
  log('• http://localhost:3000              - Main application', 'green')
  log('• http://localhost:3000/api/brain    - AI brain endpoint', 'green')
  log('• http://localhost:3000/api/health   - Health check', 'green')
  log('• examples/browser-client.html       - Browser test client', 'green')
}

function main() {
  log('🧠 AI Orchestration System Setup', 'bright')
  log('================================\n', 'bright')
  
  const envOk = checkEnvironment()
  const depsOk = checkDependencies()
  const dbOk = checkDatabase()
  
  if (envOk && depsOk && dbOk) {
    log('\n🎉 Setup completed successfully!', 'green')
  } else {
    log('\n⚠️  Setup completed with warnings', 'yellow')
    log('Please address the issues above before starting the application', 'yellow')
  }
  
  printNextSteps()
}

main()