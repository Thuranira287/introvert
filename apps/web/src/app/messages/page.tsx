'use client';

import { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Card, Avatar, Input, Button, Spinner } from '@/components/ui';
import { Header } from '@/components/Header';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { useMessagingSocket } from '@/hooks/useMessagingSocket';
import api from '@/lib/api';
import { logger } from '@/lib/logger';

interface Conversation {
  user: { id: string; username: string; displayName: string; profile?: { avatarUrl?: string | null } | null };
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
  isDelivered?: boolean;
  isRead?: boolean;
  readAt?: string | null;
  sender?: { profile?: { avatarUrl?: string | null } | null };
}

function initialsOf(name: string) {
  return name.split(' ').map((n) => n[0]).join('').toUpperCase();
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Spinner size="lg" /></div>}>
      <MessagesPageInner />
    </Suspense>
  );
}

function MessagesPageInner() {
  const { user, isLoading: authLoading } = useRequireAuth();
  const searchParams = useSearchParams();
  const socket = useMessagingSocket(!!user);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [typingUserId, setTypingUserId] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchConversations = useCallback(async () => {
    try {
      const response = await api.get('/messages/conversations');
      setConversations(response.data.data);
    } catch (err) {
      logger.error('Failed to load conversations', err);
    } finally {
      setIsLoadingConversations(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchConversations();

    // Support deep-linking from a profile's "Message" button: /messages?to=<userId>
    const to = searchParams.get('to');
    if (to) setSelectedUserId(to);
  }, [user, fetchConversations, searchParams]);

  useEffect(() => {
    if (!selectedUserId) return;
    setNextCursor(null);
    api
      .get(`/messages/conversations/${selectedUserId}`)
      .then((res) => {
        setMessages(res.data.data.items);
        setNextCursor(res.data.data.nextCursor);
      })
      .catch((err) => logger.error('Failed to load messages', err));
  }, [selectedUserId]);

  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (message: Message) => {
      setMessages((prev) => {
        const belongsHere =
          selectedUserId && (message.senderId === selectedUserId || message.receiverId === selectedUserId);
        if (!belongsHere || prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      fetchConversations();
    };

    socket.on('newMessage', handleNewMessage);
    const handleTyping = (payload: { userId: string; isTyping?: boolean }) => {
      if (payload.userId === selectedUserId) setTypingUserId(payload.isTyping === false ? null : payload.userId);
    };
    const handleMessagesRead = (payload: { readBy: string }) => {
      if (payload.readBy === selectedUserId) {
        setMessages((current) => current.map((message) => ({
          ...message,
          isRead: message.senderId === user?.id ? true : message.isRead,
        })));
      }
    };
    socket.on('userTyping', handleTyping);
    socket.on('messagesRead', handleMessagesRead);
    return () => {
      socket.off('newMessage', handleNewMessage);
      socket.off('userTyping', handleTyping);
      socket.off('messagesRead', handleMessagesRead);
    };
  }, [socket, selectedUserId, fetchConversations, user?.id]);

  useEffect(() => {
    if (!typingUserId) return;
    const timeout = window.setTimeout(() => setTypingUserId(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [typingUserId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const selectConversation = (userId: string) => {
    setSelectedUserId(userId);
    setConversations((prev) => prev.map((c) => (c.user.id === userId ? { ...c, unreadCount: 0 } : c)));
    socket?.emit('markRead', { conversationUserId: userId });
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !selectedUserId || !socket) return;

    socket.emit('sendMessage', { receiverId: selectedUserId, content: input });
    socket.emit('typing', { receiverId: selectedUserId, isTyping: false });
    setInput('');
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    if (selectedUserId && socket) {
      socket.emit('typing', { receiverId: selectedUserId, isTyping: value.trim().length > 0 });
    }
  };

  const loadOlderMessages = async () => {
    if (!selectedUserId || !nextCursor || isLoadingOlder) return;
    setIsLoadingOlder(true);
    try {
      const response = await api.get(`/messages/conversations/${selectedUserId}`, {
        params: { cursor: nextCursor, take: 50 },
      });
      setMessages((current) => [...response.data.data.items, ...current]);
      setNextCursor(response.data.data.nextCursor);
    } finally {
      setIsLoadingOlder(false);
    }
  };

  const selectedConversation = conversations.find((c) => c.user.id === selectedUserId);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <>
      <Header />

      <main className="bg-gray-50 min-h-screen py-8 px-4">
        <div className="max-w-5xl mx-auto">
          <h1 className="text-3xl font-bold text-gray-900 mb-6">Messages</h1>

          <Card className="overflow-hidden border-2">
            <div className="grid md:grid-cols-3 h-[600px]">
              <div className="border-r border-gray-200 overflow-y-auto">
                {isLoadingConversations ? (
                  <div className="flex justify-center py-8">
                    <Spinner />
                  </div>
                ) : conversations.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8 px-4">
                    No conversations yet. Visit someone&apos;s profile to say hello!
                  </p>
                ) : (
                  conversations.map((conv) => (
                    <button
                      key={conv.user.id}
                      onClick={() => selectConversation(conv.user.id)}
                      className={`w-full flex items-center gap-3 p-4 border-b border-gray-100 text-left hover:bg-gray-50 transition-colors ${
                        selectedUserId === conv.user.id ? 'bg-indigo-50' : ''
                      }`}
                    >
                      <Avatar
                        size="md"
                        src={conv.user.profile?.avatarUrl || undefined}
                        alt={`${conv.user.displayName}'s profile picture`}
                        initials={initialsOf(conv.user.displayName)}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <p className="font-medium text-gray-900 text-sm truncate">{conv.user.displayName}</p>
                          {conv.unreadCount > 0 && (
                            <span className="bg-indigo-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center flex-shrink-0">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 truncate">{conv.lastMessage}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="md:col-span-2 flex flex-col">
                {selectedUserId ? (
                  <>
                    <div className="flex items-center gap-3 p-4 border-b border-gray-200">
                      <Avatar
                        size="md"
                        src={selectedConversation?.user.profile?.avatarUrl || undefined}
                        alt={`${selectedConversation?.user.displayName ?? 'Chat'}'s profile picture`}
                        initials={initialsOf(selectedConversation?.user.displayName ?? 'Chat')}
                      />
                      <p className="font-bold text-gray-900">
                        {selectedConversation?.user.displayName ?? 'New conversation'}
                      </p>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                      {nextCursor && (
                        <div className="flex justify-center">
                          <Button variant="outline" size="sm" isLoading={isLoadingOlder} onClick={loadOlderMessages}>
                            Load previous messages
                          </Button>
                        </div>
                      )}
                      {messages.map((msg) => {
                        const isOwn = msg.senderId === user.id;
                        return (
                          <div key={msg.id} className={`flex items-end gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
                            {!isOwn && (
                              <Avatar
                                size="sm"
                                src={msg.sender?.profile?.avatarUrl || undefined}
                                alt="Sender profile picture"
                                initials={initialsOf(selectedConversation?.user.displayName ?? 'Chat')}
                                onClick={() => selectedConversation && window.location.assign(`/profile/${selectedConversation.user.username}`)}
                              />
                            )}
                            <div
                              className={`max-w-xs px-4 py-2 rounded-lg ${
                                isOwn
                                  ? 'bg-indigo-600 text-white rounded-br-none'
                                  : 'bg-gray-200 text-gray-900 rounded-bl-none'
                              }`}
                            >
                              <p className="text-sm">{msg.content}</p>
                              <p className="text-xs mt-1 opacity-70">
                                {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                {isOwn && (msg.isRead ? ' · Read' : msg.isDelivered ? ' · Delivered' : '')}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                      {typingUserId && (
                        <p className="text-xs text-gray-500" aria-live="polite">
                          {selectedConversation?.user.displayName ?? 'User'} is typing...
                        </p>
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    <form onSubmit={handleSend} className="p-4 border-t border-gray-200 flex gap-3">
                      <Input
                        placeholder="Type a message..."
                        value={input}
                        onChange={(e) => handleInputChange(e.target.value)}
                        fullWidth
                      />
                      <Button type="submit" disabled={!input.trim() || !socket}>
                        Send
                      </Button>
                    </form>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
                    Select a conversation to start chatting
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      </main>
    </>
  );
}
