from typing import List, Dict
from .storage import MessageStorage

class ChatModule:
    def __init__(self, storage: MessageStorage):
        self.storage = storage

    def send_message(self, username: str, message: str = "", file_url: str = None, file_name: str = None, file_type: str = None, sticker: str = None, reply_to: str = None) -> Dict:
        username = (username or "").strip()
        message = (message or "").strip()

        if not username:
            raise ValueError("Имя пользователя не может быть пустым")
        if not message and not file_url and not sticker:
            raise ValueError("Сообщение, файл или стикер не могут быть пустыми")

        return self.storage.save_message(username, message, file_url, file_name, file_type, sticker, reply_to)

    def get_history(self, limit: int = 50) -> List[Dict]:
        return self.storage.get_history(limit)

    def clear_history(self) -> None:
        self.storage.clear_history()

    def get_stats(self) -> Dict:
        return {"total_messages": self.storage.count()}