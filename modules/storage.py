import sqlite3
from datetime import datetime
from typing import List, Dict

class MessageStorage:
    def __init__(self, db_path: str = "chat_history.db"):
        self.db_path = db_path
        self._init_db()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL,
                    message TEXT,
                    created_at TEXT NOT NULL,
                    file_url TEXT,
                    file_name TEXT,
                    file_type TEXT,
                    sticker TEXT,
                    reply_to TEXT,
                    reaction TEXT
                )
            """)
            
            cursor = conn.execute("PRAGMA table_info(messages)")
            columns = [row["name"] for row in cursor.fetchall()]
            if "file_url" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN file_url TEXT")
            if "file_name" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN file_name TEXT")
            if "file_type" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN file_type TEXT")
            if "sticker" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN sticker TEXT")
            if "reply_to" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN reply_to TEXT")
            if "reaction" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN reaction TEXT")
                
            conn.commit()

    def save_message(self, username: str, message: str, file_url: str = None, file_name: str = None, file_type: str = None, sticker: str = None, reply_to: str = None) -> Dict:
        created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with self._get_connection() as conn:
            cursor = conn.execute(
                "INSERT INTO messages (username, message, created_at, file_url, file_name, file_type, sticker, reply_to) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (username, message, created_at, file_url, file_name, file_type, sticker, reply_to)
            )
            conn.commit()
            msg_id = cursor.lastrowid

        return {
            "id": msg_id,
            "username": username,
            "message": message,
            "created_at": created_at,
            "file_url": file_url,
            "file_name": file_name,
            "file_type": file_type,
            "sticker": sticker,
            "reply_to": reply_to,
            "reaction": None
        }

    def update_reaction(self, msg_id: int, reaction: str) -> None:
        with self._get_connection() as conn:
            conn.execute("UPDATE messages SET reaction = ? WHERE id = ?", (reaction, msg_id))
            conn.commit()

    def get_history(self, limit: int = 50) -> List[Dict]:
        with self._get_connection() as conn:
            rows = conn.execute(
                "SELECT * FROM messages ORDER BY id DESC LIMIT ?",
                (limit,)
            ).fetchall()
        return [dict(row) for row in reversed(rows)]

    def clear_history(self) -> None:
        with self._get_connection() as conn:
            conn.execute("DELETE FROM messages")
            conn.commit()

    def count(self) -> int:
        with self._get_connection() as conn:
            return conn.execute("SELECT COUNT(*) FROM messages").fetchone()[0]