// TOPIC: WebSocket Gateway — real-time chat with rooms (conversations), typing,
// read receipts, and offline email notifications (published as mail events to RabbitMQ).
import {
  WebSocketGateway, WebSocketServer, SubscribeMessage,
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect,
} from '@nestjs/websockets';
import { UseGuards, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { WsAuthGuard } from '../../common/guards/ws-auth.guard';
import { WsExceptionFilter } from '../../common/filters/ws-exception.filter';
import { UseFilters } from '@nestjs/common';
import { ChatService } from './chat.service';

interface AuthSocket extends Socket {
  user: { sub: string; email: string; role: string; firstName?: string };
}

@WebSocketGateway({
  cors: { origin: process.env.FRONTEND_URL ?? 'http://localhost:4200', credentials: true },
  namespace: '/',
})
@UseFilters(WsExceptionFilter)
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect, OnApplicationShutdown {
  @WebSocketServer() server!: Server;
  private readonly logger = new Logger(ChatGateway.name);

  // Track userId → socketId for online presence
  private readonly onlineUsers = new Map<string, string>();

  constructor(private chatService: ChatService) {}

  async handleConnection(client: AuthSocket): Promise<void> {
    try {
      // Validate JWT from handshake (WsAuthGuard cannot be applied to lifecycle hooks)
      const user = await this.chatService.validateSocketToken(
        client.handshake.auth?.token
      );
      client.user = user;
      this.onlineUsers.set(user.sub, client.id);

      // Rejoin all user conversations
      const convIds = await this.chatService.getUserConversationIds(user.sub);
      convIds.forEach(id => client.join(id));

      // Send unread count
      const unreadCount = await this.chatService.getUnreadCount(user.sub);
      client.emit('unread:count', unreadCount);

      this.logger.log(`Client connected: userId=${user.sub}`);
    } catch {
      client.disconnect();
    }
  }

  async handleDisconnect(client: AuthSocket): Promise<void> {
    if (client.user?.sub) {
      this.onlineUsers.delete(client.user.sub);
      this.logger.log(`Client disconnected: userId=${client.user.sub}`);
    }
  }

  async onApplicationShutdown(signal?: string): Promise<void> {
    if (!this.server) return;
    this.logger.log(`Shutdown (${signal ?? 'unknown'}) — notifying ${this.onlineUsers.size} client(s)`);
    this.server.emit('server:shutdown', { reason: signal ?? 'restart' });
    await new Promise<void>(resolve => this.server.close(() => resolve()));
    this.onlineUsers.clear();
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('conversation:create')
  async createConversation(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { subject?: string }
  ) {
    const conversation = await this.chatService.createConversation(client.user.sub, data.subject);
    client.join(conversation._id.toString());

    // Notify support team room
    this.server.to('support-room').emit('conversation:updated', conversation);
    return conversation;
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('conversation:join')
  async joinConversation(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { conversationId: string }
  ) {
    client.join(data.conversationId);
    const messages = await this.chatService.getMessages(data.conversationId, 50);
    client.emit('messages:history', messages);
  }

  @SubscribeMessage('conversation:leave')
  leaveConversation(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { conversationId: string }
  ) {
    client.leave(data.conversationId);
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('message:send')
  async sendMessage(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { conversationId: string; content: string; type?: string }
  ) {
    const message = await this.chatService.saveMessage({
      conversationId: data.conversationId,
      senderId: client.user.sub,
      senderName: client.user.firstName ?? client.user.email,
      content: data.content,
      type: (data.type as any) ?? 'text',
    });

    // Broadcast to everyone in the conversation room
    this.server.to(data.conversationId).emit('message:new', message);

    // Update conversation's lastMessage
    await this.chatService.updateConversationLastMessage(data.conversationId, message._id.toString());

    // Email offline participants
    const offlineParticipants = await this.chatService.getOfflineParticipants(
      data.conversationId, this.onlineUsers
    );
    for (const participant of offlineParticipants) {
      this.chatService.notifyOfflineUser(participant, message, client.user.firstName ?? 'Support');
    }
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('message:read')
  async markRead(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { conversationId: string }
  ) {
    await this.chatService.markMessagesRead(data.conversationId, client.user.sub);
    const unreadCount = await this.chatService.getUnreadCount(client.user.sub);
    client.emit('unread:count', unreadCount);
  }

  @UseGuards(WsAuthGuard)
  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: AuthSocket,
    @MessageBody() data: { conversationId: string; isTyping: boolean }
  ) {
    // Broadcast to everyone in room except sender
    client.to(data.conversationId).emit('typing', {
      conversationId: data.conversationId,
      userId: client.user.sub,
      userName: client.user.firstName ?? client.user.email,
      isTyping: data.isTyping,
    });
  }
}
