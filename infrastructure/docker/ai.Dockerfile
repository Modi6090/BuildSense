FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY apps/ai-engine/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/ai-engine/app app
USER 65534
CMD ["python", "-m", "app"]
