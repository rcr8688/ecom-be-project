import { IsEmail, IsString, MinLength, MaxLength, Matches, IsNotEmpty } from 'class-validator';
import { Transform } from 'class-transformer';
import { Match } from '../../../common/decorators/match.decorator';

export class RegisterDto {
  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(50)
  firstName: string;

  @IsString() @IsNotEmpty() @MinLength(2) @MaxLength(50)
  lastName: string;

  @IsEmail()
  @Transform(({ value }) => value?.toLowerCase().trim())
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(50)
  @Matches(/^(?=.*[A-Z])(?=.*\d)/, { message: 'Password must contain at least one uppercase letter and one number' })
  password: string;

  @IsString()
  @Match('password', { message: 'Passwords do not match' })
  confirmPassword: string;
}
