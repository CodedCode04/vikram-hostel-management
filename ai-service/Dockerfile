FROM python:3.13-slim
WORKDIR /srv
ENV PYTHONUNBUFFERED=1 ENV=production MODEL_CACHE_DIR=/srv/.models
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app app
# Bake the bio model into the image so the first request does not wait for a download.
RUN AI_INTERNAL_KEY=build python -c "from app import nlp; assert nlp.read_noise('a quiet, silent room')['noise'] == 0"
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
