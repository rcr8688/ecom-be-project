// TOPIC: NestJS Auth Service — register, login, token management, email verification
import {
  Injectable, Inject, UnauthorizedException, ConflictException,
  BadRequestException, NotFoundException
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { UserDocument } from '../../database/schemas/user.schema';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UserRepository } from '../users/user.repository';
import { CLIENTS, MAIL_EVENTS } from '@app/contracts';

@Injectable()
export class AuthService {
  constructor(
    private users: UserRepository,
    private jwtService: JwtService,
    private configService: ConfigService,
    @Inject(CLIENTS.MAIL) private mailClient: ClientProxy,
  ) {}

  // Fire-and-forget publish to the mail queue. Subscribing triggers the publish;
  // errors are swallowed so a broker hiccup never breaks an auth flow.
  private publishMail(event: string, payload: Record<string, unknown>): void {
    this.mailClient.emit(event, payload).subscribe({ error: () => {} });
  }

  async register(dto: RegisterDto) {
    const exists = await this.users.findByEmail(dto.email);
    if (exists) throw new ConflictException('Email already registered');

    const user = await this.users.create({
      firstName: dto.firstName,
      lastName: dto.lastName,
      email: dto.email,
      password: dto.password,           // hashed by pre-save hook
      emailVerifyToken: crypto.randomBytes(32).toString('hex'),
    });

    // Publish welcome/verification mail event — the mailer-service sends it.
    this.publishMail(MAIL_EVENTS.USER_REGISTERED, {
      email: user.email,
      firstName: user.firstName,
      verifyToken: user.emailVerifyToken,
    });

    const tokens = await this.generateTokens(user);
    await this.saveRefreshToken(user._id.toString(), tokens.refreshToken);

    return { user: user.toJSON(), tokens };
  }

  async login(dto: LoginDto) {
    const user = await this.users.findByEmailWithPassword(dto.email);
    if (!user || !user.isActive) throw new UnauthorizedException('Invalid credentials');

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) throw new UnauthorizedException('Invalid credentials');

    const tokens = await this.generateTokens(user);
    await this.saveRefreshToken(user._id.toString(), tokens.refreshToken);

    return { user: user.toJSON(), tokens };
  }

  async refresh(refreshToken: string) {
    let payload: any;
    try {
      payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.users.findByIdWithRefreshToken(payload.sub);
    if (!user || !user.refreshToken) throw new UnauthorizedException('Session expired');

    const isValid = await bcrypt.compare(refreshToken, user.refreshToken);
    if (!isValid) throw new UnauthorizedException('Refresh token reuse detected');

    const tokens = await this.generateTokens(user);
    await this.saveRefreshToken(user._id.toString(), tokens.refreshToken);
    return tokens;
  }

  async verifyEmail(token: string) {
    const user = await this.users.findByVerifyToken(token);
    if (!user) throw new BadRequestException('Invalid or expired verification token');
    user.isEmailVerified = true;
    user.emailVerifyToken = null as any;
    await user.save();
    return { message: 'Email verified successfully' };
  }

  async forgotPassword(email: string) {
    const user = await this.users.findByEmail(email);
    if (!user) return; // silent — don't reveal if email exists
    const token = crypto.randomBytes(32).toString('hex');
    user.passwordResetToken = token;
    user.passwordResetExpires = new Date(Date.now() + 3600 * 1000); // 1 hour
    await user.save();
    this.publishMail(MAIL_EVENTS.PASSWORD_RESET, {
      email: user.email,
      firstName: user.firstName,
      resetToken: token,
    });
  }

  async resetPassword(token: string, newPassword: string) {
    const user = await this.users.findByValidResetToken(token);
    if (!user) throw new BadRequestException('Invalid or expired reset token');
    user.password = newPassword;
    user.passwordResetToken = null as any;
    user.passwordResetExpires = null as any;
    user.refreshToken = null as any; // invalidate all sessions
    await user.save();
    this.publishMail(MAIL_EVENTS.PASSWORD_CHANGED, {
      email: user.email,
      firstName: user.firstName,
    });
  }

  // ── Token helpers ─────────────────────────────────────────────────────────
  private async generateTokens(user: UserDocument) {
    const payload = { sub: user._id.toString(), email: user.email, role: user.role };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('jwt.secret'),
        expiresIn: this.configService.get('jwt.accessExpiry'),
      }),
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('jwt.refreshSecret'),
        expiresIn: this.configService.get('jwt.refreshExpiry'),
      }),
    ]);

    return { accessToken, refreshToken, expiresIn: 900 };
  }

  private async saveRefreshToken(userId: string, token: string): Promise<void> {
    const hashed = await bcrypt.hash(token, 10);
    await this.users.setRefreshToken(userId, hashed);
  }
}
