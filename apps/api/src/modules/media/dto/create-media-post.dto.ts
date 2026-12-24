import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateMediaPostDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;

  @IsOptional()
  @IsIn(['PUBLIC', 'FOLLOWERS', 'PRIVATE'])
  audience?: 'PUBLIC' | 'FOLLOWERS' | 'PRIVATE';
}
