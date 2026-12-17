from typing import AsyncGenerator
import json
import httpx

from app.core.config import settings


class AIService:
    async def stream_chat(
        self,
        messages: list[dict],
        model: str = "llama3.2",
        provider: str = "ollama",
        system_prompt: str | None = None,
        temperature: float | None = 0.7,
        max_tokens: int | None = None,
    ) -> AsyncGenerator[dict, None]:
        async for chunk in self._stream_ollama(
            messages, model or "llama3.2", system_prompt, temperature, max_tokens
        ):
            yield chunk

    async def _stream_ollama(
        self,
        messages: list[dict],
        model: str,
        system_prompt: str | None,
        temperature: float | None,
        max_tokens: int | None,
    ) -> AsyncGenerator[dict, None]:
        full_messages = []
        if system_prompt:
            full_messages.append({"role": "system", "content": system_prompt})
        full_messages.extend(messages)

        async with httpx.AsyncClient(base_url=settings.OLLAMA_BASE_URL) as client:
            async with client.stream(
                "POST",
                "/api/chat",
                json={
                    "model": model,
                    "messages": full_messages,
                    "stream": True,
                    "options": {"temperature": temperature or 0.7},
                },
                timeout=120,
            ) as response:
                async for line in response.aiter_lines():
                    if line:
                        try:
                            data = json.loads(line)
                            if data.get("message", {}).get("content"):
                                yield {"type": "content", "content": data["message"]["content"]}
                            if data.get("done"):
                                yield {"type": "done", "usage": {}}
                        except json.JSONDecodeError:
                            continue

    async def create_embedding(
        self, text: str, model: str | None = None
    ) -> list[float]:
        model = model or settings.EMBEDDING_MODEL
        async with httpx.AsyncClient(base_url=settings.OLLAMA_BASE_URL) as client:
            res = await client.post(
                "/api/embeddings",
                json={"model": model, "prompt": text},
                timeout=60,
            )
            res.raise_for_status()
            data = res.json()
            return data["embedding"]

    async def create_embeddings_batch(
        self, texts: list[str], model: str | None = None
    ) -> list[list[float]]:
        model = model or settings.EMBEDDING_MODEL
        embeddings = []
        for text in texts:
            emb = await self.create_embedding(text, model)
            embeddings.append(emb)
        return embeddings
