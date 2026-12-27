import { Body, Controller, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  FirebaseLoginDto,
  GoogleLoginDto,
  SendEmailOtpDto,
  SendOtpDto,
  VerifyEmailOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { SetRoleDto } from './dto/role.dto';
import { AuthGuard } from './auth.guard';
import { CurrentUser } from './auth.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('send-otp')
  async sendOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendOtp(dto.phone, dto.channel || 'sms');
  }

  @Post('verify-otp')
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto.phone, dto.otp);
  }

  @Post('firebase-login')
  async firebaseLogin(@Body() dto: FirebaseLoginDto) {
    return this.authService.verifyFirebaseLogin(dto);
  }

  @Post('send-email-otp')
  async sendEmailOtp(@Body() dto: SendEmailOtpDto) {
    return this.authService.sendEmailOtp(dto.email);
  }

  @Post('verify-email-otp')
  async verifyEmailOtp(@Body() dto: VerifyEmailOtpDto) {
    return this.authService.verifyEmailOtp(dto.email, dto.otp);
  }

  @Post('google-login')
  async googleLogin(@Body() dto: GoogleLoginDto) {
    return this.authService.verifyGoogleLogin(dto);
  }

  @Patch('role')
  @UseGuards(AuthGuard)
  async setRole(@CurrentUser() user: { sub: string }, @Body() dto: SetRoleDto) {
    return this.authService.setRole(user.sub, dto.role);
  }
}
