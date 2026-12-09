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
                    room_id TEXT NOT NULL,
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
            
            conn.execute("""
                CREATE TABLE IF NOT EXISTS user_rooms (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL,
                    room_id TEXT NOT NULL,
                    contact_name TEXT NOT NULL
                )
            """)
            
            cursor = conn.execute("PRAGMA table_info(messages)")
            columns = [row["name"] for row in cursor.fetchall()]
            
            if "room_id" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN room_id TEXT DEFAULT 'general'")
            if "file_url" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN file_url TEXT")
            if "file_name" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN file_name TEXT")
            if "file_type" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN file_type TEXT")
            if "sticker" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN sticker TEXT")
            if "reply_to" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN reply_to TEXT")
            if "reaction" not in columns: conn.execute("ALTER TABLE messages ADD COLUMN reaction TEXT")
                
            conn.commit()

    def save_message(self, room_id: str, username: str, message: str, file_url: str = None, file_name: str = None, file_type: str = None, sticker: str = None, reply_to: str = None) -> Dict:
        created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with self._get_connection() as conn:
            cursor = conn.execute(
                "INSERT INTO messages (room_id, username, message, created_at, file_url, file_name, file_type, sticker, reply_to) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (room_id, username, message, created_at, file_url, file_name, file_type, sticker, reply_to)
            )
            conn.commit()
            msg_id = cursor.lastrowid

        return {
            "id": msg_id,
            "room_id": room_id,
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

    def get_history(self, room_id: str = None, limit: int = 50) -> List[Dict]:
        with self._get_connection() as conn:
            if room_id:
                rows = conn.execute(
                    "SELECT * FROM messages WHERE room_id = ? ORDER BY id DESC LIMIT ?",
                    (room_id, limit)
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM messages ORDER BY id DESC LIMIT ?",
                    (limit,)
                ).fetchall()
        return [dict(row) for row in reversed(rows)]

    def clear_history(self, room_id: str) -> None:
        with self._get_connection() as conn:
            conn.execute("DELETE FROM messages WHERE room_id = ?", (room_id,))
            conn.commit()

    def count(self, room_id: str) -> int:
        with self._get_connection() as conn:
            return conn.execute("SELECT COUNT(*) FROM messages WHERE room_id = ?", (room_id,)).fetchone()[0]

    def save_room(self, username: str, room_id: str, contact_name: str) -> None:
        with self._get_connection() as conn:
            existing = conn.execute(
                "SELECT id FROM user_rooms WHERE username = ? AND room_id = ?",
                (username, room_id)
            ).fetchone()
            if not existing:
                conn.execute(
                    "INSERT INTO user_rooms (username, room_id, contact_name) VALUES (?, ?, ?)",
                    (username, room_id, contact_name)
                )
                conn.commit()

    def get_user_rooms(self, username: str) -> List[Dict]:
        with self._get_connection() as conn:
            rows = conn.execute(
                "SELECT room_id, contact_name FROM user_rooms WHERE username = ? ORDER BY id DESC",
                (username,)
            ).fetchall()
        return [dict(row) for row in rows]

    def delete_room(self, username: str, room_id: str) -> None:
        with self._get_connection() as conn:
            conn.execute("DELETE FROM user_rooms WHERE username = ? AND room_id = ?", (username, room_id))
            conn.commit()

    def get_stats_detailed(self) -> Dict:
        with self._get_connection() as conn:
            total = conn.execute("SELECT COUNT(*) FROM messages").fetchone()[0]
            users = conn.execute("SELECT COUNT(DISTINCT username) FROM messages").fetchone()[0]
            files = conn.execute("SELECT COUNT(*) FROM messages WHERE file_url IS NOT NULL").fetchone()[0]
            stickers = conn.execute("SELECT COUNT(*) FROM messages WHERE sticker IS NOT NULL").fetchone()[0]
            reactions = conn.execute("SELECT COUNT(*) FROM messages WHERE reaction IS NOT NULL").fetchone()[0]
        return {
            "total_messages": total,
            "total_users": users,
            "total_files": files,
            "total_stickers": stickers,
            "total_reactions": reactions
        }

    def get_unique_users(self) -> List[Dict]:
        with self._get_connection() as conn:
            rows = conn.execute(
                "SELECT username, COUNT(*) as msg_count FROM messages GROUP BY username ORDER BY msg_count DESC"
            ).fetchall()
        return [dict(row) for row in rows]

    def delete_message(self, msg_id: int) -> None:
        with self._get_connection() as conn:
            conn.execute("DELETE FROM messages WHERE id = ?", (msg_id,))
            conn.commit()

    def delete_user_messages(self, username: str) -> None:
        with self._get_connection() as conn:
            conn.execute("DELETE FROM messages WHERE username = ?", (username,))
            conn.commit()