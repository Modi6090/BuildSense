import os
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.settings import Settings


class ServiceTests(unittest.TestCase):
    def test_health(self):
        with TestClient(app) as client:
            response = client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertEqual(response.json(), {"status": "ok", "service": "ai-engine"})

    def test_port_validation(self):
        with patch.dict(os.environ, {"AI_PORT": "8002"}):
            self.assertEqual(Settings().port, 8002)
        with patch.dict(os.environ, {"AI_PORT": "65536"}):
            with self.assertRaises(ValidationError):
                Settings()
