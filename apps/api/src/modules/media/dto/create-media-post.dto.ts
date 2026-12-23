import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateMediaPostDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;
}
