import sys, os
sys.path.insert(0, r"c:\velxio\backend\.venv\Lib\site-packages")
os.chdir(r"c:\velxio\backend")
# Load .env
from dotenv import load_dotenv
load_dotenv(r"c:\velxio\backend\.env")
cli = r"C:\Users\vtrsh\AppData\Local\arduino-cli"
if cli not in os.environ.get("PATH",""):
    os.environ["PATH"] = cli + os.pathsep + os.environ.get("PATH","")
import uvicorn
if __name__ == "__main__":
    uvicorn.run("app.main:app", host="127.0.0.1", port=8001, reload=False)