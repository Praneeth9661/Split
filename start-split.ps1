$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$ai = Join-Path $root 'ai-service'

Start-Process powershell -ArgumentList '-NoExit','-Command',"Set-Location '$backend'; mvn spring-boot:run"
Start-Process powershell -ArgumentList '-NoExit','-Command',"Set-Location '$ai'; if (!(Test-Path '.venv')) { python -m venv .venv }; .\.venv\Scripts\Activate.ps1; python -m pip install -r requirements.txt; `$env:SPRING_API_URL='http://localhost:8081'; uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
Start-Process powershell -ArgumentList '-NoExit','-Command',"Set-Location '$frontend'; npm install; npm run dev"
Write-Host 'Started SPLIT backend, AI service and frontend in separate PowerShell windows.' -ForegroundColor Green
Write-Host 'Open http://localhost:5173 after all services finish starting.'
