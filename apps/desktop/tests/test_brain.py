"""Checks that Desktop Pip can use a server-configured DATARA provider."""
import pathlib
import sys
import types
import unittest
from unittest.mock import patch

DESKTOP_ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(DESKTOP_ROOT / "jarvis_desktop"))

from brain import Brain  # noqa: E402


class DesktopProviderTests(unittest.TestCase):
    def test_datara_uses_proxy_provider_and_supported_token_limit(self):
        response = types.SimpleNamespace(
            status_code=200,
            iter_content=lambda chunk_size: [b"ok"],
            raise_for_status=lambda: None,
            close=lambda: None,
        )
        requests = types.ModuleType("requests")
        requests.post = lambda *args, **kwargs: response
        brain = Brain({"api_url": "https://jarvis.example/api/chat"}, None, None, None)
        with patch.dict(
            "os.environ", {"JARVIS_PROVIDER": "datara", "JARVIS_MODEL": "datara-brain", "JARVIS_ACCESS_TOKEN": "server-access"}
        ), patch.dict(sys.modules, {"requests": requests}), patch.object(requests, "post", wraps=requests.post) as post:
            self.assertEqual(brain._http_llm("rules", "hello"), "ok")
        body = post.call_args.kwargs["json"]
        self.assertEqual(body["provider"], "datara")
        self.assertEqual(body["model"], "datara-brain")
        self.assertEqual(body["dataraMaxTokens"], 128)
        self.assertEqual(post.call_args.kwargs["headers"]["Authorization"], "Bearer server-access")


if __name__ == "__main__":
    unittest.main()
