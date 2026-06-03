import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../../database/schemas/user.schema';
import { CreateUserInput } from './dto/create-user.input';

@Injectable()
export class UserRepository {
  constructor(
    @InjectModel(User.name) private readonly model: Model<UserDocument>,
  ) {}

  create(input: CreateUserInput): Promise<UserDocument> {
    return this.model.create(input);
  }

  findById(id: string): Promise<UserDocument | null> {
    return this.model.findById(id).exec();
  }

  findByIdLean(id: string): Promise<UserDocument | null> {
    return this.model.findById(id).lean<UserDocument>().exec();
  }

  findByIdWithRefreshToken(id: string): Promise<UserDocument | null> {
    return this.model.findById(id).select('+refreshToken').exec();
  }

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.model.findOne({ email }).exec();
  }

  findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.model.findOne({ email }).select('+password').exec();
  }

  findByVerifyToken(token: string): Promise<UserDocument | null> {
    return this.model.findOne({ emailVerifyToken: token }).exec();
  }

  findByValidResetToken(token: string): Promise<UserDocument | null> {
    return this.model.findOne({
      passwordResetToken: token,
      passwordResetExpires: { $gt: new Date() },
    }).exec();
  }

  findManyByIdsLean(ids: string[]): Promise<UserDocument[]> {
    return this.model.find({ _id: { $in: ids } }).lean<UserDocument[]>().exec();
  }

  setRefreshToken(id: string, hashed: string | null): Promise<unknown> {
    return this.model.findByIdAndUpdate(id, { refreshToken: hashed }).exec();
  }
}
