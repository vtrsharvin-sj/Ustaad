FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl tar gzip python3 libstdc++6 && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL https://github.com/arduino/arduino-cli/releases/download/v1.3.1/arduino-cli_1.3.1_Linux_64bit.tar.gz | tar -xz -C /usr/local/bin arduino-cli
ENV ARDUINO_DIRECTORIES_DATA=/opt/arduino/data ARDUINO_DIRECTORIES_DOWNLOADS=/opt/arduino/downloads ARDUINO_DIRECTORIES_USER=/opt/arduino/user
RUN arduino-cli core update-index --additional-urls https://espressif.github.io/arduino-esp32/package_esp32_index.json && arduino-cli core install esp32:esp32@3.3.10 --additional-urls https://espressif.github.io/arduino-esp32/package_esp32_index.json
COPY esp32-compiler.py /compiler.py
ENV HOME=/tmp XDG_CACHE_HOME=/tmp/cache ARDUINO_BUILD_CACHE_PATH=/tmp/arduino-cache
USER 65534:65534
ENTRYPOINT ["python3","/compiler.py"]
