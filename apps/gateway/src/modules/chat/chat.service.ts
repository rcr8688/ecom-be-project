import { Injectable, Inject, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { Conversation, ConversationDocument } from '../../database/schemas/chat.schema';
import { Message, MessageDocument } from '../../database/schemas/chat.schema';
import { UserDocument } from '../../database/schemas/user.schema';
import { UserRepository } from '../users/user.repository';
import { CLIENTS, MAIL_EVENTS } from '@app/contracts';

@Injectable()
export class ChatService {
  constructor(
    @InjectModel(Conversation.name) private convModel: Model<ConversationDocument>,
    @InjectModel(Message.name) private messageModel: Model<MessageDocument>,
    private users: UserRepository,
    private jwtService: JwtService,
    private configService: ConfigService,
    @Inject(CLIENTS.MAIL) private mailClient: ClientProxy,
  ) {}

  async validateSocketToken(token: string): Promise<any> {
    if (!token) throw new UnauthorizedException();
    try {
      return this.jwtService.verify(token, { secret: this.configService.get('jwt.secret') });
    } catch {
      throw new UnauthorizedException('Invalid socket token');
    }
  }

  async createConversation(userId: string, subject?: string): Promise<ConversationDocument> {
    const user = await this.users.findByIdLean(userId);
    if (!user) throw new UnauthorizedException();

    const conversation = await this.convModel.create({
      participants: [{ userId, name: `${user.firstName} ${user.lastName}`, role: user.role }],
      subject: subject ?? 'General Support',
      status: 'open',
    });

    return conversation;
  }

  async getMessages(conversationId: string, limit = 50): Promise<MessageDocument[]> {
    return this.messageModel
      .find({ conversationId: new Types.ObjectId(conversationId) })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean() as any;
  }

  async saveMessage(data: {
    conversationId: string;
    senderId: string;
    senderName: string;
    content: string;
    type: string;
  }): Promise<MessageDocument> {
    const message = await this.messageModel.create({
      conversationId: new Types.ObjectId(data.conversationId),
      senderId: new Types.ObjectId(data.senderId),
      senderName: data.senderName,
      content: data.content,
      type: data.type,
    });

    // Increment unread for conversation
    await this.convModel.findByIdAndUpdate(data.conversationId, {
      $inc: { unreadCount: 1 },
      updatedAt: new Date(),
    });

    return message;
  }

  async updateConversationLastMessage(conversationId: string, messageId: string): Promise<void> {
    await this.convModel.findByIdAndUpdate(conversationId, {
      lastMessage: new Types.ObjectId(messageId),
    });
  }

  async markMessagesRead(conversationId: string, userId: string): Promise<void> {
    await this.messageModel.updateMany(
      { conversationId: new Types.ObjectId(conversationId), senderId: { $ne: new Types.ObjectId(userId) }, isRead: false },
      { isRead: true, readAt: new Date() }
    );
    await this.convModel.findByIdAndUpdate(conversationId, { unreadCount: 0 });
  }

  async getUnreadCount(userId: string): Promise<number> {
    const [result] = await this.messageModel.aggregate([
      { $match: { senderId: { $ne: new Types.ObjectId(userId) }, isRead: false } },
      { $count: 'total' },
    ]);
    return result?.total ?? 0;
  }

  async getUserConversationIds(userId: string): Promise<string[]> {
    const convs = await this.convModel.find(
      { 'participants.userId': new Types.ObjectId(userId) },
      { _id: 1 }
    ).lean();
    return convs.map(c => c._id.toString());
  }

  async getOfflineParticipants(conversationId: string, onlineUsers: Map<string, string>): Promise<UserDocument[]> {
    const conv = await this.convModel.findById(conversationId).lean();
    if (!conv) return [];

    const offlineIds = conv.participants
      .map((p: any) => p.userId.toString())
      .filter((id: string) => !onlineUsers.has(id));

    return this.users.findManyByIdsLean(offlineIds);
  }

  async notifyOfflineUser(user: any, message: MessageDocument, senderName: string): Promise<void> {
    // Non-blocking: publish a mail event; the mailer-service sends the email.
    this.mailClient.emit(MAIL_EVENTS.CHAT_NOTIFICATION, {
      email: user.email,
      firstName: user.firstName,
      senderName,
      message: (message as any).content,
    }).subscribe({ error: () => {} });
  }
}
