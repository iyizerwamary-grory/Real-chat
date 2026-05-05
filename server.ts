import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database("aura.db");

// Ensure upload directory exists
const uploadDir = path.join(__dirname, "public", "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE,
    password TEXT, -- Simple password for demo
    display_name TEXT,
    avatar_url TEXT,
    bio TEXT
  );

  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    image_url TEXT,
    caption TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS stories (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    image_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS likes (
    user_id TEXT,
    post_id TEXT,
    PRIMARY KEY (user_id, post_id),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(post_id) REFERENCES posts(id)
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    sender_id TEXT,
    receiver_id TEXT,
    content TEXT,
    reply_to_id TEXT,
    attachment_url TEXT,
    attachment_type TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(sender_id) REFERENCES users(id),
    FOREIGN KEY(receiver_id) REFERENCES users(id),
    FOREIGN KEY(reply_to_id) REFERENCES messages(id)
  );

  CREATE TABLE IF NOT EXISTS follows (
    follower_id TEXT,
    following_id TEXT,
    PRIMARY KEY (follower_id, following_id),
    FOREIGN KEY(follower_id) REFERENCES users(id),
    FOREIGN KEY(following_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    post_id TEXT,
    user_id TEXT,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(post_id) REFERENCES posts(id),
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    type TEXT,
    actor_id TEXT,
    post_id TEXT,
    content TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(actor_id) REFERENCES users(id),
    FOREIGN KEY(post_id) REFERENCES posts(id)
  );

  CREATE TABLE IF NOT EXISTS story_views (
    user_id TEXT,
    story_id TEXT,
    PRIMARY KEY (user_id, story_id),
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(story_id) REFERENCES stories(id)
  );

  CREATE TABLE IF NOT EXISTS blocks (
    blocker_id TEXT,
    blocked_id TEXT,
    PRIMARY KEY (blocker_id, blocked_id),
    FOREIGN KEY(blocker_id) REFERENCES users(id),
    FOREIGN KEY(blocked_id) REFERENCES users(id)
  );
`);

// Migration: Ensure columns exist
const migrations = [
  "ALTER TABLE users ADD COLUMN password TEXT",
  "ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0",
  "ALTER TABLE messages ADD COLUMN reply_to_id TEXT",
  "ALTER TABLE messages ADD COLUMN attachment_url TEXT",
  "ALTER TABLE messages ADD COLUMN attachment_type TEXT",
  "ALTER TABLE messages ADD COLUMN is_read INTEGER DEFAULT 0",
  "ALTER TABLE comments ADD COLUMN sticker_url TEXT"
];

migrations.forEach(m => {
  try {
    db.exec(m);
  } catch (e) {
    // Column already exists
  }
});

// Seed initial data if empty
const userCount = db.prepare("SELECT COUNT(*) as count FROM users").get() as { count: number };
if (userCount.count === 0) {
  const insertUser = db.prepare("INSERT INTO users (id, username, password, display_name, avatar_url, bio, is_admin) VALUES (?, ?, ?, ?, ?, ?, ?)");
  insertUser.run("1", "alex_aura", "password123", "Alex Rivera", "https://picsum.photos/seed/alex/200", "Exploring the digital ether.", 1);
  insertUser.run("2", "sarah_design", "password123", "Sarah Chen", "https://picsum.photos/seed/sarah/200", "Visual storyteller & designer.", 0);
  
  const insertPost = db.prepare("INSERT INTO posts (id, user_id, image_url, caption) VALUES (?, ?, ?, ?)");
  insertPost.run("p1", "1", "https://picsum.photos/seed/post1/800/1000", "Golden hour in the city.");
  insertPost.run("p2", "2", "https://picsum.photos/seed/post2/800/1000", "Minimalist architecture is my therapy.");

  const insertStory = db.prepare("INSERT INTO stories (id, user_id, image_url, expires_at) VALUES (?, ?, ?, ?)");
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  insertStory.run("s1", "1", "https://picsum.photos/seed/story1/400/700", tomorrow.toISOString());
  insertStory.run("s2", "2", "https://picsum.photos/seed/story2/400/700", tomorrow.toISOString());
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ server });

  app.use(express.json());
  
  // Serve uploads statically
  app.use("/uploads", express.static(path.join(__dirname, "public", "uploads")));

  // SEO Routes
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain");
    res.send("User-agent: *\nAllow: /\nSitemap: /sitemap.xml");
  });

  app.get("/sitemap.xml", (req, res) => {
    const posts = db.prepare("SELECT id FROM posts").all() as { id: string }[];
    const users = db.prepare("SELECT username FROM users").all() as { username: string }[];
    
    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
    xml += `  <url><loc>/</loc><priority>1.0</priority></url>\n`;
    users.forEach(u => xml += `  <url><loc>/profile/${u.username}</loc><priority>0.8</priority></url>\n`);
    posts.forEach(p => xml += `  <url><loc>/posts/${p.id}</loc><priority>0.6</priority></url>\n`);
    xml += `</urlset>`;
    
    res.type("application/xml");
    res.send(xml);
  });

  // API Routes
  app.post("/api/upload", upload.single("file"), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const url = `/uploads/${req.file.filename}`;
    res.json({ url });
  });
  app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE username = ? AND password = ?").get(username, password) as any;
    if (user) {
      const { password, ...userWithoutPassword } = user;
      res.json(userWithoutPassword);
    } else {
      res.status(401).json({ error: "Invalid credentials" });
    }
  });

  app.post("/api/signup", (req, res) => {
    const { username, password, display_name } = req.body;
    const id = Math.random().toString(36).substring(7);
    const avatar_url = `https://picsum.photos/seed/${username}/200`;
    try {
      db.prepare("INSERT INTO users (id, username, password, display_name, avatar_url, bio) VALUES (?, ?, ?, ?, ?, ?)")
        .run(id, username, password, display_name, avatar_url, "New to Aura!");
      res.json({ id, username, display_name, avatar_url, bio: "New to Aura!" });
    } catch (e) {
      res.status(400).json({ error: "Username already exists" });
    }
  });

  app.get("/api/posts", (req, res) => {
    const userId = req.query.userId as string;
    const posts = db.prepare(`
      SELECT posts.*, users.username, users.display_name, users.avatar_url,
      (SELECT COUNT(*) FROM likes WHERE post_id = posts.id) as like_count,
      (SELECT COUNT(*) FROM likes WHERE post_id = posts.id AND user_id = ?) as is_liked
      FROM posts 
      JOIN users ON posts.user_id = users.id 
      ORDER BY created_at DESC
    `).all(userId || "");
    res.json(posts);
  });

  app.post("/api/posts", (req, res) => {
    const { user_id, image_url, caption } = req.body;
    const id = Math.random().toString(36).substring(7);
    db.prepare("INSERT INTO posts (id, user_id, image_url, caption) VALUES (?, ?, ?, ?)")
      .run(id, user_id, image_url, caption);
    res.json({ id, user_id, image_url, caption, created_at: new Date().toISOString() });
  });

  app.post("/api/posts/:id/like", (req, res) => {
    const { user_id } = req.body;
    const post_id = req.params.id;
    const existing = db.prepare("SELECT * FROM likes WHERE user_id = ? AND post_id = ?").get(user_id, post_id);
    if (existing) {
      db.prepare("DELETE FROM likes WHERE user_id = ? AND post_id = ?").run(user_id, post_id);
      res.json({ liked: false });
    } else {
      db.prepare("INSERT INTO likes (user_id, post_id) VALUES (?, ?)").run(user_id, post_id);
      
      // Notification
      const post = db.prepare("SELECT user_id FROM posts WHERE id = ?").get(post_id) as any;
      if (post && post.user_id !== user_id) {
        const notifId = Math.random().toString(36).substring(7);
        db.prepare("INSERT INTO notifications (id, user_id, type, actor_id, post_id) VALUES (?, ?, ?, ?, ?)")
          .run(notifId, post.user_id, 'like', user_id, post_id);
        sendNotification(post.user_id, {
          id: notifId,
          type: 'like',
          actor_id: user_id,
          post_id: post_id,
          created_at: new Date().toISOString()
        });
      }
      
      res.json({ liked: true });
    }
  });

  app.get("/api/stories", (req, res) => {
    const { userId } = req.query;
    const stories = db.prepare(`
      SELECT stories.*, users.username, users.avatar_url,
             CASE WHEN story_views.user_id IS NOT NULL THEN 1 ELSE 0 END as seen
      FROM stories 
      JOIN users ON stories.user_id = users.id 
      LEFT JOIN story_views ON stories.id = story_views.story_id AND story_views.user_id = ?
      WHERE expires_at > CURRENT_TIMESTAMP
      ORDER BY created_at DESC
    `).all(userId);
    res.json(stories);
  });

  app.post("/api/stories/:id/seen", (req, res) => {
    const { userId } = req.body;
    const storyId = req.params.id;
    try {
      db.prepare("INSERT OR IGNORE INTO story_views (user_id, story_id) VALUES (?, ?)").run(userId, storyId);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to mark story as seen" });
    }
  });

  app.post("/api/stories", (req, res) => {
    const { user_id, image_url } = req.body;
    const id = Math.random().toString(36).substring(7);
    const expires_at = new Date();
    expires_at.setDate(expires_at.getDate() + 24);
    db.prepare("INSERT INTO stories (id, user_id, image_url, expires_at) VALUES (?, ?, ?, ?)")
      .run(id, user_id, image_url, expires_at.toISOString());
    res.json({ id, user_id, image_url, expires_at: expires_at.toISOString() });
  });

  app.get("/api/users", (req, res) => {
    const { userId } = req.query;
    let query = "SELECT id, username, display_name, avatar_url, bio, is_admin FROM users";
    let params: any[] = [];
    
    if (userId) {
      query += " WHERE id != ? AND id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?) AND id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)";
      params = [userId, userId, userId];
    }
    
    const users = db.prepare(query).all(...params);
    res.json(users);
  });

  app.get("/api/chats/users/:userId", (req, res) => {
    const { userId } = req.params;
    const users = db.prepare(`
      SELECT DISTINCT users.id, users.username, users.display_name, users.avatar_url, users.bio, users.is_admin
      FROM users
      JOIN messages ON (messages.sender_id = users.id AND messages.receiver_id = ?)
                    OR (messages.sender_id = ? AND messages.receiver_id = users.id)
      WHERE users.id != ?
      AND users.id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?)
      AND users.id NOT IN (SELECT blocker_id FROM blocks WHERE blocked_id = ?)
    `).all(userId, userId, userId, userId, userId);
    res.json(users);
  });

  app.post("/api/blocks", (req, res) => {
    const { blockerId, blockedId } = req.body;
    if (!blockerId || !blockedId) return res.status(400).json({ error: "Missing IDs" });
    try {
      db.prepare("INSERT OR IGNORE INTO blocks (blocker_id, blocked_id) VALUES (?, ?)").run(blockerId, blockedId);
      // Also delete any existing messages between them? Optional but cleaner.
      // db.prepare("DELETE FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)").run(blockerId, blockedId, blockedId, blockerId);
      res.json({ success: true });
    } catch (e) {
      console.error("Block error:", e);
      res.status(500).json({ error: "Failed to block user" });
    }
  });

  app.delete("/api/messages/:id", (req, res) => {
    const { id } = req.params;
    const { userId } = req.query;
    try {
      db.prepare("DELETE FROM messages WHERE id = ? AND sender_id = ?").run(id, userId);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to delete message" });
    }
  });

  app.post("/api/users/:id/avatar", (req, res) => {
    const { avatar_url } = req.body;
    const { id } = req.params;
    db.prepare("UPDATE users SET avatar_url = ? WHERE id = ?").run(avatar_url, id);
    res.json({ success: true, avatar_url });
  });

  app.get("/api/users/:id", (req, res) => {
    const user = db.prepare("SELECT id, username, display_name, avatar_url, bio, is_admin FROM users WHERE id = ?").get(req.params.id);
    if (user) {
      const posts = db.prepare("SELECT * FROM posts WHERE user_id = ? ORDER BY created_at DESC").all(req.params.id);
      res.json({ ...user, posts });
    } else {
      res.status(404).json({ error: "User not found" });
    }
  });

  // Admin Routes
  app.get("/api/admin/users", (req, res) => {
    const users = db.prepare("SELECT id, username, display_name, avatar_url, bio, is_admin FROM users").all();
    res.json(users);
  });

  app.delete("/api/admin/users/:id", (req, res) => {
    const { id } = req.params;
    
    try {
      const deleteTransaction = db.transaction(() => {
        // 1. Get all post IDs owned by the user
        const userPosts = db.prepare("SELECT id FROM posts WHERE user_id = ?").all(id) as { id: string }[];
        const postIds = userPosts.map(p => p.id);

        // 2. Delete comments and likes on those posts
        if (postIds.length > 0) {
          const placeholders = postIds.map(() => "?").join(",");
          db.prepare(`DELETE FROM comments WHERE post_id IN (${placeholders})`).run(...postIds);
          db.prepare(`DELETE FROM likes WHERE post_id IN (${placeholders})`).run(...postIds);
        }

        // 3. Delete comments and likes made by the user
        db.prepare("DELETE FROM comments WHERE user_id = ?").run(id);
        db.prepare("DELETE FROM likes WHERE user_id = ?").run(id);

        // 4. Delete stories and posts owned by the user
        db.prepare("DELETE FROM stories WHERE user_id = ?").run(id);
        db.prepare("DELETE FROM posts WHERE user_id = ?").run(id);

        // 5. Handle messages
        // First, find all messages involving the user
        const userMessages = db.prepare("SELECT id FROM messages WHERE sender_id = ? OR receiver_id = ?").all(id, id) as { id: string }[];
        const messageIds = userMessages.map(m => m.id);
        
        if (messageIds.length > 0) {
          const placeholders = messageIds.map(() => "?").join(",");
          // Set reply_to_id to NULL for any message replying to these
          db.prepare(`UPDATE messages SET reply_to_id = NULL WHERE reply_to_id IN (${placeholders})`).run(...messageIds);
          // Now delete the messages
          db.prepare(`DELETE FROM messages WHERE id IN (${placeholders})`).run(...messageIds);
        }

        // 6. Delete follows
        db.prepare("DELETE FROM follows WHERE follower_id = ? OR following_id = ?").run(id, id);

        // 7. Finally, delete the user
        db.prepare("DELETE FROM users WHERE id = ?").run(id);
      });

      deleteTransaction();
      res.json({ success: true });
    } catch (error) {
      console.error("Delete user failed:", error);
      res.status(500).json({ error: "Failed to delete user due to data constraints." });
    }
  });

  app.post("/api/admin/users/:id/admin", (req, res) => {
    const { is_admin } = req.body;
    db.prepare("UPDATE users SET is_admin = ? WHERE id = ?").run(is_admin ? 1 : 0, req.params.id);
    res.json({ success: true });
  });

  app.delete("/api/admin/posts/:id", (req, res) => {
    const { id } = req.params;
    try {
      db.prepare("DELETE FROM comments WHERE post_id = ?").run(id);
      db.prepare("DELETE FROM likes WHERE post_id = ?").run(id);
      db.prepare("DELETE FROM notifications WHERE post_id = ?").run(id);
      db.prepare("DELETE FROM posts WHERE id = ?").run(id);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to delete aura" });
    }
  });

  app.delete("/api/admin/stories/:id", (req, res) => {
    const { id } = req.params;
    try {
      db.prepare("DELETE FROM story_views WHERE story_id = ?").run(id);
      db.prepare("DELETE FROM stories WHERE id = ?").run(id);
      res.json({ success: true });
    } catch (e) {
      res.status(500).json({ error: "Failed to delete story" });
    }
  });

  app.get("/api/messages/unread-count/:userId", (req, res) => {
    const { userId } = req.params;
    const total = db.prepare("SELECT COUNT(*) as count FROM messages WHERE receiver_id = ? AND is_read = 0").get(userId) as any;
    const bySender = db.prepare("SELECT sender_id, COUNT(*) as count FROM messages WHERE receiver_id = ? AND is_read = 0 GROUP BY sender_id").all(userId) as any[];
    
    const senderCounts: Record<string, number> = {};
    bySender.forEach(row => {
      senderCounts[row.sender_id] = row.count;
    });

    res.json({ count: total.count, bySender: senderCounts });
  });

  app.post("/api/messages/:id/read", (req, res) => {
    db.prepare("UPDATE messages SET is_read = 1 WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.get("/api/messages/:userId/:otherId", (req, res) => {
    const { userId, otherId } = req.params;
    // Mark messages as read
    db.prepare("UPDATE messages SET is_read = 1 WHERE receiver_id = ? AND sender_id = ?").run(userId, otherId);
    
    const messages = db.prepare(`
      SELECT m.*, r.content as reply_content, r.sender_id as reply_sender_id
      FROM messages m
      LEFT JOIN messages r ON m.reply_to_id = r.id
      WHERE (m.sender_id = ? AND m.receiver_id = ?) 
         OR (m.sender_id = ? AND m.receiver_id = ?)
      ORDER BY m.created_at ASC
    `).all(userId, otherId, otherId, userId);
    res.json(messages);
  });

  app.post("/api/users/:id/follow", (req, res) => {
    const { follower_id } = req.body;
    const following_id = req.params.id;
    const existing = db.prepare("SELECT * FROM follows WHERE follower_id = ? AND following_id = ?").get(follower_id, following_id);
    if (existing) {
      db.prepare("DELETE FROM follows WHERE follower_id = ? AND following_id = ?").run(follower_id, following_id);
      res.json({ following: false });
    } else {
      db.prepare("INSERT INTO follows (follower_id, following_id) VALUES (?, ?)").run(follower_id, following_id);
      
      // Notification
      const notifId = Math.random().toString(36).substring(7);
      db.prepare("INSERT INTO notifications (id, user_id, type, actor_id) VALUES (?, ?, ?, ?)")
        .run(notifId, following_id, 'follow', follower_id);
      sendNotification(following_id, {
        id: notifId,
        type: 'follow',
        actor_id: follower_id,
        created_at: new Date().toISOString()
      });
      
      res.json({ following: true });
    }
  });

  app.get("/api/users/:id/follow-status", (req, res) => {
    const { follower_id } = req.query;
    const following_id = req.params.id;
    
    const isFollowing = db.prepare("SELECT * FROM follows WHERE follower_id = ? AND following_id = ?").get(follower_id, following_id);
    const followsMe = db.prepare("SELECT * FROM follows WHERE follower_id = ? AND following_id = ?").get(following_id, follower_id);
    
    const followers = db.prepare("SELECT COUNT(*) as count FROM follows WHERE following_id = ?").get(following_id) as any;
    const following = db.prepare("SELECT COUNT(*) as count FROM follows WHERE follower_id = ?").get(following_id) as any;
    
    res.json({ 
      is_following: !!isFollowing,
      follows_me: !!followsMe,
      followers_count: followers.count,
      following_count: following.count
    });
  });

  app.get("/api/posts/:id/comments", (req, res) => {
    const comments = db.prepare(`
      SELECT comments.*, users.username, users.avatar_url, users.display_name
      FROM comments
      JOIN users ON comments.user_id = users.id
      WHERE post_id = ?
      ORDER BY created_at ASC
    `).all(req.params.id);
    res.json(comments);
  });

  app.post("/api/posts/:id/comments", (req, res) => {
    const { user_id, content, sticker_url } = req.body;
    const post_id = req.params.id;
    const id = Math.random().toString(36).substring(7);
    db.prepare("INSERT INTO comments (id, post_id, user_id, content, sticker_url) VALUES (?, ?, ?, ?, ?)")
      .run(id, post_id, user_id, content || '', sticker_url || null);
    
    // Notification
    const post = db.prepare("SELECT user_id FROM posts WHERE id = ?").get(post_id) as any;
    if (post && post.user_id !== user_id) {
      const notifId = Math.random().toString(36).substring(7);
      db.prepare("INSERT INTO notifications (id, user_id, type, actor_id, post_id, content) VALUES (?, ?, ?, ?, ?, ?)")
        .run(notifId, post.user_id, 'comment', user_id, post_id, sticker_url ? '[Sticker]' : content);
      sendNotification(post.user_id, {
        id: notifId,
        type: 'comment',
        actor_id: user_id,
        post_id: post_id,
        content: sticker_url ? '[Sticker]' : content,
        created_at: new Date().toISOString()
      });
    }

    const comment = db.prepare(`
      SELECT comments.*, users.username, users.avatar_url, users.display_name
      FROM comments
      JOIN users ON comments.user_id = users.id
      WHERE comments.id = ?
    `).get(id);
    
    res.json(comment);
  });

  app.get("/api/notifications/:userId", (req, res) => {
    const notifications = db.prepare(`
      SELECT n.*, u.username, u.display_name, u.avatar_url, p.image_url as post_image
      FROM notifications n
      JOIN users u ON n.actor_id = u.id
      LEFT JOIN posts p ON n.post_id = p.id
      WHERE n.user_id = ?
      ORDER BY n.created_at DESC
      LIMIT 50
    `).all(req.params.userId);
    res.json(notifications);
  });

  app.post("/api/notifications/:userId/read", (req, res) => {
    db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").run(req.params.userId);
    res.json({ success: true });
  });

  app.get("/api/notifications/unread-count/:userId", (req, res) => {
    const count = db.prepare("SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0").get(req.params.userId) as any;
    res.json({ count: count.count });
  });

  // WebSocket for Real-time Messaging
  const clients = new Map<string, WebSocket>();

  function sendNotification(userId: string, data: any) {
    const ws = clients.get(userId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'notification', ...data }));
    }
  }

  wss.on("connection", (ws, req) => {
    let currentUserId: string | null = null;

    ws.on("message", (data) => {
      const message = JSON.parse(data.toString());

      if (message.type === "auth") {
        currentUserId = message.userId;
        if (currentUserId) clients.set(currentUserId, ws);
      }

      if (message.type === "chat") {
        const { senderId, receiverId, content, replyToId, attachmentUrl, attachmentType } = message;
        const id = Math.random().toString(36).substring(7);
        
        db.prepare("INSERT INTO messages (id, sender_id, receiver_id, content, reply_to_id, attachment_url, attachment_type) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .run(id, senderId, receiverId, content || null, replyToId || null, attachmentUrl || null, attachmentType || null);

        let replyContent = null;
        let replySenderId = null;
        if (replyToId) {
          const original = db.prepare("SELECT content, sender_id FROM messages WHERE id = ?").get(replyToId) as any;
          if (original) {
            replyContent = original.content;
            replySenderId = original.sender_id;
          }
        }

        const payload = JSON.stringify({
          type: "chat",
          id,
          sender_id: senderId,
          receiver_id: receiverId,
          content,
          reply_to_id: replyToId,
          reply_content: replyContent,
          reply_sender_id: replySenderId,
          attachment_url: attachmentUrl,
          attachment_type: attachmentType,
          is_read: 0,
          created_at: new Date().toISOString()
        });

        // Send to receiver if online
        const receiverWs = clients.get(receiverId);
        if (receiverWs && receiverWs.readyState === WebSocket.OPEN) {
          receiverWs.send(payload);
        }
        
        // Send back to sender for confirmation
        ws.send(payload);
      }
    });

    ws.on("close", () => {
      if (currentUserId) clients.delete(currentUserId);
    });
  });

  // Vite Integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Aura server running at http://localhost:${PORT}`);
  });
}

startServer();
