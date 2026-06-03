// TOPIC: Mongoose Schema — Chat collections (Conversation + Message)
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ConversationDocument = Conversation & Document;
export type MessageDocument = Message & Document;

@Schema({ _id: false })
class ChatParticipant {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) userId: Types.ObjectId;
  @Prop({ required: true }) name: string;
  @Prop() avatar: string;
  @Prop({ enum: ['customer', 'support', 'admin'], default: 'customer' }) role: string;
}

@Schema({ timestamps: true, toJSON: { virtuals: true } })
export class Conversation {
  @Prop([SchemaFactory.createForClass(ChatParticipant)]) participants: ChatParticipant[];
  @Prop({ type: Types.ObjectId, ref: 'Message' }) lastMessage: Types.ObjectId;
  @Prop({ enum: ['open', 'closed', 'pending'], default: 'open' }) status: string;
  @Prop() subject: string;
  @Prop({ default: 0 }) unreadCount: number;
}

export const ConversationSchema = SchemaFactory.createForClass(Conversation);
ConversationSchema.index({ 'participants.userId': 1 });
ConversationSchema.index({ status: 1 });
ConversationSchema.index({ updatedAt: -1 });

@Schema({ timestamps: true, toJSON: { virtuals: true } })
export class Message {
  @Prop({ type: Types.ObjectId, ref: 'Conversation', required: true, index: true }) conversationId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) senderId: Types.ObjectId;
  @Prop({ required: true }) senderName: string;
  @Prop() senderAvatar: string;
  @Prop({ required: true }) content: string;
  @Prop({ enum: ['text', 'image', 'file', 'product', 'order', 'system'], default: 'text' }) type: string;
  @Prop({ type: Object }) metadata: Record<string, unknown>;
  @Prop({ default: false }) isRead: boolean;
  @Prop() readAt: Date;
}

export const MessageSchema = SchemaFactory.createForClass(Message);
MessageSchema.index({ conversationId: 1, createdAt: 1 });
