import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class MediaFeedQueryDto {
  @IsOptional()
  @IsIn(['for-you', 'following', 'latest'])
  tab: 'for-you' | 'following' | 'latest' = 'for-you';

  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit = 10;
}
