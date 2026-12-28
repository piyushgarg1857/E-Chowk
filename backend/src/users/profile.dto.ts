import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional() @IsString() @MaxLength(100) full_name?: string;
  @IsOptional() @IsString() @MaxLength(20) phone_number?: string;
  @IsOptional() @IsString() @MaxLength(50) skill_category?: string;
  @IsOptional() @IsNumber() @Min(0) daily_wage?: number;
  @IsOptional() @IsBoolean() is_available?: boolean;
  @IsOptional() @IsString() @MaxLength(200) current_location?: string;
  @IsOptional() @IsString() @MaxLength(500) bio?: string;
  @IsOptional() @IsInt() @Min(0) @Max(60) experience_years?: number;
  @IsOptional() @IsString() @MaxLength(350000) avatar_url?: string;
  @IsOptional() @IsIn(['worker', 'employer']) role?: 'worker' | 'employer';
}
