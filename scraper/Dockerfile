FROM python:3.11-slim

WORKDIR /app

# Install uv for fast deps
RUN pip install --no-cache-dir uv

# Copy project metadata first for layer caching
COPY pyproject.toml ./
COPY src/ ./src/

RUN uv sync --frozen --no-dev || uv sync --no-dev

COPY config.yaml ./
COPY scripts/ ./scripts/

ENV PYTHONPATH=/app/src
ENV PORT=8000

EXPOSE 8000

CMD ["uv", "run", "uvicorn", "scraper_service.app:app", "--host", "0.0.0.0", "--port", "8000"]
