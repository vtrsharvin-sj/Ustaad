# Instabox deployment

The public API provides the Ustaad tutor and an isolated AVR compiler. The compiler supports Uno, Nano and Mega. It runs one build at a time with a shared limit of 20 builds per hour. Servo is installed in the image. Additional libraries can be added to the Dockerfile.

Install Python dependencies in a virtual environment using requirements.txt. Build the compiler image with docker build -t ustaad-avr:1 . Configure SARVAM_API_KEY in .secrets/env with mode 600 inside a directory with mode 700. Start the service with sh start.sh. Publish port 8765 using instabox-port publish 8765.

The GitHub Pages build reads its public API URL from frontend/.env.pages. Rebuild and publish after changing that URL. The sandbox must be running for the API to respond. ESP32, Pico, hardware flashing and the full Velxio API require the desktop environment.
