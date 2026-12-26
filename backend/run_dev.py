"""Dev launcher — adds the venv site-packages to sys.path then starts uvicorn."""
import sys
import os

sys.path.insert(0, r"c:\velxio\backend\.venv\Lib\site-packages")

# arduino-cli must be on PATH for the compile routes
cli_dir = r"C:\Users\vtrsh\AppData\Local\arduino-cli"
if cli_dir not in os.environ.get("PATH", ""):
    os.environ["PATH"] = cli_dir + os.pathsep + os.environ.get("PATH", "")

import uvicorn
uvicorn.run("app.main:app", host="127.0.0.1", port=8001, reload=False)
