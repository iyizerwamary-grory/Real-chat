import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface User {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  is_admin?: number;
}

export interface Post {
  id: string;
  user_id: string;
  image_url: string;
  caption: string;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  created_at: string;
  reply_to_id?: string;
  reply_content?: string;
  reply_sender_id?: string;
  attachment_url?: string;
  attachment_type?: string;
  is_read?: number;
}

export interface Comment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  sticker_url?: string;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: 'follow' | 'like' | 'comment' | 'message';
  actor_id: string;
  post_id?: string;
  content?: string;
  is_read: number;
  created_at: string;
  username: string;
  display_name: string;
  avatar_url: string;
  post_image?: string;
}
