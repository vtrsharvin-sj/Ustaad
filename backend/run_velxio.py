import sys, os
from pathlib import Path
backend_dir = Path(__file__).resolve().parent
sys.path.insert(0, str(backend_dir / '.venv' / 'Lib' / 'site-packages'))
os.chdir(backend_dir)
# Load .env
from dotenv import load_dotenv
load_dotenv(backend_dir / '.env')
cli = os.environ.get("ARDUINO_CLI_DIR")
if cli:
    os.environ["PATH"] = cli + os.pathsep + os.environ.get("PATH", "")
import uvicorn
if __name__ == "__main__":
    uvicorn.run("app.main:app", host="127.0.0.1", port=8001, reload=False)