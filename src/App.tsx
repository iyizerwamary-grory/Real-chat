/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Home, 
  Search, 
  MessageCircle, 
  User, 
  PlusSquare, 
  Heart, 
  Send, 
  Sparkles, 
  MoreHorizontal,
  ArrowLeft,
  Image as ImageIcon,
  X,
  Camera,
  LogOut,
  Upload,
  Mic,
  Paperclip,
  Reply,
  Forward,
  Shield,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Bell,
  ShieldAlert
} from 'lucide-react';
import { cn, type User as UserType, type Post, type Message, type Comment, type Notification } from './lib/utils';
import { summarizeChat } from './services/geminiService';

// --- Types ---
interface Story {
  id: string;
  user_id: string;
  image_url: string;
  username: string;
  avatar_url: string;
  seen?: number;
}

const STICKERS = [
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f600/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f60d/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f602/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f44d/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f4af/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f680/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/2728/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f973/512.gif',
  'https://fonts.gstatic.com/s/e/notoemoji/latest/1f48e/512.gif',
];

const StickerPicker = ({ onSelect, onClose }: { onSelect: (url: string) => void, onClose: () => void }) => (
  <div className="absolute bottom-full mb-4 left-0 glass-morphism p-4 rounded-3xl grid grid-cols-4 gap-2 z-50 animate-in fade-in slide-in-from-bottom-2">
    {STICKERS.map(url => (
      <button 
        key={url} 
        onClick={() => { onSelect(url); onClose(); }}
        className="w-12 h-12 hover:scale-110 transition-transform"
      >
        <img src={url} className="w-full h-full object-contain" alt="sticker" />
      </button>
    ))}
  </div>
);

// --- SEO Helper ---
const MetaTags = ({ title, description, image }: { title: string, description: string, image?: string }) => {
  useEffect(() => {
    document.title = `${title} | Aura`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', description);
    
    // Open Graph
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);
    
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', description);
    
    if (image) {
      const ogImage = document.querySelector('meta[property="og:image"]');
      if (ogImage) ogImage.setAttribute('content', image);
    }
  }, [title, description, image]);
  return null;
};

// --- Components ---

const Navbar = ({ activeTab, setActiveTab, unreadCount, notifCount }: { activeTab: string, setActiveTab: (t: string) => void, unreadCount: number, notifCount: number }) => (
  <nav className="fixed bottom-0 left-0 right-0 z-50 glass-morphism px-6 py-4 md:top-0 md:bottom-auto md:left-0 md:w-20 md:h-screen md:flex-col md:justify-center md:gap-8 flex justify-between items-center">
    <NavItem icon={Home} active={activeTab === 'feed'} onClick={() => setActiveTab('feed')} />
    <NavItem icon={Search} active={activeTab === 'explore'} onClick={() => setActiveTab('explore')} />
    <NavItem icon={PlusSquare} active={activeTab === 'create'} onClick={() => setActiveTab('create')} />
    <NavItem 
      icon={Bell} 
      active={activeTab === 'notifications'} 
      onClick={() => setActiveTab('notifications')} 
      badge={notifCount > 0 ? notifCount : undefined}
    />
    <NavItem 
      icon={MessageCircle} 
      active={activeTab === 'chat'} 
      onClick={() => setActiveTab('chat')} 
      badge={unreadCount > 0 ? unreadCount : undefined}
    />
    <NavItem icon={User} active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} />
  </nav>
);

const NavItem = ({ icon: Icon, active, onClick, badge }: { icon: any, active: boolean, onClick: () => void, badge?: number }) => (
  <button 
    onClick={onClick}
    className={cn(
      "p-2 rounded-full transition-all duration-300 relative",
      active ? "text-aura-accent scale-110" : "text-white/50 hover:text-white"
    )}
  >
    <Icon size={24} strokeWidth={active ? 2.5 : 2} />
    {badge !== undefined && (
      <span className="absolute -top-1 -right-1 bg-aura-accent text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-aura-bg">
        {badge > 9 ? '9+' : badge}
      </span>
    )}
  </button>
);

const FeedItem = ({ post, currentUser, onLike, onUserClick, onMessage }: { post: Post & { like_count: number, is_liked: number }, currentUser: UserType, onLike: (id: string) => void, onUserClick: (id: string) => void, onMessage: (user: UserType) => void }) => {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showStickers, setShowStickers] = useState(false);

  useEffect(() => {
    if (showComments) {
      fetch(`/api/posts/${post.id}/comments`)
        .then(res => res.json())
        .then(setComments);
    }
  }, [showComments, post.id]);

  const handleCommentSubmit = async (e?: React.FormEvent, stickerUrl?: string) => {
    if (e) e.preventDefault();
    if (!stickerUrl && !commentInput.trim() || isSubmitting) return;
    setIsSubmitting(true);
    const res = await fetch(`/api/posts/${post.id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        user_id: currentUser.id, 
        content: stickerUrl ? '' : commentInput,
        sticker_url: stickerUrl || null
      })
    });
    if (res.ok) {
      const newComment = await res.json();
      setComments(prev => [...prev, newComment]);
      setCommentInput('');
    }
    setIsSubmitting(false);
  };
  // Structured Data for SEO
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SocialMediaPosting",
    "headline": post.caption,
    "image": post.image_url,
    "datePublished": post.created_at,
    "author": {
      "@type": "Person",
      "name": post.display_name,
      "alternateName": post.username
    },
    "interactionStatistic": {
      "@type": "InteractionCounter",
      "interactionType": "https://schema.org/LikeAction",
      "userInteractionCount": post.like_count
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="mb-12 group"
    >
      <script type="application/ld+json">
        {JSON.stringify(jsonLd)}
      </script>
      <div className="flex items-center gap-3 mb-4 px-4">
      <button onClick={() => onUserClick(post.user_id)} className="hover:scale-110 transition-transform">
        <img src={post.avatar_url} className="w-10 h-10 rounded-full border border-white/10" alt={post.username} />
      </button>
      <div className="cursor-pointer" onClick={() => onUserClick(post.user_id)}>
        <h3 className="font-medium text-sm hover:text-aura-accent transition-colors">{post.display_name}</h3>
        <p className="text-xs text-white/40">@{post.username}</p>
      </div>
      <button className="ml-auto text-white/40 hover:text-white">
        <MoreHorizontal size={20} />
      </button>
    </div>
    
    <div className="relative aspect-[4/5] overflow-hidden rounded-3xl mx-2">
      <img 
        src={post.image_url} 
        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
        alt="Post content"
        referrerPolicy="no-referrer"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
    </div>

    <div className="mt-4 px-6">
      <div className="flex gap-4 mb-2">
        <button 
          onClick={() => onLike(post.id)}
          className={cn("transition-colors", post.is_liked ? "text-aura-accent" : "text-white/80 hover:text-aura-accent")}
        >
          <Heart size={24} fill={post.is_liked ? "currentColor" : "none"} />
        </button>
          <button 
            onClick={() => setShowComments(!showComments)} 
            className={cn("transition-colors", showComments ? "text-aura-accent" : "text-white/80 hover:text-aura-accent")}
          >
            <MessageCircle size={24} />
          </button>
        <button 
          onClick={() => {
            navigator.clipboard.writeText(`${window.location.origin}/posts/${post.id}`);
            alert('Link copied to clipboard!');
          }}
          className="text-white/80 hover:text-aura-accent transition-colors"
        >
          <Send size={24} />
        </button>
      </div>
      <p className="text-xs font-bold mb-2">{post.like_count} likes</p>
      <p className="text-sm leading-relaxed">
        <span className="font-bold mr-2">{post.username}</span>
        <span className="text-white/80">{post.caption}</span>
      </p>
      <p className="text-[10px] text-white/30 uppercase tracking-widest mt-2">
        {new Date(post.created_at).toLocaleDateString()}
      </p>

      {/* Comments Section */}
      <AnimatePresence>
        {showComments && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="mt-6 overflow-hidden"
          >
            <div className="space-y-4 mb-4 max-h-60 overflow-y-auto hide-scrollbar pr-2">
              {comments.map(comment => (
                <div key={comment.id} className="flex gap-3">
                  <img src={comment.avatar_url} className="w-6 h-6 rounded-full" alt="" />
                  <div className="flex-1">
                    <div className="text-xs">
                      <span className="font-bold mr-2">{comment.username}</span>
                      {comment.sticker_url ? (
                        <img src={comment.sticker_url} className="w-16 h-16 object-contain mt-1" alt="sticker" />
                      ) : (
                        <span className="text-white/80">{comment.content}</span>
                      )}
                    </div>
                    <p className="text-[8px] text-white/20 mt-1">{new Date(comment.created_at).toLocaleTimeString()}</p>
                  </div>
                </div>
              ))}
              {comments.length === 0 && <p className="text-xs text-white/20 italic">No whispers yet...</p>}
            </div>
            <form onSubmit={handleCommentSubmit} className="flex gap-2 relative">
              <button 
                type="button"
                onClick={() => setShowStickers(!showStickers)}
                className={cn("p-2 rounded-full transition-colors", showStickers ? "text-aura-accent" : "text-white/40 hover:text-white")}
              >
                <Sparkles size={16} />
              </button>
              {showStickers && (
                <StickerPicker 
                  onSelect={(url) => handleCommentSubmit(undefined, url)} 
                  onClose={() => setShowStickers(false)} 
                />
              )}
              <input 
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Add a whisper..."
                className="flex-1 bg-white/5 border border-white/10 rounded-full px-4 py-2 text-xs focus:outline-none focus:border-aura-accent"
              />
              <button 
                type="submit"
                disabled={!commentInput.trim() || isSubmitting}
                className="text-aura-accent text-xs font-bold disabled:opacity-50"
              >
                Post
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  </motion.div>
);
};

const AdminPanel = ({ currentUser }: { currentUser: UserType }) => {
  const [activeTab, setActiveTab] = useState<'users' | 'posts' | 'stories'>('users');
  const [users, setUsers] = useState<UserType[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [stories, setStories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    const [uRes, pRes, sRes] = await Promise.all([
      fetch('/api/admin/users'),
      fetch('/api/posts'),
      fetch('/api/stories')
    ]);
    const [uData, pData, sData] = await Promise.all([
      uRes.json(),
      pRes.json(),
      sRes.json()
    ]);
    setUsers(uData);
    setPosts(pData);
    setStories(sData);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleDeleteUser = async (id: string) => {
    if (!confirm('Are you sure you want to delete this user? All their data will be removed.')) return;
    const res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE' });
    if (res.ok) fetchData();
  };

  const handleDeletePost = async (id: string) => {
    if (!confirm('Delete this aura?')) return;
    const res = await fetch(`/api/admin/posts/${id}`, { method: 'DELETE' });
    if (res.ok) fetchData();
  };

  const handleDeleteStory = async (id: string) => {
    if (!confirm('Delete this story?')) return;
    const res = await fetch(`/api/admin/stories/${id}`, { method: 'DELETE' });
    if (res.ok) fetchData();
  };

  const handleToggleAdmin = async (id: string, isAdmin: boolean) => {
    const res = await fetch(`/api/admin/users/${id}/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_admin: !isAdmin })
    });
    if (res.ok) fetchData();
  };

  if (loading) return <div className="p-8 text-center text-white/40">Loading users...</div>;

  return (
    <div className="p-6">
      <header className="mb-8">
        <h1 className="font-display text-4xl font-black italic tracking-tighter">Admin Control</h1>
        <p className="text-white/40 text-xs uppercase tracking-[0.3em] mt-2">Manage Pulse Content</p>
      </header>

      <div className="flex gap-4 mb-6 overflow-x-auto hide-scrollbar">
        {(['users', 'posts', 'stories'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-4 py-2 rounded-full text-sm font-medium capitalize whitespace-nowrap transition-all",
              activeTab === tab ? "bg-aura-accent text-white" : "bg-white/5 text-white/40 hover:bg-white/10"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {activeTab === 'users' && users.map(user => (
          <div key={user.id} className="glass-morphism p-4 rounded-3xl flex items-center gap-4">
            <img src={user.avatar_url} className="w-12 h-12 rounded-full border border-white/10" alt="" />
            <div className="flex-1">
              <h3 className="font-bold flex items-center gap-2">
                {user.display_name}
                {user.is_admin === 1 && <Shield size={14} className="text-aura-accent" />}
              </h3>
              <p className="text-xs text-white/40">@{user.username}</p>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={() => handleToggleAdmin(user.id, user.is_admin === 1)}
                className={cn(
                  "p-2 rounded-full transition-colors",
                  user.is_admin === 1 ? "bg-aura-accent/20 text-aura-accent" : "bg-white/5 text-white/40 hover:text-white"
                )}
                title={user.is_admin === 1 ? "Remove Admin" : "Make Admin"}
              >
                <Shield size={18} />
              </button>
              {user.id !== currentUser.id && (
                <button 
                  onClick={() => handleDeleteUser(user.id)}
                  className="p-2 bg-red-500/10 text-red-500 rounded-full hover:bg-red-500/20 transition-colors"
                  title="Delete User"
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
          </div>
        ))}
        
        {activeTab === 'posts' && posts.map(post => (
          <div key={post.id} className="glass-morphism p-4 rounded-3xl flex items-center gap-4">
            <img src={post.image_url} className="w-16 h-16 rounded-xl object-cover" alt="" />
            <div className="flex-1">
              <p className="text-sm line-clamp-1">{post.caption}</p>
              <p className="text-xs text-white/40">By {post.display_name}</p>
            </div>
            <button 
              onClick={() => handleDeletePost(post.id)}
              className="p-2 bg-red-500/10 text-red-500 rounded-full hover:bg-red-500/20 transition-colors"
              title="Delete Post"
            >
              <Trash2 size={18} />
            </button>
          </div>
        ))}

        {activeTab === 'stories' && stories.map(story => (
          <div key={story.id} className="glass-morphism p-4 rounded-3xl flex items-center gap-4">
            <img src={story.image_url} className="w-12 h-12 rounded-full border-2 border-aura-accent object-cover" alt="" />
            <div className="flex-1">
              <p className="text-sm font-medium">Story by {story.username}</p>
              <p className="text-xs text-white/40">Expires: {new Date(story.expires_at).toLocaleString()}</p>
            </div>
            <button 
              onClick={() => handleDeleteStory(story.id)}
              className="p-2 bg-red-500/10 text-red-500 rounded-full hover:bg-red-500/20 transition-colors"
              title="Delete Story"
            >
              <Trash2 size={18} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

const ChatWindow = ({ currentUser, selectedUser, onBack }: { currentUser: UserType, selectedUser: UserType, onBack: () => void }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  
  const socketRef = useRef<WebSocket | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`/api/messages/${currentUser.id}/${selectedUser.id}`)
      .then(res => res.json())
      .then(setMessages);

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}`);
    socketRef.current = socket;

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'auth', userId: currentUser.id }));
    };

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'chat') {
        const isFromSelected = data.sender_id === selectedUser.id && data.receiver_id === currentUser.id;
        const isToSelected = data.sender_id === currentUser.id && data.receiver_id === selectedUser.id;
        if (isFromSelected || isToSelected) {
          setMessages(prev => [...prev, data]);
          if (isFromSelected) {
            fetch(`/api/messages/${data.id}/read`, { method: 'POST' });
          }
        }
      }
    };

    return () => socket.close();
  }, [selectedUser.id]);

  useEffect(() => {
    let interval: any;
    if (isRecording) {
      interval = setInterval(() => setRecordingTime(prev => prev + 1), 1000);
    } else {
      setRecordingTime(0);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
  }, [messages]);

  const sendMessage = (content?: string, attachment?: { url: string, type: string }) => {
    if ((!input.trim() && !content && !attachment) || !socketRef.current) return;
    socketRef.current.send(JSON.stringify({
      type: 'chat',
      senderId: currentUser.id,
      receiverId: selectedUser.id,
      content: content || input,
      replyToId: replyTo?.id,
      attachmentUrl: attachment?.url,
      attachmentType: attachment?.type
    }));
    setInput('');
    setReplyTo(null);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const formData = new FormData();
        formData.append('file', audioBlob, 'voice.webm');
        
        setIsUploading(true);
        const res = await fetch('/api/upload', { method: 'POST', body: formData });
        const data = await res.json();
        setIsUploading(false);
        
        sendMessage('', { url: data.url, type: 'voice' });
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error("Error accessing microphone:", err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    
    setIsUploading(true);
    const res = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await res.json();
    setIsUploading(false);
    
    const type = file.type.startsWith('image/') ? 'image' : 'file';
    sendMessage('', { url: data.url, type });
  };

  const handleSummarize = async () => {
    setIsSummarizing(true);
    const chatData = messages.map(m => ({
      sender: m.sender_id === currentUser.id ? 'Me' : selectedUser.display_name,
      content: m.content || (m.attachment_type === 'voice' ? '[Voice Message]' : '[Attachment]')
    }));
    const result = await summarizeChat(chatData);
    setSummary(result);
    setIsSummarizing(false);
  };

  return (
    <motion.div 
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      className="fixed inset-0 z-50 bg-aura-bg flex flex-col"
    >
      <header className="glass-morphism p-4 flex items-center gap-4">
        <button onClick={onBack} className="p-2 hover:bg-white/10 rounded-full"><ArrowLeft size={20} /></button>
        <img src={selectedUser.avatar_url} className="w-10 h-10 rounded-full" alt="" />
        <div>
          <h3 className="font-medium">{selectedUser.display_name}</h3>
          <p className="text-xs text-green-400">Online</p>
        </div>
        <button 
          onClick={async () => {
            if (confirm(`Block ${selectedUser.display_name}? You won't see each other in messages.`)) {
              await fetch('/api/blocks', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ blockerId: currentUser.id, blockedId: selectedUser.id })
              });
              onBack();
            }
          }}
          className="ml-auto p-2 text-white/40 hover:text-red-500 rounded-full transition-colors"
          title="Block User"
        >
          <ShieldAlert size={20} />
        </button>
        <button 
          onClick={handleSummarize}
          disabled={isSummarizing}
          className="p-2 text-aura-accent hover:bg-aura-accent/10 rounded-full transition-colors"
          title="AI Summary"
        >
          <Sparkles size={20} className={isSummarizing ? "animate-pulse" : ""} />
        </button>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4 hide-scrollbar">
        {summary && (
          <div className="p-4 rounded-2xl bg-aura-accent/10 border border-aura-accent/20 text-sm text-aura-accent italic mb-6">
            <div className="flex items-center gap-2 mb-1 font-bold not-italic">
              <Sparkles size={14} /> Aura AI Summary
            </div>
            {summary}
            <button onClick={() => setSummary(null)} className="block mt-2 text-[10px] uppercase tracking-widest opacity-60">Dismiss</button>
          </div>
        )}
        {messages.map((msg) => (
          <div 
            key={msg.id} 
            className={cn(
              "max-w-[80%] flex flex-col gap-1",
              msg.sender_id === currentUser.id ? "ml-auto items-end" : "items-start"
            )}
          >
            <div className="flex items-center gap-2 group">
              {msg.sender_id === currentUser.id && (
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={async () => {
                      if (confirm('Delete this message?')) {
                        await fetch(`/api/messages/${msg.id}?userId=${currentUser.id}`, { method: 'DELETE' });
                        setMessages(prev => prev.filter(m => m.id !== msg.id));
                      }
                    }} 
                    className="p-1 hover:bg-white/10 rounded-full text-white/40 hover:text-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                  <button onClick={() => setReplyTo(msg)} className="p-1 hover:bg-white/10 rounded-full text-white/40"><Reply size={14} /></button>
                  <button onClick={() => setForwardMessage(msg)} className="p-1 hover:bg-white/10 rounded-full text-white/40"><Forward size={14} /></button>
                </div>
              )}
              <div 
                className={cn(
                  "p-4 rounded-2xl text-sm relative",
                  msg.sender_id === currentUser.id 
                    ? "bg-aura-accent text-white rounded-tr-none" 
                    : "bg-white/10 text-white/90 rounded-tl-none"
                )}
              >
                {msg.reply_to_id && (
                  <div className="mb-2 p-2 bg-black/20 rounded-lg border-l-2 border-white/40 text-[10px] opacity-60 italic">
                    {msg.reply_content}
                  </div>
                )}
                
                {msg.attachment_type === 'image' && (
                  <img src={msg.attachment_url} className="max-w-full rounded-lg mb-2 cursor-pointer" alt="" onClick={() => window.open(msg.attachment_url, '_blank')} />
                )}
                
                {msg.attachment_type === 'voice' && (
                  <audio controls src={msg.attachment_url} className="h-8 max-w-[200px]" />
                )}
                
                {msg.attachment_type === 'file' && (
                  <a href={msg.attachment_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 p-2 bg-black/20 rounded-lg hover:bg-black/30 transition-colors">
                    <Paperclip size={14} />
                    <span className="text-[10px] truncate max-w-[100px]">Attachment</span>
                  </a>
                )}

                {msg.attachment_type === 'sticker' && (
                  <img src={msg.attachment_url} className="w-24 h-24 object-contain" alt="sticker" />
                )}

                {msg.content}
                
                <div className="text-[10px] opacity-40 mt-1 text-right flex items-center justify-end gap-1">
                  {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  {msg.sender_id === currentUser.id && (
                    msg.is_read === 1 ? <CheckCircle2 size={10} className="text-white" /> : <AlertCircle size={10} className="text-white/40" />
                  )}
                </div>
              </div>
              {msg.sender_id !== currentUser.id && (
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => setReplyTo(msg)} className="p-1 hover:bg-white/10 rounded-full text-white/40"><Reply size={14} /></button>
                  <button onClick={() => setForwardMessage(msg)} className="p-1 hover:bg-white/10 rounded-full text-white/40"><Forward size={14} /></button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <footer className="p-4 glass-morphism">
        {replyTo && (
          <div className="mb-4 p-3 bg-white/5 rounded-2xl flex items-center justify-between border-l-4 border-aura-accent">
            <div className="flex-1 min-w-0">
              <p className="text-[10px] text-aura-accent font-bold uppercase tracking-widest mb-1">Replying to</p>
              <p className="text-xs text-white/60 truncate">{replyTo.content || '[Attachment]'}</p>
            </div>
            <button onClick={() => setReplyTo(null)} className="p-1 text-white/40 hover:text-white"><X size={16} /></button>
          </div>
        )}
        
        <div className="flex items-center gap-3">
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="p-3 text-white/40 hover:text-aura-accent transition-colors"
          >
            <Paperclip size={20} />
          </button>
          <button 
            onClick={() => setShowStickers(!showStickers)}
            className={cn("p-3 transition-colors", showStickers ? "text-aura-accent" : "text-white/40 hover:text-aura-accent")}
          >
            <Sparkles size={20} />
          </button>
          <input type="file" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
          
          <div className="flex-1 relative">
            {showStickers && (
              <StickerPicker 
                onSelect={(url) => sendMessage('', { url, type: 'sticker' })} 
                onClose={() => setShowStickers(false)} 
              />
            )}
            <input 
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
              placeholder={isRecording ? "Recording voice..." : "Type a whisper..."}
              disabled={isRecording || isUploading}
              className="w-full bg-white/5 border border-white/10 rounded-full px-6 py-3 text-sm focus:outline-none focus:border-aura-accent transition-colors disabled:opacity-50"
            />
            {isRecording && (
              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2 text-aura-accent">
                <span className="w-2 h-2 bg-aura-accent rounded-full animate-pulse" />
                <span className="text-xs font-mono">{Math.floor(recordingTime / 60)}:{String(recordingTime % 60).padStart(2, '0')}</span>
              </div>
            )}
          </div>

          <button 
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onTouchStart={startRecording}
            onTouchEnd={stopRecording}
            className={cn(
              "p-3 rounded-full transition-all",
              isRecording ? "bg-aura-accent text-white scale-125" : "text-white/40 hover:text-aura-accent"
            )}
          >
            <Mic size={20} />
          </button>

          <button 
            onClick={() => sendMessage()}
            disabled={(!input.trim() && !isUploading) || isRecording}
            className="p-3 bg-aura-accent text-white rounded-full hover:scale-110 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100"
          >
            <Send size={20} />
          </button>
        </div>
      </footer>

      <AnimatePresence>
        {forwardMessage && (
          <ForwardModal 
            message={forwardMessage} 
            onClose={() => setForwardMessage(null)} 
            currentUser={currentUser}
            socketRef={socketRef}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};

const ForwardModal = ({ message, onClose, currentUser, socketRef }: { message: Message, onClose: () => void, currentUser: UserType, socketRef: React.RefObject<WebSocket | null> }) => {
  const [users, setUsers] = useState<UserType[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetch(`/api/users?userId=${currentUser.id}`)
      .then(res => res.json())
      .then(setUsers);
  }, [currentUser.id]);

  const handleForward = (receiverId: string) => {
    if (!socketRef.current) return;
    socketRef.current.send(JSON.stringify({
      type: 'chat',
      senderId: currentUser.id,
      receiverId,
      content: message.content,
      attachmentUrl: message.attachment_url,
      attachmentType: message.attachment_type
    }));
    onClose();
    alert('Message forwarded!');
  };

  const filteredUsers = users.filter(u => 
    u.id !== currentUser.id && 
    (u.username.toLowerCase().includes(search.toLowerCase()) || u.display_name.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-sm glass-morphism rounded-3xl p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="font-display text-2xl font-black italic">Forward</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white"><X size={20} /></button>
        </div>
        
        <input 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search users..."
          className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm mb-4 focus:outline-none focus:border-aura-accent"
        />

        <div className="space-y-2 max-h-60 overflow-y-auto hide-scrollbar">
          {filteredUsers.map(user => (
            <button 
              key={user.id}
              onClick={() => handleForward(user.id)}
              className="w-full flex items-center gap-3 p-3 rounded-2xl hover:bg-white/5 transition-colors"
            >
              <img src={user.avatar_url} className="w-10 h-10 rounded-full" alt="" />
              <div className="text-left">
                <p className="text-sm font-medium">{user.display_name}</p>
                <p className="text-[10px] text-white/40">@{user.username}</p>
              </div>
              <Send size={14} className="ml-auto text-aura-accent" />
            </button>
          ))}
        </div>
      </div>
    </motion.div>
  );
};

const CreateModal = ({ type, onClose, onCreated, currentUser }: { type: 'post' | 'story', onClose: () => void, onCreated: () => void, currentUser: UserType }) => {
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageUrl(reader.result as string);
      };
      reader.readAsDataURL(selectedFile);
    }
  };

  const handleSubmit = async () => {
    if (!imageUrl && !file) return;
    setLoading(true);

    let finalImageUrl = imageUrl;

    // If a file is selected, upload it first
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });
      const uploadData = await uploadRes.json();
      finalImageUrl = uploadData.url;
    }

    const endpoint = type === 'post' ? '/api/posts' : '/api/stories';
    const body = type === 'post' ? { user_id: currentUser.id, image_url: finalImageUrl, caption } : { user_id: currentUser.id, image_url: finalImageUrl };
    
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    
    setLoading(false);
    onCreated();
    onClose();
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-md glass-morphism rounded-3xl p-8 relative max-h-[90vh] overflow-y-auto">
        <button onClick={onClose} className="absolute top-4 right-4 text-white/40 hover:text-white"><X size={24} /></button>
        <h2 className="font-display text-3xl font-black italic mb-6">New {type === 'post' ? 'Aura' : 'Story'}</h2>
        
        <div className="space-y-4">
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-widest text-white/40 mb-2 block">Image URL</label>
              <input 
                value={imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  setFile(null); // Clear file if URL is entered
                }}
                placeholder="https://..." 
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-aura-accent transition-colors"
              />
            </div>
            <div className="flex flex-col justify-end">
              <button 
                onClick={() => fileInputRef.current?.click()}
                className="p-3 bg-white/5 border border-white/10 rounded-xl text-white/40 hover:text-aura-accent transition-colors"
                title="Upload from files"
              >
                <Upload size={20} />
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                accept="image/*"
              />
            </div>
          </div>
          {type === 'post' && (
            <div>
              <label className="text-[10px] uppercase tracking-widest text-white/40 mb-2 block">Caption</label>
              <textarea 
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="What's on your mind?" 
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-aura-accent transition-colors h-24 resize-none"
              />
            </div>
          )}
          
          {imageUrl && (
            <div className="aspect-square rounded-2xl overflow-hidden border border-white/10">
              <img src={imageUrl} className="w-full h-full object-cover" alt="Preview" />
            </div>
          )}

          <button 
            onClick={handleSubmit}
            disabled={loading || !imageUrl}
            className="w-full bg-aura-accent text-white font-bold py-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50 disabled:scale-100"
          >
            {loading ? 'Sharing...' : 'Share Aura'}
          </button>
        </div>
      </div>
    </motion.div>
  );
};

const LoginScreen = ({ onLogin }: { onLogin: (user: UserType) => void }) => {
  const [isSignup, setIsSignup] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const endpoint = isSignup ? '/api/signup' : '/api/login';
    const body = isSignup ? { username, password, display_name: displayName } : { username, password };
    
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    
    const data = await res.json();
    if (res.ok) {
      onLogin(data);
    } else {
      setError(data.error);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md text-center">
        <h1 className="font-display text-6xl font-black italic tracking-tighter mb-2">Real Chat</h1>
        <p className="text-white/40 text-xs uppercase tracking-[0.4em] mb-12">Visual Discovery & Whispers</p>
        
        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          {isSignup && (
            <div>
              <label className="text-[10px] uppercase tracking-widest text-white/40 mb-2 block">Display Name</label>
              <input 
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-aura-accent transition-colors"
              />
            </div>
          )}
          <div>
            <label className="text-[10px] uppercase tracking-widest text-white/40 mb-2 block">Username</label>
            <input 
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-aura-accent transition-colors"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase tracking-widest text-white/40 mb-2 block">Password</label>
            <input 
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-aura-accent transition-colors"
            />
          </div>
          
          {error && <p className="text-aura-accent text-xs">{error}</p>}

          <button className="w-full bg-white text-black font-bold py-4 rounded-xl hover:scale-[1.02] active:scale-[0.98] transition-all mt-4">
            {isSignup ? 'Create Account' : 'Enter Aura'}
          </button>
        </form>

        <button 
          onClick={() => setIsSignup(!isSignup)}
          className="mt-8 text-xs text-white/40 hover:text-white transition-colors"
        >
          {isSignup ? 'Already have an account? Login' : "Don't have an account? Sign up"}
        </button>
      </div>
    </div>
  );
};

const StoryViewer = ({ story, stories, onNext, onPrev, onClose }: { story: Story, stories: Story[], onNext: () => void, onPrev: () => void, onClose: () => void }) => (
  <motion.div 
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    className="fixed inset-0 z-[120] bg-black flex flex-col"
  >
    <div className="absolute top-0 left-0 right-0 p-6 flex flex-col gap-4 z-10 bg-gradient-to-b from-black/60 to-transparent">
      <div className="flex gap-1 w-full mb-2">
        {stories.map((s, i) => (
          <div key={s.id} className="h-1 flex-1 bg-white/20 rounded-full overflow-hidden">
            <div className={cn(
              "h-full bg-aura-accent transition-all duration-300",
              stories.indexOf(story) > i ? "w-full" : stories.indexOf(story) === i ? "w-full" : "w-0"
            )} />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-4">
        <img src={story.avatar_url} className="w-10 h-10 rounded-full border border-white/20" alt="" />
        <div className="flex-1">
          <h3 className="font-medium text-sm">{story.username}</h3>
          <p className="text-[10px] text-white/60">Story</p>
        </div>
        <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full"><X size={24} /></button>
      </div>
    </div>
    <div className="flex-1 flex items-center justify-center relative">
      <div className="absolute inset-y-0 left-0 w-1/4 z-10 cursor-pointer" onClick={onPrev} />
      <div className="absolute inset-y-0 right-0 w-1/4 z-10 cursor-pointer" onClick={onNext} />
      <img src={story.image_url} className="max-w-full max-h-full object-contain" alt="Story" />
    </div>
    <div className="h-1 bg-white/20 w-full absolute top-0 hidden">
      <motion.div 
        initial={{ width: 0 }}
        animate={{ width: '100%' }}
        transition={{ duration: 5, ease: "linear" }}
        onAnimationComplete={onNext}
        className="h-full bg-aura-accent"
      />
    </div>
  </motion.div>
);

const UserProfileModal = ({ user, currentUser, onClose, onMessage, onFollowChange }: { user: UserType & { posts?: Post[] }, currentUser: UserType, onClose: () => void, onMessage: (user: UserType) => void, onFollowChange?: (following: boolean) => void }) => {
  const [followStatus, setFollowStatus] = useState({ is_following: false, follows_me: false, followers_count: 0, following_count: 0 });

  useEffect(() => {
    fetch(`/api/users/${user.id}/follow-status?follower_id=${currentUser.id}`)
      .then(res => res.json())
      .then(setFollowStatus);
  }, [user.id, currentUser.id]);

  const handleFollow = async () => {
    const res = await fetch(`/api/users/${user.id}/follow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ follower_id: currentUser.id })
    });
    if (res.ok) {
      const data = await res.json();
      setFollowStatus(prev => ({
        ...prev,
        is_following: data.following,
        followers_count: data.following ? prev.followers_count + 1 : prev.followers_count - 1
      }));
      if (onFollowChange) onFollowChange(data.following);
    }
  };

  const getFollowButtonText = () => {
    if (followStatus.is_following) return 'Following';
    if (followStatus.follows_me) return 'Follow Back';
    return 'Follow';
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] bg-black/95 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-lg glass-morphism rounded-3xl p-8 relative max-h-[90vh] overflow-y-auto hide-scrollbar">
        <button onClick={onClose} className="absolute top-4 right-4 text-white/40 hover:text-white"><X size={24} /></button>
        
        <div className="text-center mb-8">
          <img src={user.avatar_url} className="w-24 h-24 rounded-full mx-auto border-4 border-aura-accent/20 p-1 mb-4" alt="" />
          <h2 className="font-display text-3xl font-black italic">{user.display_name}</h2>
          <p className="text-white/40 text-sm">@{user.username}</p>
          {followStatus.follows_me && <span className="text-[10px] bg-white/10 px-2 py-1 rounded-full text-white/40 mt-2 inline-block">Follows you</span>}
          <p className="text-white/80 mt-4 text-sm max-w-xs mx-auto">{user.bio}</p>
          
          <div className="flex gap-3 justify-center mt-6">
            {currentUser.id !== user.id && (
              <button 
                onClick={handleFollow}
                className={cn(
                  "px-8 py-3 rounded-full text-sm font-bold transition-all hover:scale-105",
                  followStatus.is_following 
                    ? "bg-white/10 text-white border border-white/20" 
                    : "bg-white text-black"
                )}
              >
                {getFollowButtonText()}
              </button>
            )}
            <button 
              onClick={() => {
                onMessage(user);
                onClose();
              }}
              className="px-8 py-3 bg-aura-accent rounded-full text-sm font-bold hover:scale-105 transition-transform flex items-center gap-2"
            >
              <MessageCircle size={18} /> Whisper
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-6 mb-8 text-center">
          <div>
            <div className="font-bold text-xl">{user.posts?.length || 0}</div>
            <div className="text-[10px] text-white/30 uppercase tracking-widest">Auras</div>
          </div>
          <div>
            <div className="font-bold text-xl">{followStatus.followers_count}</div>
            <div className="text-[10px] text-white/30 uppercase tracking-widest">Followers</div>
          </div>
          <div>
            <div className="font-bold text-xl">{followStatus.following_count}</div>
            <div className="text-[10px] text-white/30 uppercase tracking-widest">Following</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {user.posts?.map(post => (
            <div key={post.id} className="aspect-square rounded-xl bg-white/5 overflow-hidden">
              <img src={post.image_url} className="w-full h-full object-cover" alt="" />
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
};

// --- Main App ---

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserType | null>(() => {
    const saved = localStorage.getItem('aura_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [activeTab, setActiveTab] = useState<string>('feed');
  const [posts, setPosts] = useState<(Post & { like_count: number, is_liked: number })[]>([]);
  const [stories, setStories] = useState<Story[]>([]);
  const [users, setUsers] = useState<UserType[]>([]);
  const [chatUsers, setChatUsers] = useState<UserType[]>([]);
  const [selectedChatUser, setSelectedChatUser] = useState<UserType | null>(null);
  const [showCreateModal, setShowCreateModal] = useState<'post' | 'story' | null>(null);
  const [selectedProfileUser, setSelectedProfileUser] = useState<(UserType & { posts?: Post[] }) | null>(null);
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentUserStats, setCurrentUserStats] = useState({ followers_count: 0, following_count: 0 });
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadBySender, setUnreadBySender] = useState<Record<string, number>>({});
  const [notifCount, setNotifCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const fetchUnreadCount = async () => {
    if (!currentUser) return;
    const res = await fetch(`/api/messages/unread-count/${currentUser.id}`);
    const data = await res.json();
    setUnreadCount(data.count);
    setUnreadBySender(data.bySender || {});
  };

  const fetchNotifCount = async () => {
    if (!currentUser) return;
    const res = await fetch(`/api/notifications/unread-count/${currentUser.id}`);
    const data = await res.json();
    setNotifCount(data.count);
  };

  const fetchNotifications = async () => {
    if (!currentUser) return;
    const res = await fetch(`/api/notifications/${currentUser.id}`);
    const data = await res.json();
    setNotifications(data);
    
    // Mark as read when viewing
    if (activeTab === 'notifications') {
      await fetch(`/api/notifications/${currentUser.id}/read`, { method: 'POST' });
      setNotifCount(0);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchUnreadCount();
      fetchNotifCount();
      const interval = setInterval(() => {
        fetchUnreadCount();
        fetchNotifCount();
      }, 10000);
      return () => clearInterval(interval);
    }
  }, [currentUser]);

  useEffect(() => {
    if (activeTab === 'notifications') {
      fetchNotifications();
    }
  }, [activeTab, currentUser]);

  useEffect(() => {
    if (!currentUser) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}`);

    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'auth', userId: currentUser.id }));
    };

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'notification') {
        setNotifCount(prev => prev + 1);
        if (activeTab === 'notifications') {
          fetchNotifications();
        }
      } else if (data.type === 'chat') {
        fetchUnreadCount();
      }
    };

    return () => socket.close();
  }, [currentUser, activeTab]);

  useEffect(() => {
    if (currentUser) {
      fetch(`/api/users/${currentUser.id}/follow-status?follower_id=${currentUser.id}`)
        .then(res => res.json())
        .then(setCurrentUserStats);
    }
  }, [currentUser]);

  const filteredPosts = posts.filter(p => 
    p.caption.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.display_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredUsers = users.filter(u => 
    u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.display_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const fetchUserProfile = async (userId: string) => {
    const res = await fetch(`/api/users/${userId}`);
    const data = await res.json();
    setSelectedProfileUser(data);
  };

  const fetchData = () => {
    if (!currentUser) return;
    fetch(`/api/posts?userId=${currentUser.id}`).then(res => res.json()).then(setPosts);
    fetch(`/api/stories?userId=${currentUser.id}`).then(res => res.json()).then(setStories);
    fetch(`/api/users?userId=${currentUser.id}`).then(res => res.json()).then(setUsers);
    fetch(`/api/chats/users/${currentUser.id}`).then(res => res.json()).then(setChatUsers);
  };

  useEffect(() => {
    fetchData();
  }, [currentUser, activeTab]);

  const handleNextStory = () => {
    const currentIndex = stories.findIndex(s => s.id === selectedStory?.id);
    if (currentIndex < stories.length - 1) {
      const nextStory = stories[currentIndex + 1];
      setSelectedStory(nextStory);
      if (nextStory.seen !== 1 && currentUser) {
        fetch(`/api/stories/${nextStory.id}/seen`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUser.id })
        }).then(() => {
          setStories(prev => prev.map(story => story.id === nextStory.id ? { ...story, seen: 1 } : story));
        });
      }
    } else {
      setSelectedStory(null);
    }
  };

  const handlePrevStory = () => {
    const currentIndex = stories.findIndex(s => s.id === selectedStory?.id);
    if (currentIndex > 0) {
      setSelectedStory(stories[currentIndex - 1]);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('aura_user');
  };

  const handleLogin = (user: UserType) => {
    setCurrentUser(user);
    localStorage.setItem('aura_user', JSON.stringify(user));
  };

  const handleLike = async (postId: string) => {
    if (!currentUser) return;
    const res = await fetch(`/api/posts/${postId}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: currentUser.id })
    });
    if (res.ok) {
      fetchData();
    }
  };

  if (!currentUser) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  return (
    <div className="min-h-screen pb-24 md:pb-0 md:pl-20">
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-aura-accent/20 blur-[120px] rounded-full" />
        <div className="absolute bottom-[10%] right-[-10%] w-[30%] h-[30%] bg-blue-500/10 blur-[100px] rounded-full" />
      </div>

      <Navbar activeTab={activeTab} setActiveTab={setActiveTab} unreadCount={unreadCount} notifCount={notifCount} />
      
      <MetaTags 
        title={activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} 
        description="Real Chat - Visual Discovery & Whispers. Share your moments and chat with friends."
      />

      <main className="max-w-2xl mx-auto pt-8">
        <AnimatePresence mode="wait">
          {activeTab === 'feed' && (
            <motion.div 
              key="feed"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-4"
            >
              <header className="mb-12 px-4 flex justify-between items-end">
                <div>
                  <h1 className="font-display text-5xl font-black italic tracking-tighter">Real Chat</h1>
                  <p className="text-white/40 text-xs uppercase tracking-[0.3em] mt-2">Visual Discovery</p>
                </div>
                <button onClick={() => setShowCreateModal('story')} className="p-3 bg-white/5 rounded-full border border-white/10 text-aura-accent hover:scale-110 transition-transform">
                  <Camera size={20} />
                </button>
              </header>
              
              <div className="flex gap-4 overflow-x-auto hide-scrollbar mb-12 px-4">
                <button 
                  onClick={() => setShowCreateModal('story')}
                  className="flex-shrink-0 text-center"
                >
                  <div className="w-16 h-16 rounded-full p-[2px] bg-white/10 mb-2 flex items-center justify-center border border-dashed border-white/20">
                    <PlusSquare size={20} className="text-white/40" />
                  </div>
                  <span className="text-[10px] text-white/40 truncate w-16 block">Your Story</span>
                </button>
                {stories.map(s => (
                  <button 
                    key={s.id} 
                    onClick={() => {
                      setSelectedStory(s);
                      if (s.seen !== 1 && currentUser) {
                        fetch(`/api/stories/${s.id}/seen`, {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ userId: currentUser.id })
                        }).then(() => {
                          setStories(prev => prev.map(story => story.id === s.id ? { ...story, seen: 1 } : story));
                        });
                      }
                    }}
                    className="flex-shrink-0 text-center hover:scale-105 transition-transform"
                  >
                    <div className={cn(
                      "w-16 h-16 rounded-full p-[2px] mb-2",
                      s.seen === 1 ? "bg-white/10" : "bg-gradient-to-tr from-aura-accent to-yellow-400"
                    )}>
                      <img src={s.avatar_url} className="w-full h-full rounded-full border-2 border-aura-bg object-cover" alt="" />
                    </div>
                    <span className="text-[10px] text-white/60 truncate w-16 block">{s.username}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                {posts.map(post => (
                  <FeedItem 
                    key={post.id} 
                    post={post} 
                    currentUser={currentUser} 
                    onLike={handleLike} 
                    onUserClick={fetchUserProfile} 
                    onMessage={(user) => {
                      setSelectedChatUser(user);
                      setActiveTab('chat');
                    }}
                  />
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'notifications' && (
            <motion.div 
              key="notifications"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6"
            >
              <header className="mb-8">
                <h1 className="font-display text-4xl font-black italic tracking-tighter">Activity</h1>
                <p className="text-white/40 text-xs uppercase tracking-[0.3em] mt-2">Pulse Updates</p>
              </header>

              <div className="space-y-4">
                {notifications.length === 0 ? (
                  <div className="text-center py-20 text-white/20">
                    <Bell size={48} className="mx-auto mb-4 opacity-10" />
                    <p>No activity yet</p>
                  </div>
                ) : (
                  notifications.map(notif => (
                    <div 
                      key={notif.id} 
                      className={cn(
                        "flex items-center gap-4 p-4 rounded-3xl transition-colors",
                        notif.is_read === 0 ? "bg-aura-accent/5 border border-aura-accent/10" : "hover:bg-white/5"
                      )}
                    >
                      <img 
                        src={notif.avatar_url} 
                        className="w-12 h-12 rounded-full border border-white/10 cursor-pointer" 
                        alt="" 
                        onClick={() => fetchUserProfile(notif.actor_id)}
                      />
                      <div className="flex-1">
                        <p className="text-sm">
                          <span className="font-bold cursor-pointer hover:text-aura-accent" onClick={() => fetchUserProfile(notif.actor_id)}>
                            {notif.display_name}
                          </span>
                          <span className="text-white/60 ml-1">
                            {notif.type === 'follow' && 'started following you'}
                            {notif.type === 'like' && 'liked your aura'}
                            {notif.type === 'comment' && `commented: "${notif.content}"`}
                          </span>
                        </p>
                        <p className="text-[10px] text-white/20 uppercase tracking-widest mt-1">
                          {new Date(notif.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      {notif.post_image && (
                        <img src={notif.post_image} className="w-12 h-12 rounded-xl object-cover border border-white/10" alt="" />
                      )}
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {activeTab === 'explore' && (
            <motion.div 
              key="explore"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6"
            >
              <header className="mb-8">
                <h1 className="font-display text-4xl font-black italic tracking-tighter">Echoes</h1>
                <p className="text-white/40 text-xs uppercase tracking-[0.3em] mt-2">Global Pulse</p>
              </header>
              
              <div className="mb-8 relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20" size={18} />
                <input 
                  type="text"
                  placeholder="Search likes or users..."
                  className="w-full bg-white/5 border border-white/10 rounded-2xl pl-12 pr-4 py-4 text-sm focus:outline-none focus:border-aura-accent transition-colors"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {searchQuery && filteredUsers.length > 0 && (
                <div className="mb-8 space-y-2">
                  <h3 className="text-[10px] uppercase tracking-widest text-white/40 px-2 mb-4">Users</h3>
                  {filteredUsers.map(user => (
                    <div key={user.id} className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-white/5 transition-colors group">
                      <button 
                        onClick={() => fetchUserProfile(user.id)}
                        className="flex items-center gap-4 flex-1"
                      >
                        <img src={user.avatar_url} className="w-10 h-10 rounded-full" alt="" />
                        <div className="text-left">
                          <div className="text-sm font-medium">{user.display_name}</div>
                          <div className="text-xs text-white/40">@{user.username}</div>
                        </div>
                      </button>
                      {currentUser.id !== user.id && (
                        <button 
                          onClick={() => fetchUserProfile(user.id)}
                          className="text-[10px] uppercase tracking-widest font-bold px-4 py-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors"
                        >
                          View
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                {(searchQuery ? filteredPosts : posts).map(post => (
                  <div 
                    key={post.id} 
                    onClick={() => fetchUserProfile(post.user_id)}
                    className="aspect-[3/4] rounded-2xl overflow-hidden relative group cursor-pointer"
                  >
                    <img src={post.image_url} className="w-full h-full object-cover" alt="" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                      <div className="flex items-center gap-1 text-sm font-bold"><Heart size={16} fill="white" /> {post.like_count}</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'create' && (
            <motion.div 
              key="create"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6 flex flex-col items-center justify-center min-h-[60vh]"
            >
              <h1 className="font-display text-4xl font-black italic tracking-tighter mb-8">Create</h1>
              <div className="grid grid-cols-2 gap-6 w-full max-w-sm">
                <button 
                  onClick={() => setShowCreateModal('post')}
                  className="aspect-square glass-morphism rounded-3xl flex flex-col items-center justify-center gap-4 hover:border-aura-accent transition-colors group"
                >
                  <PlusSquare size={40} className="text-white/20 group-hover:text-aura-accent transition-colors" />
                  <span className="text-[10px] uppercase tracking-widest font-bold">New Aura</span>
                </button>
                <button 
                  onClick={() => setShowCreateModal('story')}
                  className="aspect-square glass-morphism rounded-3xl flex flex-col items-center justify-center gap-4 hover:border-aura-accent transition-colors group"
                >
                  <Camera size={40} className="text-white/20 group-hover:text-aura-accent transition-colors" />
                  <span className="text-[10px] uppercase tracking-widest font-bold">New Story</span>
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'chat' && (
            <motion.div 
              key="chat"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6"
            >
              <header className="mb-8">
                <h1 className="font-display text-4xl font-black italic tracking-tighter">Whispers</h1>
                <p className="text-white/40 text-xs uppercase tracking-[0.3em] mt-2">Encrypted Pulse</p>
              </header>

              <div className="space-y-2">
                {chatUsers.map(user => (
                  <button 
                    key={user.id}
                    onClick={() => {
                      setSelectedChatUser(user);
                      fetchUnreadCount(); // Refresh count when opening chat
                    }}
                    className="w-full flex items-center gap-4 p-4 rounded-3xl hover:bg-white/5 transition-colors group relative"
                  >
                    <div className="relative">
                      <img src={user.avatar_url} className="w-14 h-14 rounded-full border border-white/10" alt="" />
                      <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 rounded-full border-2 border-aura-bg" />
                    </div>
                    <div className="flex-1 text-left">
                      <h3 className="font-medium group-hover:text-aura-accent transition-colors flex items-center gap-2">
                        {user.display_name}
                        {user.is_admin === 1 && <Shield size={12} className="text-aura-accent" />}
                      </h3>
                      <p className="text-xs text-white/40 truncate">Tap to start a whisper...</p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <div className="text-[10px] text-white/20 uppercase tracking-widest">Now</div>
                      {unreadBySender[user.id] > 0 && (
                        <div className="bg-aura-accent text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {unreadBySender[user.id]}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div 
              key="profile"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="px-6 text-center"
            >
              <div className="flex justify-between items-center mb-4">
                {currentUser.is_admin === 1 && (
                  <button 
                    onClick={() => setActiveTab('admin')}
                    className="p-2 rounded-full transition-colors text-white/40 hover:text-aura-accent"
                    title="Admin Panel"
                  >
                    <Shield size={20} />
                  </button>
                )}
                <button onClick={handleLogout} className="p-2 text-white/40 hover:text-aura-accent transition-colors ml-auto">
                  <LogOut size={20} />
                </button>
              </div>
              <div className="relative inline-block mb-6">
                <img src={currentUser.avatar_url} className="w-32 h-32 rounded-full border-4 border-aura-accent/20 p-1 object-cover" alt="" />
                <button 
                  onClick={() => {
                    const url = prompt("Enter new avatar URL:");
                    if (url) {
                      fetch(`/api/users/${currentUser.id}/avatar`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ avatar_url: url })
                      }).then(res => res.json()).then(data => {
                        if (data.success) {
                          setCurrentUser({ ...currentUser, avatar_url: url });
                          localStorage.setItem('aura_user', JSON.stringify({ ...currentUser, avatar_url: url }));
                        }
                      });
                    }
                  }}
                  className="absolute bottom-0 right-0 p-2 bg-aura-accent rounded-full border-4 border-aura-bg hover:scale-110 transition-transform"
                  title="Change Avatar"
                >
                  <Camera size={16} />
                </button>
              </div>
              <h1 className="font-display text-3xl font-black italic">{currentUser.display_name}</h1>
              <p className="text-white/40 text-sm mb-6">@{currentUser.username}</p>
              <p className="text-white/80 max-w-xs mx-auto text-sm leading-relaxed mb-8">{currentUser.bio}</p>
              
              <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-6 mb-8">
                <div>
                  <div className="font-bold text-xl">{posts.filter(p => p.user_id === currentUser.id).length}</div>
                  <div className="text-[10px] text-white/30 uppercase tracking-widest">Auras</div>
                </div>
                <div>
                  <div className="font-bold text-xl">{currentUserStats.followers_count}</div>
                  <div className="text-[10px] text-white/30 uppercase tracking-widest">Followers</div>
                </div>
                <div>
                  <div className="font-bold text-xl">{currentUserStats.following_count}</div>
                  <div className="text-[10px] text-white/30 uppercase tracking-widest">Following</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {posts.filter(p => p.user_id === currentUser.id).map(post => (
                  <div key={post.id} className="aspect-square rounded-xl bg-white/5 overflow-hidden">
                    <img src={post.image_url} className="w-full h-full object-cover opacity-60 hover:opacity-100 transition-opacity" alt="" />
                  </div>
                ))}
              </div>
            </motion.div>
          )}
          {activeTab === 'admin' && currentUser.is_admin === 1 && (
            <motion.div 
              key="admin"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <AdminPanel currentUser={currentUser} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {selectedChatUser && (
          <ChatWindow 
            currentUser={currentUser} 
            selectedUser={selectedChatUser} 
            onBack={() => {
              setSelectedChatUser(null);
              fetchData();
            }} 
          />
        )}
        {showCreateModal && (
          <CreateModal 
            type={showCreateModal} 
            onClose={() => setShowCreateModal(null)} 
            onCreated={fetchData}
            currentUser={currentUser}
          />
        )}
        {selectedProfileUser && (
          <UserProfileModal 
            user={selectedProfileUser} 
            currentUser={currentUser}
            onClose={() => setSelectedProfileUser(null)} 
            onMessage={(user) => {
              setSelectedChatUser(user);
              setActiveTab('chat');
            }}
            onFollowChange={(following) => {
              setCurrentUserStats(prev => ({
                ...prev,
                following_count: following ? prev.following_count + 1 : prev.following_count - 1
              }));
            }}
          />
        )}
        {selectedStory && (
          <StoryViewer 
            story={selectedStory} 
            stories={stories}
            onNext={handleNextStory}
            onPrev={handlePrevStory}
            onClose={() => setSelectedStory(null)} 
          />
        )}
      </AnimatePresence>
    </div>
  );
}
